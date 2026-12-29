"use server";

import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { getConnectedWsClients, sendKioskCommand } from "@/lib/broadcast";
import { revalidatePath } from "next/cache";

export async function sendKioskCommandAction(
  kioskId: string,
  action: "exit" | "reload"
) {
  await requireAdmin();
  const cleanId = kioskId.trim();
  if (!cleanId) {
    return { success: false, delivered: 0, error: "Не указан ID киоска" };
  }

  const res = await sendKioskCommand(cleanId, action);
  if (!res.ok) {
    return {
      success: false,
      delivered: 0,
      error: "Не удалось связаться с WebSocket-сервером",
    };
  }

  if (res.delivered === 0) {
    return {
      success: false,
      delivered: 0,
      error: `Киоск ${cleanId} сейчас не подключён по WebSocket`,
    };
  }

  return {
    success: true,
    delivered: res.delivered,
    message:
      action === "exit"
        ? `Команда выхода отправлена на ${cleanId}`
        : `Команда перезагрузки отправлена на ${cleanId}`,
  };
}

export async function renameKioskAction(kioskId: string, name: string) {
  await requireAdmin();
  const cleanId = kioskId.trim();
  const cleanName = name.trim();
  if (!cleanId) {
    return { success: false, error: "Не указан ID киоска" };
  }

  try {
    await prisma.kioskDevice.upsert({
      where: { id: cleanId },
      update: { name: cleanName || null },
      create: {
        id: cleanId,
        name: cleanName || null,
        lastPing: new Date(),
      },
    });
    revalidatePath("/adm/analytics");
    return { success: true };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Ошибка сохранения названия",
    };
  }
}

export async function deleteKioskSessionAction(kioskId: string) {
  await requireAdmin();
  const cleanId = kioskId.trim();
  if (!cleanId) {
    return { success: false, error: "Не указан ID киоска" };
  }

  try {
    await Promise.all([
      prisma.kioskAnalytics.deleteMany({ where: { kioskId: cleanId } }),
      prisma.kioskDevice.deleteMany({ where: { id: cleanId } }),
    ]);
    revalidatePath("/adm/analytics");
    return { success: true };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Ошибка удаления сессии",
    };
  }
}

export async function cleanupOldKioskSessionsAction(mode: "single" | "offline") {
  await requireAdmin();

  try {
    const [liveClients, namedDevices, grouped] = await Promise.all([
      getConnectedWsClients(),
      prisma.kioskDevice.findMany({
        where: { name: { not: null } },
        select: { id: true },
      }),
      prisma.kioskAnalytics.groupBy({
        by: ["kioskId"],
        _count: { id: true },
      }),
    ]);

    const protectedIds = new Set<string>([
      ...liveClients.map((c) => c.kioskId),
      ...namedDevices.map((d) => d.id),
    ]);

    const allDeviceRows = await prisma.kioskDevice.findMany({
      select: { id: true },
    });

    const idsToDelete = new Set<string>();

    for (const row of grouped) {
      if (protectedIds.has(row.kioskId)) continue;
      if (mode === "offline" || row._count.id <= 3) {
        idsToDelete.add(row.kioskId);
      }
    }

    if (mode === "offline") {
      for (const dev of allDeviceRows) {
        if (!protectedIds.has(dev.id)) {
          idsToDelete.add(dev.id);
        }
      }
    }

    const list = Array.from(idsToDelete);
    if (list.length === 0) {
      return { success: true, deletedSessions: 0 };
    }

    // Batch in chunks of 400 to stay well within SQLite parameter limits
    for (let i = 0; i < list.length; i += 400) {
      const chunk = list.slice(i, i + 400);
      await prisma.kioskAnalytics.deleteMany({
        where: { kioskId: { in: chunk } },
      });
      await prisma.kioskDevice.deleteMany({
        where: { id: { in: chunk } },
      });
    }

    revalidatePath("/adm/analytics");
    return { success: true, deletedSessions: list.length };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Ошибка очистки сессий",
    };
  }
}
