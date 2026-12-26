import { prisma } from "@/lib/db";
import Link from "next/link";
import { AlertTriangle, Images, Info, Music, Star } from "lucide-react";
import { getWinterTheme } from "@/app/actions/theme";
import { WinterThemeToggle } from "@/components/admin/WinterThemeToggle";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminHomePage() {
  const [mediaCount, reviewsPending, sectionsCount, songsCount, winterTheme] = await Promise.all([
    prisma.media.count(),
    prisma.review.count({ where: { status: "PENDING" } }),
    prisma.section.count(),
    prisma.songSuggestion.count(),
    getWinterTheme(),
  ]);

  const stats = [
    {
      label: "Медиа-файлы",
      num: mediaCount,
      icon: Images,
      href: "/adm/media",
      actionText: "Управлять слайдами",
    },
    {
      label: "Отзывы на модерации",
      num: reviewsPending,
      icon: Star,
      href: "/adm/reviews",
      actionText: "Перейти к модерации",
      isAlert: reviewsPending > 0,
    },
    {
      label: "Разделы киоска",
      num: sectionsCount,
      icon: Info,
      href: "/adm/sections",
      actionText: "Редактировать разделы",
    },
    {
      label: "Заявки на песни",
      num: songsCount,
      icon: Music,
      href: "/adm/songs",
      actionText: "Посмотреть заявки",
    },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <div className="admin-card">
        <h1>Обзор системы</h1>
        <p style={{ color: "var(--ink-muted)", marginTop: 4 }}>
          Добро пожаловать в панель управления информационным киоском лагеря «Красная Горка».
        </p>
      </div>

      <WinterThemeToggle initialEnabled={winterTheme} />

      <div className="dashboard-grid">
        {stats.map((stat, i) => {
          const Icon = stat.icon;
          return (
            <Link href={stat.href} key={i} className="stat-card">
              <div
                className="stat-icon"
                style={
                  stat.isAlert
                    ? { background: "#ffebeb", borderColor: "#ffd1d1", color: "#c53030" }
                    : { color: "var(--accent)" }
                }
                aria-hidden
              >
                <Icon size={24} strokeWidth={2.1} />
              </div>
              <div className="stat-info">
                <div
                  className="stat-num"
                  style={stat.isAlert ? { color: "#c53030" } : undefined}
                >
                  {stat.num}
                </div>
                <div className="stat-label">{stat.label}</div>
                <span className="stat-action">
                  {stat.actionText} &rarr;
                </span>
              </div>
            </Link>
          );
        })}
      </div>

      {reviewsPending > 0 && (
        <div
          className="admin-card"
          style={{
            border: "1.5px solid #fed7d7",
            background: "#fff5f5",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 16,
            padding: "20px 24px",
          }}
        >
          <div>
            <h3 style={{ color: "#c53030", display: "flex", alignItems: "center", gap: 8 }}>
              <AlertTriangle size={20} strokeWidth={2.2} aria-hidden />
              <span>Требуется внимание</span>
            </h3>
            <p style={{ color: "#9b2c2c", marginTop: 4, fontSize: 15 }}>
              У вас есть новые отзывы ({reviewsPending}), ожидающие проверки. Они не будут показаны на киоске до тех пор, пока вы их не одобрите.
            </p>
          </div>
          <Link href="/adm/reviews" className="btn-primary" style={{ background: "#c53030", whiteSpace: "nowrap" }}>
            Модерировать отзывы
          </Link>
        </div>
      )}
    </div>
  );
}
