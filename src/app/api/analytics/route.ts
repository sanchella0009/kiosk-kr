import { prisma } from "@/lib/db";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const { type, target, kioskId, platform, screen, currentPanel } = await request.json();

    if (!type || !target || !kioskId) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || null;

    await Promise.all([
      prisma.kioskAnalytics.create({
        data: {
          type,
          target,
          kioskId,
          ip,
        },
      }),
      prisma.kioskDevice.upsert({
        where: { id: kioskId },
        update: {
          lastPing: new Date(),
          ...(platform ? { platform: String(platform) } : {}),
          ...(screen ? { screen: String(screen) } : {}),
          ...(currentPanel ? { currentPanel: String(currentPanel) } : {}),
          ...(ip ? { ip } : {}),
        },
        create: {
          id: kioskId,
          platform: platform ? String(platform) : null,
          screen: screen ? String(screen) : null,
          currentPanel: currentPanel ? String(currentPanel) : "home",
          ip,
          lastPing: new Date(),
        },
      }),
    ]);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Analytics tracking error:", error);
    return NextResponse.json({ error: "Failed to record event" }, { status: 500 });
  }
}
