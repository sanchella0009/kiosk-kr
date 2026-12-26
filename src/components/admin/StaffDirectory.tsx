"use client";

import { useMemo, useState, useTransition } from "react";
import {
  CalendarDays,
  Check,
  Crop,
  Edit3,
  History,
  Plus,
  Search,
  Star,
  Trash2,
  Upload,
  User,
  UserPlus,
  X,
} from "lucide-react";
import { ImageCropperModal } from "./ImageCropperModal";
import {
  addStaffShiftHistoryAction,
  createStaffMemberAction,
  deleteStaffMemberAction,
  deleteStaffShiftHistoryAction,
  toggleStaffPermanentAction,
  updateStaffMemberAction,
} from "@/app/actions/staff";

export type StaffHistoryDTO = {
  id: string;
  shiftId: string | null;
  shiftTitle: string;
  shiftStartDate: string;
  shiftEndDate: string;
  category: string;
  position: string;
};

export type StaffMemberDTO = {
  id: string;
  name: string;
  photoUrl: string | null;
  defaultCategory: string;
  defaultPosition: string;
  isPermanent: boolean;
  notes: string | null;
  shiftHistory: StaffHistoryDTO[];
};

type Props = {
  initialStaff: StaffMemberDTO[];
};

function formatRange(startIso: string, endIso: string) {
  const fmt = new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  return `${fmt.format(new Date(startIso))} – ${fmt.format(new Date(endIso))}`;
}

export function StaffDirectory({ initialStaff }: Props) {
  const [staff, setStaff] = useState<StaffMemberDTO[]>(initialStaff);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "permanent">("all");
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);

  // Create form state
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState("Вожатые");
  const [newPosition, setNewPosition] = useState("");
  const [newIsPermanent, setNewIsPermanent] = useState(false);
  const [newNotes, setNewNotes] = useState("");
  const [newPhotoUrl, setNewPhotoUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  // Edit form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    name: string;
    defaultCategory: string;
    defaultPosition: string;
    isPermanent: boolean;
    notes: string;
    photoUrl: string | null;
  } | null>(null);

  // Manual history modal/inline state
  const [addingHistoryForId, setAddingHistoryForId] = useState<string | null>(null);
  const [histTitle, setHistTitle] = useState("");
  const [histStart, setHistStart] = useState("");
  const [histEnd, setHistEnd] = useState("");
  const [histCategory, setHistCategory] = useState("");
  const [histPosition, setHistPosition] = useState("");

  // Image cropper state
  const [cropState, setCropState] = useState<{
    src: string;
    target: "new" | "edit";
  } | null>(null);

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staff.filter((m) => {
      if (filter === "permanent" && !m.isPermanent) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.defaultCategory.toLowerCase().includes(q) ||
        m.defaultPosition.toLowerCase().includes(q) ||
        (m.notes && m.notes.toLowerCase().includes(q)) ||
        m.shiftHistory.some((h) => h.shiftTitle.toLowerCase().includes(q))
      );
    });
  }, [staff, search, filter]);

  const permanentCount = useMemo(
    () => staff.filter((m) => m.isPermanent).length,
    [staff]
  );

  const openCropper = (file: File, target: "new" | "edit") => {
    const src = URL.createObjectURL(file);
    setCropState({ src, target });
  };

  const handleCancelCrop = () => {
    if (cropState?.src.startsWith("blob:")) {
      URL.revokeObjectURL(cropState.src);
    }
    setCropState(null);
  };

  const handleSaveCrop = async (blob: Blob) => {
    if (!cropState) return;
    const target = cropState.target;
    if (cropState.src.startsWith("blob:")) {
      URL.revokeObjectURL(cropState.src);
    }
    setCropState(null);
    setUploading(true);

    const formData = new FormData();
    formData.append("file", new File([blob], "staff-avatar.jpg", { type: "image/jpeg" }));

    try {
      const res = await fetch("/api/editor/upload-image", {
        method: "POST",
        body: formData,
        credentials: "same-origin",
      });
      if (!res.ok) throw new Error("Upload failed");
      const data = (await res.json()) as { url?: string };
      if (data.url) {
        if (target === "new") {
          setNewPhotoUrl(data.url);
        } else {
          setEditDraft((prev) => (prev ? { ...prev, photoUrl: data.url! } : prev));
        }
      }
    } catch {
      alert("Не удалось загрузить фото");
    } finally {
      setUploading(false);
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setFeedback(null);

    startTransition(async () => {
      const res = await createStaffMemberAction({
        name: newName,
        photoUrl: newPhotoUrl,
        defaultCategory: newCategory,
        defaultPosition: newPosition,
        isPermanent: newIsPermanent,
        notes: newNotes,
      });

      if (res.success && res.member) {
        const dto: StaffMemberDTO = {
          id: res.member.id,
          name: res.member.name,
          photoUrl: res.member.photoUrl,
          defaultCategory: res.member.defaultCategory,
          defaultPosition: res.member.defaultPosition,
          isPermanent: res.member.isPermanent,
          notes: res.member.notes,
          shiftHistory: [],
        };
        setStaff((prev) => [dto, ...prev]);
        setNewName("");
        setNewPosition("");
        setNewNotes("");
        setNewPhotoUrl(null);
        setNewIsPermanent(false);
        setFeedback(`Сотрудник «${dto.name}» добавлен в базу`);
      } else {
        setFeedback(res.error || "Не удалось добавить сотрудника");
      }
    });
  };

  const startEdit = (m: StaffMemberDTO) => {
    setEditingId(m.id);
    setEditDraft({
      name: m.name,
      defaultCategory: m.defaultCategory,
      defaultPosition: m.defaultPosition,
      isPermanent: m.isPermanent,
      notes: m.notes || "",
      photoUrl: m.photoUrl,
    });
  };

  const handleSaveEdit = () => {
    if (!editingId || !editDraft || !editDraft.name.trim()) return;
    setFeedback(null);
    const id = editingId;
    const draft = editDraft;

    startTransition(async () => {
      const res = await updateStaffMemberAction({
        id,
        name: draft.name,
        photoUrl: draft.photoUrl,
        defaultCategory: draft.defaultCategory,
        defaultPosition: draft.defaultPosition,
        isPermanent: draft.isPermanent,
        notes: draft.notes,
      });

      if (res.success && res.member) {
        setStaff((prev) =>
          prev.map((m) =>
            m.id === id
              ? {
                  ...m,
                  name: res.member!.name,
                  photoUrl: res.member!.photoUrl,
                  defaultCategory: res.member!.defaultCategory,
                  defaultPosition: res.member!.defaultPosition,
                  isPermanent: res.member!.isPermanent,
                  notes: res.member!.notes,
                }
              : m
          )
        );
        setEditingId(null);
        setEditDraft(null);
        setFeedback("Данные сотрудника обновлены");
      } else {
        setFeedback(res.error || "Ошибка сохранения");
      }
    });
  };

  const handleTogglePermanent = (m: StaffMemberDTO) => {
    const next = !m.isPermanent;
    setStaff((prev) =>
      prev.map((item) => (item.id === m.id ? { ...item, isPermanent: next } : item))
    );
    startTransition(async () => {
      const res = await toggleStaffPermanentAction(m.id, next);
      if (!res.success) {
        setStaff((prev) =>
          prev.map((item) => (item.id === m.id ? { ...item, isPermanent: !next } : item))
        );
      }
    });
  };

  const handleDelete = (m: StaffMemberDTO) => {
    if (!window.confirm(`Удалить сотрудника «${m.name}» и всю его историю смен из базы?`)) {
      return;
    }
    startTransition(async () => {
      const res = await deleteStaffMemberAction(m.id);
      if (res.success) {
        setStaff((prev) => prev.filter((item) => item.id !== m.id));
        setFeedback(`Сотрудник «${m.name}» удалён`);
      }
    });
  };

  const openAddHistory = (m: StaffMemberDTO) => {
    setAddingHistoryForId(m.id);
    setHistTitle("");
    setHistStart("");
    setHistEnd("");
    setHistCategory(m.defaultCategory);
    setHistPosition(m.defaultPosition);
  };

  const handleAddHistory = (staffMemberId: string) => {
    if (!histTitle.trim() || !histStart || !histEnd) return;
    startTransition(async () => {
      const res = await addStaffShiftHistoryAction({
        staffMemberId,
        shiftTitle: histTitle,
        shiftStartDate: histStart,
        shiftEndDate: histEnd,
        category: histCategory,
        position: histPosition,
      });
      if (res.success && res.entry) {
        const entryDTO: StaffHistoryDTO = {
          id: res.entry.id,
          shiftId: res.entry.shiftId,
          shiftTitle: res.entry.shiftTitle,
          shiftStartDate: res.entry.shiftStartDate.toISOString(),
          shiftEndDate: res.entry.shiftEndDate.toISOString(),
          category: res.entry.category,
          position: res.entry.position,
        };
        setStaff((prev) =>
          prev.map((m) =>
            m.id === staffMemberId
              ? { ...m, shiftHistory: [entryDTO, ...m.shiftHistory] }
              : m
          )
        );
        setAddingHistoryForId(null);
      }
    });
  };

  const handleDeleteHistory = (staffMemberId: string, historyId: string) => {
    startTransition(async () => {
      const res = await deleteStaffShiftHistoryAction(historyId);
      if (res.success) {
        setStaff((prev) =>
          prev.map((m) =>
            m.id === staffMemberId
              ? {
                  ...m,
                  shiftHistory: m.shiftHistory.filter((h) => h.id !== historyId),
                }
              : m
          )
        );
      }
    });
  };

  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1.85fr", gap: 24, alignItems: "start" }}>
      {/* Add Staff Member Form */}
      <div className="admin-card">
        <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <UserPlus size={20} strokeWidth={2.1} color="var(--accent)" aria-hidden />
          <span>Новый сотрудник</span>
        </h2>
        <p style={{ color: "var(--ink-muted)", fontSize: 13, marginTop: 4 }}>
          Сотрудники хранятся в базе постоянно — с фото и историей всех смен, даже после автоудаления старых смен.
        </p>

        <form onSubmit={handleCreate} style={{ display: "grid", gap: 12, marginTop: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: "50%",
                overflow: "hidden",
                background: "#f3ece1",
                border: "2px solid #e6d5bc",
                display: "grid",
                placeItems: "center",
                flexShrink: 0,
                color: "var(--ink-muted)",
              }}
            >
              {newPhotoUrl ? (
                <img
                  src={newPhotoUrl}
                  alt="Фото"
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              ) : (
                <User size={26} strokeWidth={1.8} />
              )}
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <label
                className="btn-ghost"
                style={{
                  padding: "6px 12px",
                  fontSize: 13,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  cursor: "pointer",
                }}
              >
                <Upload size={14} strokeWidth={2.1} />
                <span>{uploading ? "Загрузка..." : "Загрузить фото"}</span>
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: "none" }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) openCropper(f, "new");
                    e.currentTarget.value = "";
                  }}
                />
              </label>
              {newPhotoUrl ? (
                <>
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ padding: "6px 10px", fontSize: 13 }}
                    onClick={() => setCropState({ src: newPhotoUrl, target: "new" })}
                  >
                    <Crop size={14} />
                  </button>
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ padding: "6px 10px", fontSize: 13, color: "#b1462b", borderColor: "#e4b2a5" }}
                    onClick={() => setNewPhotoUrl(null)}
                  >
                    <X size={14} />
                  </button>
                </>
              ) : null}
            </div>
          </div>

          <input
            className="input"
            placeholder="Имя и отчество (или ФИО)"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            required
          />
          <input
            className="input"
            placeholder="Категория по умолчанию (Администрация, 1 отряд...)"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
          />
          <input
            className="input"
            placeholder="Должность (Директор, Вожатый, Методист...)"
            value={newPosition}
            onChange={(e) => setNewPosition(e.target.value)}
          />
          <input
            className="input"
            placeholder="Заметка (необязательно)"
            value={newNotes}
            onChange={(e) => setNewNotes(e.target.value)}
          />

          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "10px 12px",
              borderRadius: 12,
              background: newIsPermanent ? "#eef8f2" : "#faf5ec",
              border: newIsPermanent ? "1px solid #a9dfc0" : "1px solid #eadcc6",
              cursor: "pointer",
              fontSize: 14,
              fontWeight: 600,
            }}
          >
            <input
              type="checkbox"
              checked={newIsPermanent}
              onChange={(e) => setNewIsPermanent(e.target.checked)}
              style={{ width: 17, height: 17, accentColor: "var(--accent)" }}
            />
            <span>Работает постоянно (добавлять в новые смены автоматически)</span>
          </label>

          <button
            type="submit"
            className="btn-primary"
            disabled={isPending || uploading || !newName.trim()}
            style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8 }}
          >
            <Plus size={18} strokeWidth={2.2} />
            <span>Добавить в базу</span>
          </button>

          {feedback ? (
            <div style={{ fontSize: 13, fontWeight: 600, color: "#1f5f2c" }}>{feedback}</div>
          ) : null}
        </form>
      </div>

      {/* Staff Directory List */}
      <div className="admin-card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
            marginBottom: 16,
          }}
        >
          <h2 style={{ margin: 0 }}>База сотрудников ({staff.length})</h2>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              className={`date-tab${filter === "all" ? " active" : ""}`}
              onClick={() => setFilter("all")}
            >
              Все ({staff.length})
            </button>
            <button
              type="button"
              className={`date-tab${filter === "permanent" ? " active" : ""}`}
              onClick={() => setFilter("permanent")}
            >
              Постоянные ({permanentCount})
            </button>
          </div>
        </div>

        {/* Search */}
        <div style={{ position: "relative", marginBottom: 16 }}>
          <Search
            size={16}
            color="var(--ink-muted)"
            style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)" }}
          />
          <input
            className="input"
            style={{ paddingLeft: 36, width: "100%" }}
            placeholder="Поиск по имени, должности или названию смены..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div style={{ display: "grid", gap: 14 }}>
          {filteredStaff.length === 0 ? (
            <div style={{ color: "var(--ink-muted)", fontStyle: "italic", padding: 12 }}>
              Сотрудники не найдены.
            </div>
          ) : (
            filteredStaff.map((member) => {
              const isEditing = editingId === member.id && editDraft !== null;
              const isAddingHist = addingHistoryForId === member.id;

              return (
                <div
                  key={member.id}
                  className="card"
                  style={{
                    padding: 16,
                    background: "#fff",
                    border: member.isPermanent ? "1.5px solid #b9e0ca" : "1px solid #eedec6",
                    display: "grid",
                    gap: 12,
                  }}
                >
                  {isEditing ? (
                    <div style={{ display: "grid", gap: 10 }}>
                      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                        <div
                          style={{
                            width: 60,
                            height: 60,
                            borderRadius: "50%",
                            overflow: "hidden",
                            background: "#f3ece1",
                            display: "grid",
                            placeItems: "center",
                            border: "2px solid var(--accent)",
                            flexShrink: 0,
                          }}
                        >
                          {editDraft.photoUrl ? (
                            <img
                              src={editDraft.photoUrl}
                              alt={editDraft.name}
                              style={{ width: "100%", height: "100%", objectFit: "cover" }}
                            />
                          ) : (
                            <User size={24} />
                          )}
                        </div>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                          <label
                            className="btn-ghost"
                            style={{ padding: "5px 10px", fontSize: 13, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}
                          >
                            <Upload size={14} />
                            <span>Новое фото</span>
                            <input
                              type="file"
                              accept="image/*"
                              style={{ display: "none" }}
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) openCropper(f, "edit");
                                e.currentTarget.value = "";
                              }}
                            />
                          </label>
                          {editDraft.photoUrl ? (
                            <>
                              <button
                                type="button"
                                className="btn-ghost"
                                style={{ padding: "5px 10px", fontSize: 13 }}
                                onClick={() => setCropState({ src: editDraft.photoUrl!, target: "edit" })}
                              >
                                Кадрировать
                              </button>
                              <button
                                type="button"
                                className="btn-ghost"
                                style={{ padding: "5px 10px", fontSize: 13, color: "#b1462b", borderColor: "#e4b2a5" }}
                                onClick={() => setEditDraft({ ...editDraft, photoUrl: null })}
                              >
                                Убрать фото
                              </button>
                            </>
                          ) : null}
                        </div>
                      </div>

                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                        <input
                          className="input"
                          value={editDraft.name}
                          onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })}
                          placeholder="Имя и отчество"
                        />
                        <input
                          className="input"
                          value={editDraft.defaultCategory}
                          onChange={(e) => setEditDraft({ ...editDraft, defaultCategory: e.target.value })}
                          placeholder="Категория по умолчанию"
                        />
                        <input
                          className="input"
                          value={editDraft.defaultPosition}
                          onChange={(e) => setEditDraft({ ...editDraft, defaultPosition: e.target.value })}
                          placeholder="Должность"
                        />
                        <input
                          className="input"
                          value={editDraft.notes}
                          onChange={(e) => setEditDraft({ ...editDraft, notes: e.target.value })}
                          placeholder="Заметка"
                        />
                      </div>

                      <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 14, fontWeight: 600, cursor: "pointer" }}>
                        <input
                          type="checkbox"
                          checked={editDraft.isPermanent}
                          onChange={(e) => setEditDraft({ ...editDraft, isPermanent: e.target.checked })}
                          style={{ width: 16, height: 16, accentColor: "var(--accent)" }}
                        />
                        <span>Работает постоянно (на всех сменах)</span>
                      </label>

                      <div style={{ display: "flex", gap: 8 }}>
                        <button
                          type="button"
                          className="btn-primary"
                          onClick={handleSaveEdit}
                          disabled={isPending || uploading}
                          style={{ padding: "8px 16px", fontSize: 14, display: "inline-flex", alignItems: "center", gap: 6 }}
                        >
                          <Check size={15} />
                          <span>Сохранить</span>
                        </button>
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={() => {
                            setEditingId(null);
                            setEditDraft(null);
                          }}
                          style={{ padding: "8px 14px", fontSize: 14 }}
                        >
                          Отмена
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                        <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
                          <div
                            style={{
                              width: 58,
                              height: 58,
                              borderRadius: "50%",
                              overflow: "hidden",
                              background: "#f3ece1",
                              border: member.isPermanent ? "2px solid #2b7a78" : "2px solid #e8d8c0",
                              display: "grid",
                              placeItems: "center",
                              flexShrink: 0,
                              color: "var(--ink-muted)",
                            }}
                          >
                            {member.photoUrl ? (
                              <img
                                src={member.photoUrl}
                                alt={member.name}
                                style={{ width: "100%", height: "100%", objectFit: "cover" }}
                              />
                            ) : (
                              <User size={24} strokeWidth={1.8} />
                            )}
                          </div>
                          <div>
                            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                              <strong style={{ fontSize: 16 }}>{member.name}</strong>
                              {member.isPermanent ? (
                                <span
                                  style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 4,
                                    fontSize: 12,
                                    fontWeight: 700,
                                    padding: "2px 8px",
                                    borderRadius: 999,
                                    background: "#daf3e5",
                                    color: "#165c3e",
                                  }}
                                >
                                  <Star size={12} fill="currentColor" />
                                  <span>Постоянный</span>
                                </span>
                              ) : null}
                            </div>
                            <div style={{ fontSize: 13, color: "var(--ink-muted)", marginTop: 3 }}>
                              {member.defaultCategory}
                              {member.defaultPosition ? ` · ${member.defaultPosition}` : ""}
                            </div>
                            {member.notes ? (
                              <div style={{ fontSize: 12, color: "var(--ink-muted)", marginTop: 2 }}>
                                {member.notes}
                              </div>
                            ) : null}
                          </div>
                        </div>

                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                          <button
                            type="button"
                            className="btn-ghost"
                            onClick={() => handleTogglePermanent(member)}
                            title="Переключить статус постоянного сотрудника"
                            style={{
                              padding: "6px 10px",
                              fontSize: 12,
                              borderColor: member.isPermanent ? "#2b7a78" : "#dfcfb7",
                              color: member.isPermanent ? "#2b7a78" : "var(--ink-muted)",
                            }}
                          >
                            {member.isPermanent ? "Постоянный ✓" : "Сделать постоянным"}
                          </button>
                          <button
                            type="button"
                            className="btn-ghost"
                            onClick={() => startEdit(member)}
                            style={{ padding: "6px 10px", fontSize: 13, display: "inline-flex", alignItems: "center", gap: 5 }}
                          >
                            <Edit3 size={14} />
                            <span>Изменить</span>
                          </button>
                          <button
                            type="button"
                            className="btn-ghost"
                            onClick={() => handleDelete(member)}
                            style={{ padding: "6px 9px", fontSize: 13, color: "#b1462b", borderColor: "#e4b2a5" }}
                            title="Удалить из базы"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>

                      {/* Shift Work History */}
                      <div
                        style={{
                          paddingTop: 10,
                          borderTop: "1px solid #f2e8d9",
                          display: "grid",
                          gap: 8,
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                          <span
                            style={{
                              fontSize: 13,
                              fontWeight: 700,
                              color: "var(--ink-muted)",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                            }}
                          >
                            <History size={14} />
                            <span>История смен ({member.shiftHistory.length})</span>
                          </span>
                          <button
                            type="button"
                            className="btn-ghost"
                            onClick={() => (isAddingHist ? setAddingHistoryForId(null) : openAddHistory(member))}
                            style={{ padding: "3px 9px", fontSize: 12, display: "inline-flex", alignItems: "center", gap: 4 }}
                          >
                            <Plus size={13} />
                            <span>Отметить смену</span>
                          </button>
                        </div>

                        {member.shiftHistory.length === 0 ? (
                          <div style={{ fontSize: 12, color: "var(--ink-muted)", fontStyle: "italic" }}>
                            Записей о сменах пока нет.
                          </div>
                        ) : (
                          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                            {member.shiftHistory.map((h) => (
                              <span
                                key={h.id}
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 6,
                                  padding: "4px 10px",
                                  borderRadius: 10,
                                  background: "#faf4ea",
                                  border: "1px solid #ebdcc3",
                                  fontSize: 12,
                                }}
                              >
                                <CalendarDays size={13} color="var(--accent)" />
                                <strong>{h.shiftTitle}</strong>
                                <span style={{ color: "var(--ink-muted)" }}>
                                  ({formatRange(h.shiftStartDate, h.shiftEndDate)})
                                </span>
                                {h.category || h.position ? (
                                  <span style={{ color: "#2b7a78", fontWeight: 600 }}>
                                    · {[h.category, h.position].filter(Boolean).join(" / ")}
                                  </span>
                                ) : null}
                                <button
                                  type="button"
                                  onClick={() => handleDeleteHistory(member.id, h.id)}
                                  title="Удалить отметку о смене"
                                  style={{
                                    border: "none",
                                    background: "transparent",
                                    color: "#998f84",
                                    cursor: "pointer",
                                    padding: 0,
                                    display: "inline-flex",
                                  }}
                                >
                                  <X size={13} />
                                </button>
                              </span>
                            ))}
                          </div>
                        )}

                        {isAddingHist ? (
                          <div
                            style={{
                              marginTop: 4,
                              padding: 10,
                              borderRadius: 12,
                              background: "#faf6ee",
                              border: "1px dashed #dfcaa8",
                              display: "grid",
                              gridTemplateColumns: "1fr 1fr",
                              gap: 8,
                            }}
                          >
                            <input
                              className="input"
                              style={{ padding: "6px 10px", fontSize: 13 }}
                              placeholder="Название смены (напр. Зима 2026)"
                              value={histTitle}
                              onChange={(e) => setHistTitle(e.target.value)}
                            />
                            <input
                              className="input"
                              style={{ padding: "6px 10px", fontSize: 13 }}
                              placeholder="Категория (напр. 2 отряд)"
                              value={histCategory}
                              onChange={(e) => setHistCategory(e.target.value)}
                            />
                            <input
                              className="input"
                              type="date"
                              style={{ padding: "6px 10px", fontSize: 13 }}
                              value={histStart}
                              onChange={(e) => setHistStart(e.target.value)}
                            />
                            <input
                              className="input"
                              type="date"
                              style={{ padding: "6px 10px", fontSize: 13 }}
                              value={histEnd}
                              onChange={(e) => setHistEnd(e.target.value)}
                            />
                            <input
                              className="input"
                              style={{ padding: "6px 10px", fontSize: 13 }}
                              placeholder="Должность"
                              value={histPosition}
                              onChange={(e) => setHistPosition(e.target.value)}
                            />
                            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                              <button
                                type="button"
                                className="btn-primary"
                                style={{ padding: "6px 12px", fontSize: 13 }}
                                onClick={() => handleAddHistory(member.id)}
                                disabled={!histTitle.trim() || !histStart || !histEnd || isPending}
                              >
                                Добавить
                              </button>
                              <button
                                type="button"
                                className="btn-ghost"
                                style={{ padding: "6px 10px", fontSize: 13 }}
                                onClick={() => setAddingHistoryForId(null)}
                              >
                                Отмена
                              </button>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {cropState ? (
        <ImageCropperModal
          src={cropState.src}
          onCancel={handleCancelCrop}
          onSave={handleSaveCrop}
        />
      ) : null}
    </div>
  );
}
