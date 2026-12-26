import { prisma } from "@/lib/db";
import { deleteUploadIfLocal } from "@/lib/media";
import { archiveShiftCounselorsToStaff } from "@/lib/staff";

const CLEANUP_INTERVAL_MS = 60 * 60 * 1000; // once per hour
let lastCleanupRunAt = 0;
let cleanupInFlight = false;

export const runMediaCleanup = async () => {
  const now = new Date();

  const shifts = await prisma.shift.findMany({
    orderBy: [{ startDate: "asc" }],
  });

  const expiredShifts = shifts.filter((shift) => shift.endDate < now);
  if (expiredShifts.length > 0) {
    for (const shift of expiredShifts) {
      // Preserve counselors & shift history in StaffMember before deleting expired shift
      await archiveShiftCounselorsToStaff(shift);

      const media = await prisma.media.findMany({
        where: {
          category: { in: ["MENU", "SCHEDULE"] },
          dateFor: { gte: shift.startDate, lte: shift.endDate },
        },
      });
      await prisma.media.deleteMany({
        where: {
          category: { in: ["MENU", "SCHEDULE"] },
          dateFor: { gte: shift.startDate, lte: shift.endDate },
        },
      });
      await Promise.all(media.map((item) => deleteUploadIfLocal(item.url)));
    }

    await prisma.shift.deleteMany({
      where: { id: { in: expiredShifts.map((s) => s.id) } },
    });
  }

  const activeShifts = shifts.filter((shift) => shift.endDate >= now);

  const candidates = await prisma.media.findMany({
    where: {
      category: { in: ["MENU", "SCHEDULE"] },
      dateFor: { not: null },
    },
  });

  const toDelete: string[] = [];
  for (const item of candidates) {
    const dateFor = item.dateFor;
    if (!dateFor) continue;
    const inShift = activeShifts.some(
      (shift) => dateFor >= shift.startDate && dateFor <= shift.endDate
    );
    if (inShift) continue;

    const deadline = new Date(dateFor);
    deadline.setDate(deadline.getDate() + 7);
    if (deadline < now) {
      toDelete.push(item.id);
      await deleteUploadIfLocal(item.url);
    }
  }

  if (toDelete.length > 0) {
    await prisma.media.deleteMany({ where: { id: { in: toDelete } } });
  }
};

/**
 * Throttled, non-blocking background cleanup trigger (at most once per hour).
 * Safe to invoke from SSR page loads and API routes with 0ms latency impact.
 */
export const scheduleMediaCleanup = () => {
  const nowMs = Date.now();
  if (cleanupInFlight || nowMs - lastCleanupRunAt < CLEANUP_INTERVAL_MS) {
    return;
  }

  cleanupInFlight = true;
  lastCleanupRunAt = nowMs;

  void runMediaCleanup()
    .catch((err) => {
      console.error("[cleanup] Background cleanup failed:", err);
      lastCleanupRunAt = 0; // retry on next trigger if it failed
    })
    .finally(() => {
      cleanupInFlight = false;
    });
};
