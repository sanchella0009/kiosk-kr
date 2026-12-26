"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";

export function CleanupUploadsButton() {
  const [status, setStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onClick = async () => {
    const ok = window.confirm(
      "Удалить локальные файлы uploads, которых нет в базе?"
    );
    if (!ok) return;
    setLoading(true);
    setStatus(null);
    try {
      const res = await fetch("/api/media/cleanup", {
        method: "POST",
        credentials: "same-origin",
      });
      if (!res.ok) throw new Error("failed");
      const data = (await res.json()) as { deleted: number; total: number };
      setStatus(`Удалено: ${data.deleted} из ${data.total}`);
    } catch {
      setStatus("Ошибка очистки");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ marginTop: 12 }}>
      <button
        className="btn-ghost"
        type="button"
        onClick={onClick}
        disabled={loading}
        style={{
          width: "100%",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          fontSize: 14,
        }}
      >
        <Trash2 size={15} strokeWidth={2.1} aria-hidden />
        <span>{loading ? "Очистка..." : "Очистить uploads"}</span>
      </button>
      {status ? (
        <div style={{ marginTop: 8, fontSize: 13, color: "var(--ink-muted)" }}>
          {status}
        </div>
      ) : null}
    </div>
  );
}
