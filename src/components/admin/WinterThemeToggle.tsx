"use client";

import { useState, useTransition } from "react";
import { Snowflake } from "lucide-react";
import { setWinterThemeAction } from "@/app/actions/theme";

type Props = {
  initialEnabled: boolean;
};

export function WinterThemeToggle({ initialEnabled }: Props) {
  const [enabled, setEnabled] = useState(initialEnabled);
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  const onToggle = () => {
    const next = !enabled;
    setEnabled(next);
    setMessage(null);
    startTransition(async () => {
      const res = await setWinterThemeAction(next);
      if (res.success) {
        setMessage(
          next
            ? "Новогодняя тема включена — киоски обновятся автоматически"
            : "Новогодняя тема выключена — возвращено обычное оформление"
        );
      } else {
        setEnabled(!next);
        setMessage(res.error || "Не удалось сохранить настройку");
      }
    });
  };

  return (
    <div
      className="admin-card"
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: 16,
        padding: "20px 24px",
        background: enabled
          ? "linear-gradient(135deg, #f0f7ff 0%, #ffffff 60%, #f3fbf7 100%)"
          : undefined,
        border: enabled ? "1.5px solid #b8d6f0" : undefined,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <div
          style={{
            width: 48,
            height: 48,
            borderRadius: 14,
            display: "grid",
            placeItems: "center",
            color: enabled ? "#2678c4" : "#7c6f62",
            background: enabled ? "#e1f0ff" : "#f5ece0",
            border: enabled ? "1px solid #b5d5f5" : "1px solid #e7d7be",
            flexShrink: 0,
          }}
          aria-hidden
        >
          <Snowflake size={24} strokeWidth={2.1} />
        </div>
        <div>
          <h3 style={{ margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
            Новогоднее и зимнее оформление киоска
            <span
              style={{
                fontSize: 12,
                fontWeight: 700,
                padding: "3px 9px",
                borderRadius: 999,
                background: enabled ? "#d5f0e5" : "#eee7dc",
                color: enabled ? "#165c42" : "#6c6258",
              }}
            >
              {enabled ? "Включено" : "Выключено"}
            </span>
          </h3>
          <p style={{ color: "var(--ink-muted)", marginTop: 4, fontSize: 14 }}>
            Светлая морозная палитра, мигающая гирлянда, живой снег с сугробами и обратный отсчёт до Нового года.
          </p>
          {message ? (
            <div
              style={{
                marginTop: 6,
                fontSize: 13,
                fontWeight: 600,
                color: "#1b6b50",
              }}
            >
              {message}
            </div>
          ) : null}
        </div>
      </div>

      <label
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 10,
          cursor: isPending ? "wait" : "pointer",
          userSelect: "none",
          fontWeight: 700,
          fontSize: 15,
        }}
      >
        <input
          type="checkbox"
          className="switch-input"
          checked={enabled}
          disabled={isPending}
          onChange={onToggle}
        />
        <span className="switch" aria-hidden />
        <span>{isPending ? "Сохранение..." : enabled ? "Вкл" : "Выкл"}</span>
      </label>
    </div>
  );
}
