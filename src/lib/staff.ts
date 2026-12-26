import { prisma } from "@/lib/db";

export type ShiftCounselorItem = {
  id: string;
  staffMemberId?: string;
  name: string;
  photoUrl: string | null;
  category: string;
  position: string;
  saveToBase?: boolean;
};

type ShiftLike = {
  id: string;
  title: string | null;
  startDate: Date;
  endDate: Date;
  counselors: string | null;
};

const normalizeName = (name: string) =>
  name.trim().replace(/\s+/g, " ").toLowerCase();

export function parseShiftCounselors(raw: string | null): ShiftCounselorItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((c) => c && typeof c.name === "string" && c.name.trim())
      .map((c) => ({
        id: String(c.id || crypto.randomUUID()),
        staffMemberId: typeof c.staffMemberId === "string" ? c.staffMemberId : undefined,
        name: String(c.name).trim(),
        photoUrl: typeof c.photoUrl === "string" && c.photoUrl.trim() ? c.photoUrl.trim() : null,
        category: typeof c.category === "string" && c.category.trim() ? c.category.trim() : "Вожатые",
        position: typeof c.position === "string" ? c.position.trim() : "",
        saveToBase: c.saveToBase !== false,
      }));
  } catch {
    return [];
  }
}

/**
 * Ensures every counselor in a shift exists in StaffMember and has a StaffShiftHistory entry.
 * Safe to call multiple times (idempotent per staffMemberId + shiftId).
 */
export async function syncShiftCounselorsWithStaff(
  shift: Pick<ShiftLike, "id" | "title" | "startDate" | "endDate">,
  counselors: ShiftCounselorItem[]
): Promise<ShiftCounselorItem[]> {
  const allStaff = await prisma.staffMember.findMany();
  const byId = new Map(allStaff.map((s) => [s.id, s]));
  const byName = new Map(allStaff.map((s) => [normalizeName(s.name), s]));

  const shiftTitle = shift.title?.trim() || "Смена без названия";
  const linkedStaffIds: string[] = [];
  const enriched: ShiftCounselorItem[] = [];

  for (const item of counselors) {
    const cleanName = item.name.trim();
    if (!cleanName) continue;

    let staff =
      (item.staffMemberId ? byId.get(item.staffMemberId) : undefined) ||
      byName.get(normalizeName(cleanName));

    if (!staff && item.saveToBase !== false) {
      staff = await prisma.staffMember.create({
        data: {
          name: cleanName,
          photoUrl: item.photoUrl || null,
          defaultCategory: item.category || "Вожатые",
          defaultPosition: item.position || "",
          isPermanent: false,
        },
      });
      byId.set(staff.id, staff);
      byName.set(normalizeName(staff.name), staff);
    } else if (staff) {
      // Backfill photo if the staff record didn't have one yet
      if (!staff.photoUrl && item.photoUrl) {
        staff = await prisma.staffMember.update({
          where: { id: staff.id },
          data: { photoUrl: item.photoUrl },
        });
        byId.set(staff.id, staff);
      }
    }

    const staffMemberId = staff?.id;
    if (staffMemberId) {
      linkedStaffIds.push(staffMemberId);

      const existingHistory = await prisma.staffShiftHistory.findFirst({
        where: {
          staffMemberId,
          shiftId: shift.id,
        },
      });

      if (existingHistory) {
        await prisma.staffShiftHistory.update({
          where: { id: existingHistory.id },
          data: {
            shiftTitle,
            shiftStartDate: shift.startDate,
            shiftEndDate: shift.endDate,
            category: item.category || "",
            position: item.position || "",
          },
        });
      } else {
        await prisma.staffShiftHistory.create({
          data: {
            staffMemberId,
            shiftId: shift.id,
            shiftTitle,
            shiftStartDate: shift.startDate,
            shiftEndDate: shift.endDate,
            category: item.category || "",
            position: item.position || "",
          },
        });
      }
    }

    enriched.push({
      id: item.id || crypto.randomUUID(),
      staffMemberId,
      name: cleanName,
      photoUrl: item.photoUrl ?? staff?.photoUrl ?? null,
      category: item.category || staff?.defaultCategory || "Вожатые",
      position: item.position ?? staff?.defaultPosition ?? "",
    });
  }

  // Remove StaffShiftHistory entries for this shift if someone was removed from the shift
  await prisma.staffShiftHistory.deleteMany({
    where: {
      shiftId: shift.id,
      ...(linkedStaffIds.length > 0
        ? { staffMemberId: { notIn: linkedStaffIds } }
        : {}),
    },
  });

  return enriched;
}

/**
 * Archives counselors of a shift into StaffMember + StaffShiftHistory before the shift is deleted.
 * Does NOT remove existing history entries.
 */
export async function archiveShiftCounselorsToStaff(shift: ShiftLike): Promise<number> {
  const counselors = parseShiftCounselors(shift.counselors);
  if (counselors.length === 0) return 0;

  const allStaff = await prisma.staffMember.findMany();
  const byId = new Map(allStaff.map((s) => [s.id, s]));
  const byName = new Map(allStaff.map((s) => [normalizeName(s.name), s]));
  const shiftTitle = shift.title?.trim() || "Смена без названия";
  let archivedCount = 0;

  for (const item of counselors) {
    let staff =
      (item.staffMemberId ? byId.get(item.staffMemberId) : undefined) ||
      byName.get(normalizeName(item.name));

    if (!staff) {
      staff = await prisma.staffMember.create({
        data: {
          name: item.name,
          photoUrl: item.photoUrl,
          defaultCategory: item.category || "Вожатые",
          defaultPosition: item.position || "",
          isPermanent: false,
        },
      });
      byId.set(staff.id, staff);
      byName.set(normalizeName(staff.name), staff);
    } else if (!staff.photoUrl && item.photoUrl) {
      staff = await prisma.staffMember.update({
        where: { id: staff.id },
        data: { photoUrl: item.photoUrl },
      });
      byId.set(staff.id, staff);
    }

    const existingHistory = await prisma.staffShiftHistory.findFirst({
      where: {
        staffMemberId: staff.id,
        OR: [
          { shiftId: shift.id },
          {
            shiftTitle,
            shiftStartDate: shift.startDate,
            shiftEndDate: shift.endDate,
          },
        ],
      },
    });

    if (!existingHistory) {
      await prisma.staffShiftHistory.create({
        data: {
          staffMemberId: staff.id,
          shiftId: shift.id,
          shiftTitle,
          shiftStartDate: shift.startDate,
          shiftEndDate: shift.endDate,
          category: item.category || "",
          position: item.position || "",
        },
      });
    }
    archivedCount++;
  }

  return archivedCount;
}
