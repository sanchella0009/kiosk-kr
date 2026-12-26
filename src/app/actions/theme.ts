"use server";

import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { broadcastRefresh } from "@/lib/broadcast";
import { revalidatePath } from "next/cache";

const WINTER_THEME_KEY = "winter_theme";

export async function getWinterTheme(): Promise<boolean> {
  try {
    const setting = await prisma.campSetting.findUnique({
      where: { key: WINTER_THEME_KEY },
    });
    if (!setting) return true;
    return setting.value === "true";
  } catch {
    return true;
  }
}

export async function setWinterThemeAction(enabled: boolean) {
  await requireAdmin();
  try {
    await prisma.campSetting.upsert({
      where: { key: WINTER_THEME_KEY },
      update: { value: enabled ? "true" : "false" },
      create: { key: WINTER_THEME_KEY, value: enabled ? "true" : "false" },
    });
    await broadcastRefresh();
    revalidatePath("/");
    revalidatePath("/adm");
    return { success: true, enabled };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Ошибка сохранения темы";
    return { success: false, error: message };
  }
}
