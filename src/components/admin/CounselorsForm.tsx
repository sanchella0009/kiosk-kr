"use client";

import { useMemo, useState } from "react";
import {
  Check,
  Crop,
  Plus,
  Save,
  Search,
  Star,
  Trash2,
  Upload,
  User,
  UserCheck,
  UserPlus,
} from "lucide-react";
import { ImageCropperModal } from "./ImageCropperModal";

type Counselor = {
  id: string;
  staffMemberId?: string;
  name: string;
  photoUrl: string | null;
  category: string;
  position: string;
  saveToBase?: boolean;
};

type StaffOption = {
  id: string;
  name: string;
  photoUrl: string | null;
  defaultCategory: string;
  defaultPosition: string;
  isPermanent: boolean;
  shiftCount: number;
};

type Props = {
  shift: {
    id: string;
    title: string | null;
    startDate: Date;
    endDate: Date;
    counselors: string | null;
  };
  staffDirectory: StaffOption[];
  saveCounselorsAction: (
    shiftId: string,
    counselorsJson: string
  ) => Promise<{ success: boolean; error?: string }>;
};

export function CounselorsForm({ shift, staffDirectory, saveCounselorsAction }: Props) {
  const [counselors, setCounselors] = useState<Counselor[]>(() => {
    if (!shift.counselors) return [];
    try {
      const parsed = JSON.parse(shift.counselors) as Array<Partial<Counselor>>;
      return parsed.map((c) => ({
        id: c.id || crypto.randomUUID(),
        staffMemberId: c.staffMemberId,
        name: c.name || "",
        photoUrl: c.photoUrl || null,
        category: c.category || "Администрация",
        position: c.position || "",
      }));
    } catch {
      return [];
    }
  });

  const [staffSearch, setStaffSearch] = useState("");
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState("Администрация");
  const [newPosition, setNewPosition] = useState("");
  const [newPhotoUrl, setNewPhotoUrl] = useState<string | null>(null);
  const [saveNewToBase, setSaveNewToBase] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // Cropper state
  const [croppingImage, setCroppingImage] = useState<{ src: string; index?: number } | null>(null);

  const assignedStaffIds = useMemo(() => {
    const ids = new Set<string>();
    const names = new Set<string>();
    counselors.forEach((c) => {
      if (c.staffMemberId) ids.add(c.staffMemberId);
      names.add(c.name.trim().toLowerCase());
    });
    return { ids, names };
  }, [counselors]);

  const filteredDirectory = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return staffDirectory.filter((s) => {
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.defaultCategory.toLowerCase().includes(q) ||
        s.defaultPosition.toLowerCase().includes(q)
      );
    });
  }, [staffDirectory, staffSearch]);

  const isStaffAdded = (s: StaffOption) =>
    assignedStaffIds.ids.has(s.id) || assignedStaffIds.names.has(s.name.trim().toLowerCase());

  const addFromDirectory = (s: StaffOption) => {
    if (isStaffAdded(s)) return;
    setCounselors((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        staffMemberId: s.id,
        name: s.name,
        photoUrl: s.photoUrl,
        category: s.defaultCategory || "Вожатые",
        position: s.defaultPosition || "",
        saveToBase: true,
      },
    ]);
  };

  const addAllPermanent = () => {
    const toAdd = staffDirectory.filter((s) => s.isPermanent && !isStaffAdded(s));
    if (toAdd.length === 0) return;
    setCounselors((prev) => [
      ...prev,
      ...toAdd.map((s) => ({
        id: crypto.randomUUID(),
        staffMemberId: s.id,
        name: s.name,
        photoUrl: s.photoUrl,
        category: s.defaultCategory || "Вожатые",
        position: s.defaultPosition || "",
        saveToBase: true,
      })),
    ]);
  };

  const handleFileChange = (file: File, index?: number) => {
    const src = URL.createObjectURL(file);
    setCroppingImage({ src, index });
  };

  const handleStartRecrop = (src: string, index?: number) => {
    setCroppingImage({ src, index });
  };

  const handleCancelCrop = () => {
    if (croppingImage && croppingImage.src.startsWith("blob:")) {
      URL.revokeObjectURL(croppingImage.src);
    }
    setCroppingImage(null);
  };

  const handleSaveCrop = (blob: Blob) => {
    if (!croppingImage) return;
    if (croppingImage.src.startsWith("blob:")) {
      URL.revokeObjectURL(croppingImage.src);
    }
    const file = new File([blob], "avatar.jpg", { type: "image/jpeg" });
    handlePhotoUpload(file, croppingImage.index);
    setCroppingImage(null);
  };

  const handlePhotoUpload = async (file: File, index?: number) => {
    setUploading(true);
    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch("/api/editor/upload-image", {
        method: "POST",
        body: formData,
        credentials: "same-origin",
      });
      if (!res.ok) throw new Error("Upload failed");
      const data = (await res.json()) as { url?: string };
      if (data.url) {
        if (index !== undefined) {
          setCounselors((prev) =>
            prev.map((c, i) => (i === index ? { ...c, photoUrl: data.url! } : c))
          );
        } else {
          setNewPhotoUrl(data.url);
        }
      }
    } catch {
      alert("Не удалось загрузить фото");
    } finally {
      setUploading(false);
    }
  };

  const addCounselor = () => {
    if (!newName.trim()) return;
    const newCounselor: Counselor = {
      id: crypto.randomUUID(),
      name: newName.trim(),
      photoUrl: newPhotoUrl,
      category: newCategory.trim() || "Вожатые",
      position: newPosition.trim(),
      saveToBase: saveNewToBase,
    };
    setCounselors((prev) => [...prev, newCounselor]);
    setNewName("");
    setNewPosition("");
    setNewPhotoUrl(null);
  };

  const removeCounselor = (id: string) => {
    setCounselors((prev) => prev.filter((c) => c.id !== id));
  };

  const updateCounselorField = (
    index: number,
    field: "name" | "category" | "position",
    value: string
  ) => {
    setCounselors((prev) =>
      prev.map((c, i) => (i === index ? { ...c, [field]: value } : c))
    );
  };

  const removePhoto = (index: number) => {
    setCounselors((prev) =>
      prev.map((c, i) => (i === index ? { ...c, photoUrl: null } : c))
    );
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const json = JSON.stringify(counselors);
      const res = await saveCounselorsAction(shift.id, json);
      if (res.success) {
        setMessage("Сохранено успешно! История работы сотрудников обновлена.");
      } else {
        setMessage(res.error || "Ошибка при сохранении");
      }
    } catch {
      setMessage("Ошибка соединения");
    } finally {
      setSaving(false);
    }
  };

  const remainingPermanentCount = staffDirectory.filter(
    (s) => s.isPermanent && !isStaffAdded(s)
  ).length;

  return (
    <div className="list" style={{ gap: 20 }}>
      {/* Quick picker from permanent Staff Directory */}
      {staffDirectory.length > 0 ? (
        <div
          style={{
            padding: 16,
            borderRadius: 16,
            background: "#f8fbff",
            border: "1.5px solid #cfe0f2",
            display: "grid",
            gap: 12,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 10,
            }}
          >
            <h4 style={{ margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
              <UserCheck size={18} color="#2b7a78" />
              <span>Выбрать из базы сотрудников ({staffDirectory.length})</span>
            </h4>
            {remainingPermanentCount > 0 ? (
              <button
                type="button"
                className="btn-ghost"
                onClick={addAllPermanent}
                style={{
                  padding: "6px 12px",
                  fontSize: 13,
                  borderColor: "#2b7a78",
                  color: "#2b7a78",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <Star size={14} fill="currentColor" />
                <span>Добавить всех постоянных ({remainingPermanentCount})</span>
              </button>
            ) : null}
          </div>

          <div style={{ position: "relative" }}>
            <Search
              size={15}
              color="var(--ink-muted)"
              style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)" }}
            />
            <input
              className="input"
              style={{ padding: "7px 12px 7px 34px", fontSize: 14, width: "100%" }}
              placeholder="Быстрый поиск по базе сотрудников..."
              value={staffSearch}
              onChange={(e) => setStaffSearch(e.target.value)}
            />
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))",
              gap: 8,
              maxHeight: 240,
              overflowY: "auto",
              paddingRight: 4,
            }}
          >
            {filteredDirectory.map((s) => {
              const added = isStaffAdded(s);
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => addFromDirectory(s)}
                  disabled={added}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    padding: "8px 10px",
                    borderRadius: 12,
                    border: added ? "1px solid #b8dfc6" : "1px solid #d7e4f0",
                    background: added ? "#eefaf2" : "#ffffff",
                    textAlign: "left",
                    cursor: added ? "default" : "pointer",
                    opacity: added ? 0.85 : 1,
                  }}
                >
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: "50%",
                      overflow: "hidden",
                      background: "#f0e4cc",
                      display: "grid",
                      placeItems: "center",
                      flexShrink: 0,
                      color: "var(--ink-muted)",
                    }}
                  >
                    {s.photoUrl ? (
                      <img
                        src={s.photoUrl}
                        alt={s.name}
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                      />
                    ) : (
                      <User size={16} />
                    )}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: 13,
                        color: "var(--ink)",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {s.name}
                    </div>
                    <div
                      style={{
                        fontSize: 11,
                        color: "var(--ink-muted)",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {s.defaultCategory}
                      {s.defaultPosition ? ` · ${s.defaultPosition}` : ""}
                    </div>
                  </div>
                  <span style={{ color: added ? "#1f6f54" : "var(--accent)", flexShrink: 0 }}>
                    {added ? <Check size={16} strokeWidth={2.4} /> : <Plus size={16} strokeWidth={2.4} />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Current shift counselors */}
      <div className="counselors-list" style={{ display: "grid", gap: 12 }}>
        <h3 style={{ margin: 0, fontSize: 17 }}>Состав этой смены ({counselors.length})</h3>
        {counselors.map((counselor, index) => (
          <div
            key={counselor.id}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 16,
              padding: "12px 16px",
              borderRadius: 16,
              background: "#fff",
              border: "1px solid #f0dec2",
              flexWrap: "wrap",
            }}
          >
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: "50%",
                overflow: "hidden",
                background: "#f0e4cc",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
                border: "2px solid var(--accent)",
                position: "relative",
                color: "var(--ink-muted)",
              }}
            >
              {counselor.photoUrl ? (
                <img
                  src={counselor.photoUrl}
                  alt={counselor.name}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              ) : (
                <User size={26} strokeWidth={1.8} />
              )}
            </div>

            <div style={{ flex: 1, minWidth: 200, display: "flex", flexDirection: "column", gap: 6 }}>
              <input
                className="input"
                style={{ padding: "6px 10px", fontSize: 15 }}
                type="text"
                placeholder="Имя и отчество"
                value={counselor.name}
                onChange={(e) => updateCounselorField(index, "name", e.target.value)}
              />
              <input
                className="input"
                style={{ padding: "6px 10px", fontSize: 13, borderColor: "#e2c080" }}
                type="text"
                placeholder="Категория (например: Администрация, 1 отряд)"
                value={counselor.category}
                onChange={(e) => updateCounselorField(index, "category", e.target.value)}
              />
              <input
                className="input"
                style={{ padding: "6px 10px", fontSize: 13, borderColor: "#cbd5e1" }}
                type="text"
                placeholder="Должность (например: Вожатый, Директор)"
                value={counselor.position || ""}
                onChange={(e) => updateCounselorField(index, "position", e.target.value)}
              />
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <label
                  className="btn-ghost"
                  style={{
                    padding: "4px 10px",
                    fontSize: 13,
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 5,
                  }}
                >
                  <Upload size={13} />
                  <span>Выбрать фото</span>
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: "none" }}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleFileChange(file, index);
                      e.currentTarget.value = "";
                    }}
                  />
                </label>
                {counselor.photoUrl && (
                  <>
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{
                        padding: "4px 10px",
                        fontSize: 13,
                        borderColor: "var(--accent)",
                        color: "var(--accent)",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 5,
                      }}
                      onClick={() => handleStartRecrop(counselor.photoUrl!, index)}
                    >
                      <Crop size={13} />
                      <span>Кадрировать</span>
                    </button>
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{ padding: "4px 10px", fontSize: 13, borderColor: "#b1462b", color: "#b1462b" }}
                      onClick={() => removePhoto(index)}
                    >
                      Удалить фото
                    </button>
                  </>
                )}
              </div>
            </div>

            <button
              type="button"
              className="btn-ghost"
              style={{
                borderColor: "#b1462b",
                color: "#b1462b",
                padding: "8px 12px",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
              }}
              onClick={() => removeCounselor(counselor.id)}
            >
              <Trash2 size={14} />
              <span>Убрать</span>
            </button>
          </div>
        ))}

        {counselors.length === 0 && (
          <div style={{ color: "var(--ink-muted)", fontStyle: "italic" }}>
            Сотрудники в эту смену пока не добавлены — выберите их из базы выше или добавьте нового ниже.
          </div>
        )}
      </div>

      {/* Add new counselor manually */}
      <div
        className="add-counselor-form"
        style={{
          padding: 16,
          borderRadius: 16,
          background: "var(--bg-deep)",
          border: "2px dashed #e6cfa8",
          display: "flex",
          flexDirection: "column",
          gap: 12,
        }}
      >
        <h4 style={{ fontWeight: 700, margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
          <UserPlus size={18} color="var(--accent)" />
          <span>Добавить нового сотрудника вручную</span>
        </h4>
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: "50%",
              overflow: "hidden",
              background: "#fff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              border: "1px solid #e6cfa8",
              flexShrink: 0,
              color: "var(--ink-muted)",
            }}
          >
            {newPhotoUrl ? (
              <img
                src={newPhotoUrl}
                alt="Превью"
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
            ) : (
              <User size={22} />
            )}
          </div>

          <div style={{ flex: 1, minWidth: 200, display: "flex", flexDirection: "column", gap: 6 }}>
            <input
              className="input"
              style={{ padding: "8px 12px" }}
              type="text"
              placeholder="Имя и отчество нового сотрудника"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <input
              className="input"
              style={{ padding: "8px 12px" }}
              type="text"
              placeholder="Категория (например: Администрация, 1 отряд)"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
            />
            <input
              className="input"
              style={{ padding: "8px 12px" }}
              type="text"
              placeholder="Должность (например: Вожатый, Директор)"
              value={newPosition}
              onChange={(e) => setNewPosition(e.target.value)}
            />
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <label
                className="btn-ghost"
                style={{
                  padding: "6px 12px",
                  fontSize: 14,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <Upload size={14} />
                <span>Загрузить фото</span>
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: "none" }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleFileChange(file);
                    e.currentTarget.value = "";
                  }}
                />
              </label>
              {newPhotoUrl && (
                <>
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ padding: "6px 12px", fontSize: 14, borderColor: "var(--accent)", color: "var(--accent)" }}
                    onClick={() => handleStartRecrop(newPhotoUrl)}
                  >
                    Кадрировать
                  </button>
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ padding: "6px 12px", fontSize: 14, borderColor: "#b1462b", color: "#b1462b" }}
                    onClick={() => setNewPhotoUrl(null)}
                  >
                    Сбросить фото
                  </button>
                </>
              )}
            </div>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600, marginTop: 4, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={saveNewToBase}
                onChange={(e) => setSaveNewToBase(e.target.checked)}
                style={{ width: 16, height: 16, accentColor: "var(--accent)" }}
              />
              <span>Сохранить в общую базу сотрудников (с фото и историей смен)</span>
            </label>
          </div>
        </div>

        <button
          type="button"
          className="btn-primary"
          style={{ alignSelf: "flex-start", display: "inline-flex", alignItems: "center", gap: 6 }}
          onClick={addCounselor}
          disabled={!newName.trim() || uploading}
        >
          <Plus size={16} />
          <span>Добавить в список смены</span>
        </button>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 16, marginTop: 8, flexWrap: "wrap" }}>
        <button
          type="button"
          className="btn-primary"
          onClick={handleSave}
          disabled={saving || uploading}
          style={{
            background: "var(--accent-2)",
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          <Save size={17} />
          <span>{saving ? "Сохранение..." : "Сохранить состав смены"}</span>
        </button>
        {message && (
          <span
            style={{
              fontWeight: 600,
              color: message.startsWith("Сохранено") ? "#1f5f2c" : "#b1462b",
            }}
          >
            {message}
          </span>
        )}
      </div>

      {croppingImage && (
        <ImageCropperModal
          src={croppingImage.src}
          onCancel={handleCancelCrop}
          onSave={handleSaveCrop}
        />
      )}
    </div>
  );
}
