import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { readdir, unlink } from "fs/promises";
import path from "path";
import { getAllUploadDirs, normalizeUploadRelativePath } from "@/lib/media";
import { parseShiftCounselors } from "@/lib/staff";

export async function POST() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const [mediaItems, staffItems, squadItems, squadPhotos, shifts, settings] =
    await Promise.all([
      prisma.media.findMany({ select: { url: true } }),
      prisma.staffMember.findMany({ select: { photoUrl: true } }),
      prisma.squad.findMany({ select: { photoUrl: true } }),
      prisma.squadPhoto.findMany({ select: { url: true } }),
      prisma.shift.findMany({ select: { counselors: true } }),
      prisma.campSetting.findMany({ select: { value: true } }),
    ]);

  const rawUrls: string[] = [];
  mediaItems.forEach((item) => rawUrls.push(item.url));
  staffItems.forEach((item) => {
    if (item.photoUrl) rawUrls.push(item.photoUrl);
  });
  squadItems.forEach((item) => {
    if (item.photoUrl) rawUrls.push(item.photoUrl);
  });
  squadPhotos.forEach((item) => rawUrls.push(item.url));
  shifts.forEach((shift) => {
    parseShiftCounselors(shift.counselors).forEach((c) => {
      if (c.photoUrl) rawUrls.push(c.photoUrl);
    });
  });
  settings.forEach((s) => {
    if (s.value) rawUrls.push(s.value);
  });

  const used = new Set(
    rawUrls
      .filter((url) => url.startsWith("/uploads/"))
      .map((url) => normalizeUploadRelativePath(url.replace("/uploads/", "")))
      .filter((url): url is string => Boolean(url))
  );

  let deleted = 0;
  let total = 0;

  for (const dir of getAllUploadDirs()) {
    let files: string[] = [];
    try {
      files = (await readdir(dir)).filter((file) => !file.startsWith("."));
    } catch {
      continue;
    }

    total += files.length;
    for (const file of files) {
      if (!used.has(file)) {
        try {
          await unlink(path.join(dir, file));
          deleted += 1;
        } catch {
          // ignore
        }
      }
    }
  }

  return NextResponse.json({ ok: true, deleted, total });
}
