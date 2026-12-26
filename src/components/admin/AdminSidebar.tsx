"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  CalendarRange,
  Images,
  Info,
  LayoutDashboard,
  LogOut,
  Monitor,
  Music,
  Settings,
  Star,
  Trophy,
  Users,
} from "lucide-react";
import { CleanupUploadsButton } from "./CleanupUploadsButton";

type Props = {
  username: string;
};

export function AdminSidebar({ username }: Props) {
  const pathname = usePathname();

  const links = [
    { href: "/adm", label: "Обзор", icon: LayoutDashboard },
    { href: "/adm/analytics", label: "Статистика", icon: BarChart3 },
    { href: "/adm/media", label: "Медиа-слайды", icon: Images },
    { href: "/adm/shifts", label: "Смены и вожатые", icon: CalendarRange },
    { href: "/adm/squads", label: "Отряды и дети", icon: Users },
    { href: "/adm/ratings", label: "Рейтинг отрядов", icon: Trophy },
    { href: "/adm/sections", label: "Разделы", icon: Info },
    { href: "/adm/reviews", label: "Отзывы", icon: Star },
    { href: "/adm/songs", label: "Песни", icon: Music },
    { href: "/adm/profile", label: "Настройки доступа", icon: Settings },
  ];

  return (
    <nav className="admin-sidebar">
      <div className="admin-sidebar-header">
        <div className="admin-sidebar-logo">
          <span className="admin-sidebar-brand-mark" aria-hidden>
            <Monitor size={18} strokeWidth={2.2} />
          </span>
          <span>Панель киоска</span>
        </div>
        <div className="admin-sidebar-user">
          Вы вошли как <strong>{username}</strong>
        </div>
      </div>
      <div className="admin-sidebar-links">
        {links.map((link) => {
          const isActive = pathname === link.href;
          const Icon = link.icon;
          return (
            <Link
              key={link.href}
              href={link.href}
              className={`admin-sidebar-link${isActive ? " active" : ""}`}
            >
              <span className="admin-sidebar-link-icon" aria-hidden>
                <Icon size={18} strokeWidth={2.1} />
              </span>
              <span className="admin-sidebar-link-label">{link.label}</span>
            </Link>
          );
        })}
        <a href="/adm/logout" className="admin-sidebar-link admin-sidebar-logout">
          <span className="admin-sidebar-link-icon" aria-hidden>
            <LogOut size={18} strokeWidth={2.1} />
          </span>
          <span className="admin-sidebar-link-label">Выйти</span>
        </a>
      </div>
      <div className="admin-sidebar-footer">
        <CleanupUploadsButton />
      </div>
    </nav>
  );
}
