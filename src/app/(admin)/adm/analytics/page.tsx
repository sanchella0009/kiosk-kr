import { prisma } from "@/lib/db";
import { getConnectedWsClients } from "@/lib/broadcast";
import {
  Activity,
  BarChart3,
  Monitor,
  MousePointerClick,
  Users,
} from "lucide-react";
import {
  KioskDevicesManager,
  type KioskSessionDTO,
} from "@/components/admin/KioskDevicesManager";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AnalyticsAdminPage() {
  const [totalVisits, totalClicks, kiosksGrouped, registeredDevices, liveWsClients] =
    await Promise.all([
      prisma.kioskAnalytics.count({ where: { type: "VISIT" } }),
      prisma.kioskAnalytics.count({ where: { type: "CLICK" } }),
      prisma.kioskAnalytics.groupBy({
        by: ["kioskId"],
        _count: { id: true },
        _max: { createdAt: true },
      }),
      prisma.kioskDevice.findMany(),
      getConnectedWsClients(),
    ]);

  // Click targets stats
  const clicksGrouped = await prisma.kioskAnalytics.groupBy({
    by: ["target"],
    where: { type: "CLICK" },
    _count: { id: true },
  });

  const targetMap: Record<string, string> = {
    schedule: "Расписание",
    menu: "Меню",
    review: "Отзывы",
    music: "Предложить песню",
    counselors: "Сотрудники смены",
    squads: "Отряды",
    ratings: "Рейтинг отрядов",
  };

  const formattedClicks = clicksGrouped
    .map((item) => {
      let name = item.target;
      if (targetMap[item.target]) {
        name = targetMap[item.target];
      } else if (item.target.startsWith("section:")) {
        name = `Раздел: ${item.target.replace("section:", "")}`;
      }
      return {
        name,
        count: item._count.id,
      };
    })
    .sort((a, b) => b.count - a.count);

  const maxClickCount =
    formattedClicks.length > 0
      ? Math.max(...formattedClicks.map((c) => c.count))
      : 1;

  // Merge KioskDevice + live WebSocket clients + KioskAnalytics stats
  const liveById = new Map(liveWsClients.map((c) => [c.kioskId, c]));
  const deviceById = new Map(registeredDevices.map((d) => [d.id, d]));
  const analyticsById = new Map(
    kiosksGrouped.map((k) => [
      k.kioskId,
      { count: k._count.id, lastActive: k._max.createdAt },
    ])
  );

  const allIds = new Set<string>([
    ...liveById.keys(),
    ...deviceById.keys(),
    ...analyticsById.keys(),
  ]);

  const mergedKiosks: KioskSessionDTO[] = Array.from(allIds)
    .map((id) => {
      const live = liveById.get(id);
      const dev = deviceById.get(id);
      const stat = analyticsById.get(id);
      const lastDate = live
        ? new Date(live.connectedAt)
        : dev?.lastPing && stat?.lastActive
        ? dev.lastPing > stat.lastActive
          ? dev.lastPing
          : stat.lastActive
        : dev?.lastPing || stat?.lastActive || null;

      return {
        id,
        name: dev?.name || null,
        platform: dev?.platform || null,
        screen: live?.screen || dev?.screen || null,
        ip: dev?.ip || null,
        eventCount: stat?.count ?? 0,
        lastActiveIso: lastDate ? lastDate.toISOString() : null,
        isWsOnline: Boolean(live),
        isTauri: Boolean(
          live?.isTauri || dev?.platform?.toLowerCase().includes("tauri")
        ),
      };
    })
    .sort((a, b) => {
      // Live online kiosks first, then named devices, then most recent
      if (a.isWsOnline !== b.isWsOnline) return a.isWsOnline ? -1 : 1;
      if (Boolean(a.name) !== Boolean(b.name)) return a.name ? -1 : 1;
      return (
        (b.lastActiveIso ? new Date(b.lastActiveIso).getTime() : 0) -
        (a.lastActiveIso ? new Date(a.lastActiveIso).getTime() : 0)
      );
    });

  // Keep UI fast: show top 50 (live & named are always at the top)
  const visibleKiosks = mergedKiosks.slice(0, 50);

  // Daily visits breakdown (Last 7 Days)
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
  sevenDaysAgo.setHours(0, 0, 0, 0);

  const recentVisits = await prisma.kioskAnalytics.findMany({
    where: {
      type: "VISIT",
      createdAt: { gte: sevenDaysAgo },
    },
    select: { createdAt: true },
  });

  const dailyCounts: Record<string, number> = {};
  for (let i = 0; i < 7; i++) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    const key = date.toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
    dailyCounts[key] = 0;
  }

  recentVisits.forEach((visit) => {
    const key = visit.createdAt.toLocaleDateString("ru-RU", {
      day: "numeric",
      month: "short",
    });
    if (dailyCounts[key] !== undefined) {
      dailyCounts[key]++;
    }
  });

  const chartData = Object.entries(dailyCounts)
    .reverse()
    .map(([label, count]) => ({ label, count }));

  const maxVisitCount =
    chartData.length > 0 ? Math.max(...chartData.map((d) => d.count)) : 1;

  return (
    <div className="list" style={{ gap: 24 }}>
      {/* Title Header Card */}
      <div className="admin-card">
        <h1 style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <BarChart3 size={28} strokeWidth={2.1} color="var(--accent)" aria-hidden />
          <span>Статистика и управление киосками</span>
        </h1>
        <p style={{ color: "var(--ink-muted)", marginTop: 4 }}>
          Показатели посещаемости, живое подключение терминалов по цифровому отпечатку, удалённый выход из режима киоска и очистка старых сессий.
        </p>
      </div>

      {/* Grid of Key Metrics */}
      <div className="dashboard-grid" style={{ marginTop: 0 }}>
        <div className="stat-card">
          <div
            className="stat-icon"
            style={{ background: "#eef2ff", borderColor: "#c7d2fe", color: "#4338ca" }}
            aria-hidden
          >
            <Users size={24} strokeWidth={2.1} />
          </div>
          <div className="stat-info">
            <div className="stat-num">{totalVisits}</div>
            <div className="stat-label">Всего посещений</div>
          </div>
        </div>

        <div className="stat-card">
          <div
            className="stat-icon"
            style={{ background: "#ecfdf5", borderColor: "#a7f3d0", color: "#047857" }}
            aria-hidden
          >
            <Monitor size={24} strokeWidth={2.1} />
          </div>
          <div className="stat-info">
            <div className="stat-num">{liveWsClients.length}</div>
            <div className="stat-label">Киосков сейчас онлайн</div>
          </div>
        </div>

        <div className="stat-card">
          <div
            className="stat-icon"
            style={{ background: "#fff7ed", borderColor: "#fed7aa", color: "#c2410c" }}
            aria-hidden
          >
            <MousePointerClick size={24} strokeWidth={2.1} />
          </div>
          <div className="stat-info">
            <div className="stat-num">{totalClicks}</div>
            <div className="stat-label">Взаимодействий (кликов)</div>
          </div>
        </div>
      </div>

      {/* Remote Kiosk Control & Session Cleanup Table */}
      <KioskDevicesManager
        initialKiosks={visibleKiosks}
        totalKiosksCount={mergedKiosks.length}
      />

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1.1fr 0.9fr",
          gap: 24,
          alignItems: "start",
        }}
      >
        {/* Click Popularity */}
        <div className="admin-card" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <h2>Популярность разделов</h2>
          <div style={{ display: "grid", gap: 16, marginTop: 8 }}>
            {formattedClicks.length === 0 ? (
              <div style={{ color: "var(--ink-muted)", fontStyle: "italic", padding: 8 }}>
                Кликов по кнопкам пока не зафиксировано.
              </div>
            ) : (
              formattedClicks.map((click, index) => {
                const percentage = Math.round((click.count / maxClickCount) * 100);
                return (
                  <div key={index} style={{ display: "grid", gap: 6 }}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: 14,
                        fontWeight: 700,
                      }}
                    >
                      <span>{click.name}</span>
                      <span
                        style={{
                          color: "var(--accent)",
                          fontVariantNumeric: "tabular-nums",
                        }}
                      >
                        {click.count}
                      </span>
                    </div>
                    <div
                      style={{
                        height: 10,
                        background: "var(--bg-deep)",
                        borderRadius: 999,
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          height: "100%",
                          width: `${percentage}%`,
                          background: "var(--accent)",
                          borderRadius: 999,
                        }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Daily Visits Chart */}
        <div className="admin-card" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Activity size={20} strokeWidth={2.2} color="var(--accent)" aria-hidden />
            <span>Активность по дням (визиты)</span>
          </h2>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-end",
              height: 180,
              padding: "24px 10px 10px 10px",
              background: "#fffdf9",
              borderRadius: 14,
              border: "1.5px solid #f3e4cc",
              marginTop: 8,
            }}
          >
            {chartData.map((day, i) => {
              const height =
                maxVisitCount > 0
                  ? Math.max(10, Math.round((day.count / maxVisitCount) * 120))
                  : 10;
              return (
                <div
                  key={i}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    flex: 1,
                    gap: 10,
                  }}
                >
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: "var(--accent)",
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {day.count}
                  </span>
                  <div
                    style={{
                      width: 24,
                      height: height,
                      background: "var(--accent)",
                      borderRadius: "6px 6px 0 0",
                      boxShadow: "0 2px 6px rgba(232, 106, 51, 0.15)",
                    }}
                  />
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      color: "var(--ink-muted)",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {day.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
