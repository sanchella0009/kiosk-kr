"use client";

import { useState, useTransition } from "react";
import {
  Check,
  Edit3,
  Fingerprint,
  Globe,
  Monitor,
  Power,
  RotateCw,
  Trash2,
  X,
} from "lucide-react";
import {
  cleanupOldKioskSessionsAction,
  deleteKioskSessionAction,
  renameKioskAction,
  sendKioskCommandAction,
} from "@/app/actions/kiosks";

export type KioskSessionDTO = {
  id: string;
  name: string | null;
  platform: string | null;
  screen: string | null;
  ip: string | null;
  eventCount: number;
  lastActiveIso: string | null;
  isWsOnline: boolean;
  isTauri: boolean;
};

type Props = {
  initialKiosks: KioskSessionDTO[];
  totalKiosksCount: number;
};

export function KioskDevicesManager({ initialKiosks, totalKiosksCount }: Props) {
  const [kiosks, setKiosks] = useState<KioskSessionDTO[]>(initialKiosks);
  const [totalCount, setTotalCount] = useState(totalKiosksCount);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleCommand = (kiosk: KioskSessionDTO, action: "exit" | "reload") => {
    const label = kiosk.name ? `${kiosk.name} (${kiosk.id})` : kiosk.id;
    const confirmText =
      action === "exit"
        ? `Закрыть режим киоска (выйти в Windows) на устройстве «${label}»?`
        : `Перезагрузить экран на устройстве «${label}»?`;

    if (!window.confirm(confirmText)) return;

    setBusyId(kiosk.id);
    setFeedback(null);
    startTransition(async () => {
      const res = await sendKioskCommandAction(kiosk.id, action);
      setBusyId(null);
      if (res.success) {
        setFeedback({ ok: true, text: res.message || "Команда отправлена" });
        if (action === "exit") {
          setKiosks((prev) =>
            prev.map((k) => (k.id === kiosk.id ? { ...k, isWsOnline: false } : k))
          );
        }
      } else {
        setFeedback({ ok: false, text: res.error || "Не удалось отправить команду" });
      }
    });
  };

  const startRename = (kiosk: KioskSessionDTO) => {
    setEditingId(kiosk.id);
    setNameDraft(kiosk.name || "");
  };

  const saveRename = (kioskId: string) => {
    setBusyId(kioskId);
    setFeedback(null);
    const trimmed = nameDraft.trim();
    startTransition(async () => {
      const res = await renameKioskAction(kioskId, trimmed);
      setBusyId(null);
      if (res.success) {
        setKiosks((prev) =>
          prev.map((k) => (k.id === kioskId ? { ...k, name: trimmed || null } : k))
        );
        setEditingId(null);
        setFeedback({ ok: true, text: "Название киоска сохранено" });
      } else {
        setFeedback({ ok: false, text: res.error || "Ошибка сохранения" });
      }
    });
  };

  const handleDeleteOne = (kiosk: KioskSessionDTO) => {
    const label = kiosk.name ? `${kiosk.name} (${kiosk.id})` : kiosk.id;
    if (!window.confirm(`Удалить сессию «${label}» и её историю событий?`)) return;

    setBusyId(kiosk.id);
    setFeedback(null);
    startTransition(async () => {
      const res = await deleteKioskSessionAction(kiosk.id);
      setBusyId(null);
      if (res.success) {
        setKiosks((prev) => prev.filter((k) => k.id !== kiosk.id));
        setTotalCount((c) => Math.max(0, c - 1));
        setFeedback({ ok: true, text: `Сессия ${kiosk.id} удалена` });
      } else {
        setFeedback({ ok: false, text: res.error || "Ошибка удаления" });
      }
    });
  };

  const handleBulkCleanup = (mode: "single" | "offline") => {
    const text =
      mode === "single"
        ? "Удалить все старые разовые оффлайн-сессии (≤ 3 событий, без сохранённого имени)? Живые и подписанные киоски останутся."
        : "Удалить ВСЕ оффлайн-сессии без сохранённого имени? Живые (онлайн) и подписанные вами киоски останутся.";
    if (!window.confirm(text)) return;

    setFeedback(null);
    startTransition(async () => {
      const res = await cleanupOldKioskSessionsAction(mode);
      if (res.success) {
        setFeedback({
          ok: true,
          text: `Очищено старых сессий: ${res.deletedSessions ?? 0}. Обновляю список...`,
        });
        window.location.reload();
      } else {
        setFeedback({ ok: false, text: res.error || "Ошибка очистки" });
      }
    });
  };

  const onlineCount = kiosks.filter((k) => k.isWsOnline).length;

  return (
    <div className="admin-card">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div>
          <h2 style={{ display: "flex", alignItems: "center", gap: 8, margin: 0 }}>
            <Fingerprint size={20} strokeWidth={2.2} color="var(--accent)" aria-hidden />
            <span>
              Управление киосками (онлайн: {onlineCount}, всего в базе: {totalCount})
            </span>
          </h2>
          <p style={{ color: "var(--ink-muted)", fontSize: 13, marginTop: 4 }}>
            Каждый киоск определяется по цифровому отпечатку устройства — после перезапуска его ID и название сохраняются.
          </p>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn-ghost"
            disabled={isPending}
            onClick={() => handleBulkCleanup("single")}
            style={{
              padding: "7px 12px",
              fontSize: 13,
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <Trash2 size={14} />
            <span>Удалить разовые (≤3 событий)</span>
          </button>
          <button
            type="button"
            className="btn-ghost"
            disabled={isPending}
            onClick={() => handleBulkCleanup("offline")}
            style={{
              padding: "7px 12px",
              fontSize: 13,
              color: "#b1462b",
              borderColor: "#e4b2a5",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <Trash2 size={14} />
            <span>Удалить все оффлайн-сессии</span>
          </button>
        </div>
      </div>

      {feedback ? (
        <div
          style={{
            marginTop: 14,
            padding: "10px 14px",
            borderRadius: 12,
            fontSize: 14,
            fontWeight: 600,
            background: feedback.ok ? "#e7f6ec" : "#fdecec",
            color: feedback.ok ? "#165c3e" : "#a82d2d",
            border: feedback.ok ? "1px solid #b8e2c7" : "1px solid #f4c2c2",
          }}
        >
          {feedback.text}
        </div>
      ) : null}

      <div style={{ marginTop: 16, overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
          <thead>
            <tr
              style={{
                borderBottom: "2px solid var(--bg-deep)",
                color: "var(--ink-muted)",
                fontWeight: 700,
                fontSize: 13,
              }}
            >
              <th style={{ padding: "10px 12px" }}>Киоск / Отпечаток</th>
              <th style={{ padding: "10px 12px" }}>Статус</th>
              <th style={{ padding: "10px 12px" }}>Устройство</th>
              <th style={{ padding: "10px 12px" }}>События</th>
              <th style={{ padding: "10px 12px" }}>Последняя активность</th>
              <th style={{ padding: "10px 12px", textAlign: "right" }}>Управление</th>
            </tr>
          </thead>
          <tbody>
            {kiosks.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  style={{
                    padding: 24,
                    textAlign: "center",
                    color: "var(--ink-muted)",
                    fontStyle: "italic",
                  }}
                >
                  Устройства пока не подключались.
                </td>
              </tr>
            ) : (
              kiosks.map((kiosk) => {
                const isEditing = editingId === kiosk.id;
                const isBusy = busyId === kiosk.id;
                return (
                  <tr
                    key={kiosk.id}
                    style={{
                      borderBottom: "1px solid var(--bg-deep)",
                      fontSize: 14,
                      background: kiosk.isWsOnline
                        ? "rgba(207, 238, 218, 0.25)"
                        : "transparent",
                    }}
                  >
                    <td style={{ padding: "12px" }}>
                      {isEditing ? (
                        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                          <input
                            className="input"
                            style={{ padding: "5px 9px", fontSize: 13, width: 170 }}
                            placeholder="Напр.: Холл корпуса 1"
                            value={nameDraft}
                            onChange={(e) => setNameDraft(e.target.value)}
                            autoFocus
                          />
                          <button
                            type="button"
                            className="btn-primary"
                            style={{ padding: "5px 8px" }}
                            disabled={isBusy}
                            onClick={() => saveRename(kiosk.id)}
                          >
                            <Check size={14} />
                          </button>
                          <button
                            type="button"
                            className="btn-ghost"
                            style={{ padding: "5px 8px" }}
                            onClick={() => setEditingId(null)}
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ) : (
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          {kiosk.isTauri ? (
                            <Monitor size={17} strokeWidth={2.1} color="#1d6f54" aria-hidden />
                          ) : (
                            <Globe size={17} strokeWidth={2.1} color="var(--ink-muted)" aria-hidden />
                          )}
                          <div>
                            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                              <strong>{kiosk.name || kiosk.id}</strong>
                              <button
                                type="button"
                                onClick={() => startRename(kiosk)}
                                title="Подписать киоск"
                                style={{
                                  border: "none",
                                  background: "transparent",
                                  color: "var(--ink-muted)",
                                  cursor: "pointer",
                                  padding: 2,
                                  display: "inline-flex",
                                }}
                              >
                                <Edit3 size={13} />
                              </button>
                            </div>
                            {kiosk.name ? (
                              <div style={{ fontSize: 11, color: "var(--ink-muted)", fontFamily: "monospace" }}>
                                {kiosk.id}
                              </div>
                            ) : null}
                          </div>
                        </div>
                      )}
                    </td>

                    <td style={{ padding: "12px" }}>
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          fontSize: 13,
                          fontWeight: 700,
                          color: kiosk.isWsOnline ? "#165c3e" : "var(--ink-muted)",
                        }}
                      >
                        <span
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: "50%",
                            background: kiosk.isWsOnline ? "#22c55e" : "#9ca3af",
                          }}
                        />
                        {kiosk.isWsOnline ? "В сети (Live)" : "Не в сети"}
                      </span>
                    </td>

                    <td style={{ padding: "12px", fontSize: 12, color: "var(--ink-muted)" }}>
                      <div>
                        {kiosk.isTauri ? (
                          <span
                            style={{
                              padding: "2px 7px",
                              borderRadius: 6,
                              background: "#e1f4ec",
                              color: "#165c3e",
                              fontWeight: 700,
                            }}
                          >
                            Киоск .exe
                          </span>
                        ) : (
                          <span>{kiosk.platform || "Браузер / старая сессия"}</span>
                        )}
                      </div>
                      {kiosk.screen ? <div style={{ marginTop: 2 }}>{kiosk.screen}</div> : null}
                    </td>

                    <td
                      style={{
                        padding: "12px",
                        color: "var(--accent)",
                        fontWeight: 700,
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {kiosk.eventCount}
                    </td>

                    <td
                      style={{
                        padding: "12px",
                        color: "var(--ink-muted)",
                        fontSize: 13,
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {kiosk.lastActiveIso
                        ? new Date(kiosk.lastActiveIso).toLocaleString("ru-RU")
                        : "—"}
                    </td>

                    <td style={{ padding: "12px", textAlign: "right" }}>
                      <div style={{ display: "inline-flex", gap: 6, alignItems: "center", justifyContent: "flex-end" }}>
                        {kiosk.isWsOnline ? (
                          <>
                            <button
                              type="button"
                              className="btn-ghost"
                              disabled={isBusy || isPending}
                              onClick={() => handleCommand(kiosk, "reload")}
                              title="Перезагрузить страницу на этом киоске"
                              style={{
                                padding: "6px 10px",
                                fontSize: 12,
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 5,
                              }}
                            >
                              <RotateCw size={13} />
                              <span>Обновить</span>
                            </button>
                            <button
                              type="button"
                              className="btn-primary"
                              disabled={isBusy || isPending}
                              onClick={() => handleCommand(kiosk, "exit")}
                              title="Удалённо закрыть режим киоска на этом устройстве"
                              style={{
                                padding: "6px 11px",
                                fontSize: 12,
                                background: "#c53030",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 5,
                              }}
                            >
                              <Power size={13} />
                              <span>Выйти из киоска</span>
                            </button>
                          </>
                        ) : null}

                        <button
                          type="button"
                          className="btn-ghost"
                          disabled={isBusy || isPending}
                          onClick={() => handleDeleteOne(kiosk)}
                          title="Удалить сессию из списка"
                          style={{
                            padding: "6px 8px",
                            fontSize: 12,
                            color: "#b1462b",
                            borderColor: "#e4b2a5",
                            display: "inline-flex",
                            alignItems: "center",
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {totalCount > kiosks.length ? (
        <div style={{ marginTop: 12, fontSize: 12, color: "var(--ink-muted)" }}>
          Показаны последние {kiosks.length} из {totalCount} сессий. Используйте кнопки очистки сверху, чтобы удалить старые разовые визиты.
        </div>
      ) : null}
    </div>
  );
}
