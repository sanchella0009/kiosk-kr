"use server";

import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { broadcastRefresh } from "@/lib/broadcast";
import { revalidatePath } from "next/cache";
import { parseShiftCounselors } from "@/lib/staff";

export async function createStaffMemberAction(input: {
  name: string;
  photoUrl: string | null;
  defaultCategory: string;
  defaultPosition: string;
  isPermanent: boolean;
  notes?: string;
}) {
  await requireAdmin();
  const name = input.name.trim();
  if (!name) {
    return { success: false, error: "Укажите имя сотрудника" };
  }

  try {
    const member = await prisma.staffMember.create({
      data: {
        name,
        photoUrl: input.photoUrl || null,
        defaultCategory: input.defaultCategory.trim() || "Вожатые",
        defaultPosition: input.defaultPosition.trim(),
        isPermanent: Boolean(input.isPermanent),
        notes: input.notes?.trim() || null,
      },
      include: {
        shiftHistory: {
          orderBy: { shiftStartDate: "desc" },
        },
      },
    });

    revalidatePath("/adm/shifts");
    return { success: true, member };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Ошибка создания сотрудника",
    };
  }
}

export async function updateStaffMemberAction(input: {
  id: string;
  name: string;
  photoUrl: string | null;
  defaultCategory: string;
  defaultPosition: string;
  isPermanent: boolean;
  notes?: string;
}) {
  await requireAdmin();
  const name = input.name.trim();
  if (!name) {
    return { success: false, error: "Укажите имя сотрудника" };
  }

  try {
    const prev = await prisma.staffMember.findUnique({ where: { id: input.id } });
    const updated = await prisma.staffMember.update({
      where: { id: input.id },
      data: {
        name,
        photoUrl: input.photoUrl || null,
        defaultCategory: input.defaultCategory.trim() || "Вожатые",
        defaultPosition: input.defaultPosition.trim(),
        isPermanent: Boolean(input.isPermanent),
        notes: input.notes?.trim() || null,
      },
      include: {
        shiftHistory: {
          orderBy: { shiftStartDate: "desc" },
        },
      },
    });

    // Keep active/upcoming shifts in sync if this staff member's name or photo changed
    const now = new Date();
    const activeShifts = await prisma.shift.findMany({
      where: { endDate: { gte: now } },
    });

    let touchedActiveShift = false;
    const prevNorm = prev?.name.trim().toLowerCase();

    for (const shift of activeShifts) {
      const list = parseShiftCounselors(shift.counselors);
      let changed = false;
      const nextList = list.map((c) => {
        if (
          c.staffMemberId === updated.id ||
          (prevNorm && c.name.trim().toLowerCase() === prevNorm)
        ) {
          changed = true;
          return {
            ...c,
            staffMemberId: updated.id,
            name: updated.name,
            photoUrl: updated.photoUrl,
          };
        }
        return c;
      });
      if (changed) {
        touchedActiveShift = true;
        await prisma.shift.update({
          where: { id: shift.id },
          data: { counselors: JSON.stringify(nextList) },
        });
      }
    }

    if (touchedActiveShift) {
      await broadcastRefresh();
    }
    revalidatePath("/adm/shifts");
    return { success: true, member: updated };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Ошибка обновления сотрудника",
    };
  }
}

export async function toggleStaffPermanentAction(id: string, isPermanent: boolean) {
  await requireAdmin();
  try {
    await prisma.staffMember.update({
      where: { id },
      data: { isPermanent },
    });
    revalidatePath("/adm/shifts");
    return { success: true };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Ошибка обновления статуса",
    };
  }
}

export async function deleteStaffMemberAction(id: string) {
  await requireAdmin();
  try {
    await prisma.staffMember.delete({ where: { id } });
    revalidatePath("/adm/shifts");
    return { success: true };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Ошибка удаления сотрудника",
    };
  }
}

export async function addStaffShiftHistoryAction(input: {
  staffMemberId: string;
  shiftTitle: string;
  shiftStartDate: string;
  shiftEndDate: string;
  category: string;
  position: string;
}) {
  await requireAdmin();
  if (!input.shiftTitle.trim() || !input.shiftStartDate || !input.shiftEndDate) {
    return { success: false, error: "Заполните название и даты смены" };
  }

  try {
    const entry = await prisma.staffShiftHistory.create({
      data: {
        staffMemberId: input.staffMemberId,
        shiftId: null,
        shiftTitle: input.shiftTitle.trim(),
        shiftStartDate: new Date(input.shiftStartDate),
        shiftEndDate: new Date(input.shiftEndDate),
        category: input.category.trim(),
        position: input.position.trim(),
      },
    });
    revalidatePath("/adm/shifts");
    return { success: true, entry };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Ошибка добавления записи",
    };
  }
}

export async function deleteStaffShiftHistoryAction(historyId: string) {
  await requireAdmin();
  try {
    await prisma.staffShiftHistory.delete({ where: { id: historyId } });
    revalidatePath("/adm/shifts");
    return { success: true };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Ошибка удаления записи",
    };
  }
}
