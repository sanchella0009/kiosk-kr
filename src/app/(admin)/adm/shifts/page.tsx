import { prisma } from "@/lib/db";
import { revalidatePath } from "next/cache";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  CalendarRange,
  Star,
  Users,
} from "lucide-react";
import { ConfirmButton } from "@/components/admin/ConfirmButton";
import { getSessionUser } from "@/lib/auth";
import { broadcastRefresh } from "@/lib/broadcast";
import { CounselorsForm } from "@/components/admin/CounselorsForm";
import { StaffDirectory } from "@/components/admin/StaffDirectory";
import {
  archiveShiftCounselorsToStaff,
  parseShiftCounselors,
  syncShiftCounselorsWithStaff,
} from "@/lib/staff";

export const dynamic = "force-dynamic";
export const revalidate = 0;

async function createShift(formData: FormData) {
  "use server";
  const user = await getSessionUser();
  if (!user) return;

  const title = String(formData.get("title") ?? "").trim();
  const startDate = String(formData.get("startDate") ?? "");
  const endDate = String(formData.get("endDate") ?? "");
  const includePermanent = formData.get("includePermanent") === "on";
  if (!startDate || !endDate) return;

  const shift = await prisma.shift.create({
    data: {
      title: title || null,
      startDate: new Date(startDate),
      endDate: new Date(endDate),
    },
  });

  if (includePermanent) {
    const permanentStaff = await prisma.staffMember.findMany({
      where: { isPermanent: true },
      orderBy: [{ defaultCategory: "asc" }, { name: "asc" }],
    });

    if (permanentStaff.length > 0) {
      const initialCounselors = permanentStaff.map((member) => ({
        id: crypto.randomUUID(),
        staffMemberId: member.id,
        name: member.name,
        photoUrl: member.photoUrl,
        category: member.defaultCategory || "Администрация",
        position: member.defaultPosition || "",
        saveToBase: true,
      }));

      const synced = await syncShiftCounselorsWithStaff(shift, initialCounselors);
      await prisma.shift.update({
        where: { id: shift.id },
        data: { counselors: JSON.stringify(synced) },
      });
    }
  }

  await broadcastRefresh();
  revalidatePath("/adm/shifts");
}

async function deleteShift(formData: FormData) {
  "use server";
  const user = await getSessionUser();
  if (!user) return;

  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const shift = await prisma.shift.findUnique({ where: { id } });
  if (shift) {
    // Archive counselors & shift history before deleting the shift
    await archiveShiftCounselorsToStaff(shift);
    await prisma.shift.delete({ where: { id } });
  }

  await broadcastRefresh();
  revalidatePath("/adm/shifts");
}

async function saveCounselorsAction(shiftId: string, counselorsJson: string) {
  "use server";
  const user = await getSessionUser();
  if (!user) return { success: false, error: "Не авторизован" };

  const shift = await prisma.shift.findUnique({ where: { id: shiftId } });
  if (!shift) return { success: false, error: "Смена не найдена" };

  const parsed = parseShiftCounselors(counselorsJson);
  const synced = await syncShiftCounselorsWithStaff(shift, parsed);

  await prisma.shift.update({
    where: { id: shiftId },
    data: { counselors: JSON.stringify(synced) },
  });

  await broadcastRefresh();
  revalidatePath("/adm/shifts");
  return { success: true };
}

export default async function ShiftsAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ shiftId?: string; tab?: string }>;
}) {
  const params = await searchParams;
  const shiftId = params.shiftId;
  const activeTab = params.tab === "staff" ? "staff" : "shifts";

  if (shiftId) {
    const [shift, staffMembers] = await Promise.all([
      prisma.shift.findUnique({ where: { id: shiftId } }),
      prisma.staffMember.findMany({
        orderBy: [{ isPermanent: "desc" }, { name: "asc" }],
        include: { _count: { select: { shiftHistory: true } } },
      }),
    ]);

    if (!shift) {
      return (
        <div className="admin-card" style={{ padding: 24, textAlign: "center" }}>
          <h2>Смена не найдена</h2>
          <p style={{ color: "var(--ink-muted)", marginTop: 8 }}>
            Возможно, эта смена была удалена.
          </p>
          <Link href="/adm/shifts" className="btn-primary" style={{ display: "inline-flex", alignItems: "center", gap: 6, marginTop: 16 }}>
            <ArrowLeft size={16} />
            <span>Назад к сменам</span>
          </Link>
        </div>
      );
    }

    return (
      <div className="list" style={{ gap: 20 }}>
        {/* Title Header Card */}
        <div className="admin-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 16 }}>
          <div>
            <h1 style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Users size={26} color="var(--accent)" aria-hidden />
              <span>
                Сотрудники смены:{" "}
                <span style={{ color: "var(--accent)" }}>
                  {shift.title || "Смена без названия"}
                </span>
              </span>
            </h1>
            <p style={{ color: "var(--ink-muted)", marginTop: 6, display: "flex", alignItems: "center", gap: 6 }}>
              <CalendarDays size={15} aria-hidden />
              <span>
                Период проведения: <strong>{shift.startDate.toLocaleDateString("ru-RU")}</strong> –{" "}
                <strong>{shift.endDate.toLocaleDateString("ru-RU")}</strong>
              </span>
            </p>
          </div>
          <Link
            href="/adm/shifts"
            className="btn-ghost"
            style={{ padding: "10px 18px", display: "inline-flex", alignItems: "center", gap: 8 }}
          >
            <ArrowLeft size={16} />
            <span>Назад к списку смен</span>
          </Link>
        </div>

        {/* Counselors editor */}
        <div className="admin-card">
          <CounselorsForm
            shift={shift}
            staffDirectory={staffMembers.map((s) => ({
              id: s.id,
              name: s.name,
              photoUrl: s.photoUrl,
              defaultCategory: s.defaultCategory,
              defaultPosition: s.defaultPosition,
              isPermanent: s.isPermanent,
              shiftCount: s._count.shiftHistory,
            }))}
            saveCounselorsAction={saveCounselorsAction}
          />
        </div>
      </div>
    );
  }

  const [shifts, staffMembers] = await Promise.all([
    prisma.shift.findMany({ orderBy: [{ startDate: "desc" }] }),
    prisma.staffMember.findMany({
      orderBy: [{ isPermanent: "desc" }, { name: "asc" }],
      include: {
        shiftHistory: {
          orderBy: { shiftStartDate: "desc" },
        },
      },
    }),
  ]);

  const permanentCount = staffMembers.filter((s) => s.isPermanent).length;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return (
    <div className="list" style={{ gap: 20 }}>
      {/* Title Header Card */}
      <div className="admin-card">
        <h1>Смены и сотрудники</h1>
        <p style={{ color: "var(--ink-muted)", marginTop: 4 }}>
          Управление сменами лагеря, постоянной базой сотрудников с фото и историей их работы на сменах.
        </p>

        <div className="admin-tabs" style={{ marginTop: 16 }}>
          <Link
            href="/adm/shifts"
            className={`admin-tab${activeTab === "shifts" ? " active" : ""}`}
            style={{ display: "inline-flex", alignItems: "center", gap: 8 }}
          >
            <CalendarRange size={16} />
            <span>Смены ({shifts.length})</span>
          </Link>
          <Link
            href="/adm/shifts?tab=staff"
            className={`admin-tab${activeTab === "staff" ? " active" : ""}`}
            style={{ display: "inline-flex", alignItems: "center", gap: 8 }}
          >
            <Users size={16} />
            <span>База сотрудников ({staffMembers.length})</span>
          </Link>
        </div>
      </div>

      {activeTab === "staff" ? (
        <StaffDirectory
          initialStaff={staffMembers.map((m) => ({
            id: m.id,
            name: m.name,
            photoUrl: m.photoUrl,
            defaultCategory: m.defaultCategory,
            defaultPosition: m.defaultPosition,
            isPermanent: m.isPermanent,
            notes: m.notes,
            shiftHistory: m.shiftHistory.map((h) => ({
              id: h.id,
              shiftId: h.shiftId,
              shiftTitle: h.shiftTitle,
              shiftStartDate: h.shiftStartDate.toISOString(),
              shiftEndDate: h.shiftEndDate.toISOString(),
              category: h.category,
              position: h.position,
            })),
          }))}
        />
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "1.1fr 1.9fr", gap: 24, alignItems: "start" }}>
          {/* Create Shift Form */}
          <div className="admin-card">
            <h2>Создать смену</h2>
            <form action={createShift} className="review-form" style={{ marginTop: 16, display: "grid", gap: 14 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <label style={{ fontSize: 14, fontWeight: 700 }}>Название смены:</label>
                <input
                  className="input"
                  name="title"
                  placeholder="Например: Зимняя смена 2027"
                />
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <label style={{ fontSize: 14, fontWeight: 700 }}>Дата начала:</label>
                <input className="input" type="date" name="startDate" required />
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <label style={{ fontSize: 14, fontWeight: 700 }}>Дата окончания:</label>
                <input className="input" type="date" name="endDate" required />
              </div>

              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "10px 12px",
                  borderRadius: 12,
                  background: "#eef8f2",
                  border: "1px solid #b9e0ca",
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  name="includePermanent"
                  defaultChecked={true}
                  style={{ width: 17, height: 17, accentColor: "var(--accent)" }}
                />
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <Star size={14} color="#1f6f54" fill="#1f6f54" />
                  <span>Добавить постоянных сотрудников ({permanentCount})</span>
                </span>
              </label>

              <button className="btn-primary" type="submit" style={{ marginTop: 4 }}>
                Создать смену
              </button>
            </form>
          </div>

          {/* Shifts List */}
          <div className="admin-card">
            <h2>Список смен ({shifts.length})</h2>
            <div className="list" style={{ marginTop: 16, gap: 12 }}>
              {shifts.length === 0 ? (
                <div style={{ color: "var(--ink-muted)", fontStyle: "italic", padding: 8 }}>
                  Активных смен сейчас нет. Все сотрудники и история прошлых смен сохранены во вкладке «База сотрудников».
                </div>
              ) : (
                shifts.map((shift) => {
                  const start = new Date(shift.startDate);
                  start.setHours(0, 0, 0, 0);
                  const end = new Date(shift.endDate);
                  end.setHours(23, 59, 59, 999);
                  const isActive = today >= start && today <= end;
                  const staffCount = parseShiftCounselors(shift.counselors).length;

                  return (
                    <div
                      key={shift.id}
                      className="card"
                      style={{
                        padding: 16,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 16,
                        flexWrap: "wrap",
                        border: isActive ? "2px solid #cfe8d0" : "1px solid #f0dec2",
                        background: isActive ? "#f8fff8" : "#fff",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                        <div
                          style={{
                            width: 48,
                            height: 48,
                            borderRadius: 12,
                            background: isActive ? "#daf3e5" : "#fff4e2",
                            color: isActive ? "#165c3e" : "var(--accent)",
                            display: "grid",
                            placeItems: "center",
                            flexShrink: 0,
                          }}
                          aria-hidden
                        >
                          <CalendarRange size={22} strokeWidth={2.1} />
                        </div>
                        <div>
                          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                            <span style={{ fontWeight: 700, fontSize: 16 }}>
                              {shift.title || "Смена без названия"}
                            </span>
                            {isActive && (
                              <span
                                style={{
                                  background: "#cfe8d0",
                                  color: "#1f5f2c",
                                  fontSize: 12,
                                  fontWeight: 700,
                                  padding: "2px 8px",
                                  borderRadius: 6,
                                }}
                              >
                                Текущая смена
                              </span>
                            )}
                          </div>
                          <div
                            style={{
                              fontSize: 14,
                              color: "var(--ink-muted)",
                              marginTop: 4,
                              display: "flex",
                              alignItems: "center",
                              gap: 6,
                            }}
                          >
                            <CalendarDays size={14} aria-hidden />
                            <span>
                              {shift.startDate.toLocaleDateString("ru-RU")} –{" "}
                              {shift.endDate.toLocaleDateString("ru-RU")}
                            </span>
                            <span>·</span>
                            <span>Сотрудников: {staffCount}</span>
                          </div>
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                        <Link
                          href={`/adm/shifts?shiftId=${shift.id}`}
                          className="btn-ghost"
                          style={{
                            padding: "8px 14px",
                            fontSize: 13,
                            borderColor: "var(--accent-2)",
                            color: "var(--accent-2)",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                          }}
                        >
                          <Users size={15} />
                          <span>Сотрудники ({staffCount})</span>
                        </Link>
                        <form action={deleteShift}>
                          <input type="hidden" name="id" value={shift.id} />
                          <ConfirmButton
                            className="btn-ghost"
                            type="submit"
                            style={{ borderColor: "#b1462b", color: "#b1462b", padding: "8px 14px", fontSize: 13 }}
                            message="Удалить эту смену? Все её сотрудники и их история работы будут сохранены в базе сотрудников."
                          >
                            Удалить
                          </ConfirmButton>
                        </form>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
