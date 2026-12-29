"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { usePathname } from "next/navigation";
import { Delete, Lock } from "lucide-react";

const REQUIRED_PIN = "9900";
const AUTO_CLOSE_MS = 25000;

export function AdminKioskExit() {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [pin, setPin] = useState("");
  const [status, setStatus] = useState<"idle" | "error" | "success">("idle");
  const [statusMessage, setStatusMessage] = useState("");
  const tapCountRef = useRef(0);
  const lastTapTimeRef = useRef(0);
  const openedAtRef = useRef(0);
  const longPressTimerRef = useRef<NodeJS.Timeout | null>(null);
  const autoCloseTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Reset auto-close timer on any user interaction
  const resetAutoClose = useCallback(() => {
    if (autoCloseTimerRef.current) clearTimeout(autoCloseTimerRef.current);
    autoCloseTimerRef.current = setTimeout(() => {
      setIsOpen(false);
      setPin("");
      setStatus("idle");
    }, AUTO_CLOSE_MS);
  }, []);

  const openModal = useCallback(() => {
    openedAtRef.current = Date.now();
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    setIsOpen(true);
    setPin("");
    setStatus("idle");
    setStatusMessage("");
    resetAutoClose();
  }, [resetAutoClose]);

  const closeModal = useCallback(() => {
    setIsOpen(false);
    setPin("");
    setStatus("idle");
    setStatusMessage("");
    if (autoCloseTimerRef.current) clearTimeout(autoCloseTimerRef.current);
  }, []);

  // Exit application logic
  const performExit = useCallback(async () => {
    setStatus("success");
    setStatusMessage("Завершение работы...");

    try {
      const w = window as any;
      if (w.__TAURI__?.process?.exit) {
        await w.__TAURI__.process.exit(0);
        return;
      }
      if (w.__TAURI__?.core?.invoke) {
        await w.__TAURI__.core.invoke("exit_app");
        return;
      }
      if (w.__TAURI_INTERNALS__?.invoke) {
        await w.__TAURI_INTERNALS__.invoke("exit_app");
        return;
      }
    } catch (err) {
      console.warn("Tauri exit call failed:", err);
    }

    try {
      window.close();
    } catch {
      // Ignored
    }

    setTimeout(() => {
      setStatusMessage("Киоск закрыт. В браузере закройте эту вкладку.");
    }, 800);
  }, []);

  // Handle PIN changes
  useEffect(() => {
    if (!isOpen) return;

    if (pin.length === 4) {
      if (pin === REQUIRED_PIN) {
        performExit();
      } else {
        setStatus("error");
        setStatusMessage("Неверный PIN-код");
        const timer = setTimeout(() => {
          setPin("");
          setStatus("idle");
          setStatusMessage("");
        }, 700);
        return () => clearTimeout(timer);
      }
    }
  }, [pin, isOpen, performExit]);

  // Keyboard shortcut listener (Ctrl+Alt+Q or typing PIN on physical keyboard)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl+Alt+Q shortcut opens exit modal
      if (e.ctrlKey && e.altKey && (e.key === "q" || e.key === "Q" || e.key === "й" || e.key === "Й")) {
        e.preventDefault();
        openModal();
        return;
      }

      if (!isOpen) return;
      resetAutoClose();

      if (e.key === "Escape") {
        e.preventDefault();
        closeModal();
      } else if (e.key >= "0" && e.key <= "9") {
        e.preventDefault();
        setPin((prev) => (prev.length < 4 ? prev + e.key : prev));
      } else if (e.key === "Backspace") {
        e.preventDefault();
        setPin((prev) => prev.slice(0, -1));
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, openModal, closeModal, resetAutoClose]);

  // Corner trigger handler: 3 rapid taps or 1.5s long-press in the top-right corner
  const handleCornerTap = () => {
    const now = Date.now();
    if (now - lastTapTimeRef.current < 1200) {
      tapCountRef.current += 1;
    } else {
      tapCountRef.current = 1;
    }
    lastTapTimeRef.current = now;

    if (tapCountRef.current >= 3) {
      tapCountRef.current = 0;
      openModal();
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
    }
    longPressTimerRef.current = setTimeout(() => {
      tapCountRef.current = 0;
      openModal();
    }, 1500);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    if (!isOpen) {
      handleCornerTap();
    }
  };

  const handlePointerCancelOrLeave = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleKeypadPress = (digit: string) => {
    resetAutoClose();
    if (status === "success") return;
    setPin((prev) => (prev.length < 4 ? prev + digit : prev));
  };

  const handleClear = () => {
    resetAutoClose();
    if (status === "success") return;
    setPin("");
    setStatus("idle");
    setStatusMessage("");
  };

  const handleBackspace = () => {
    resetAutoClose();
    if (status === "success") return;
    setPin((prev) => prev.slice(0, -1));
    setStatus("idle");
    setStatusMessage("");
  };

  // Never mount kiosk corner exit trigger inside admin panel routes
  if (pathname?.startsWith("/adm")) {
    return null;
  }

  return (
    <>
      {/* Invisible corner trigger: top-right 110x110px for easy touchscreen access past thick bezel */}
      <div
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancelOrLeave}
        onPointerLeave={handlePointerCancelOrLeave}
        title="Admin Corner"
        style={{
          position: "fixed",
          top: 0,
          right: 0,
          width: "110px",
          height: "110px",
          zIndex: 99990,
          cursor: "default",
          userSelect: "none",
          WebkitUserSelect: "none",
          touchAction: "manipulation",
          background: "transparent",
        }}
      />

      {/* Admin Exit Modal */}
      {isOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 99999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: "rgba(18, 16, 15, 0.75)",
            backdropFilter: "blur(10px)",
            WebkitBackdropFilter: "blur(10px)",
            padding: "20px",
            animation: "fadeIn 0.2s ease-out",
          }}
          onClick={(e) => {
            // Ignore synthetic click fired right after pointerup/long-press opens the modal
            if (Date.now() - openedAtRef.current < 500) return;
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "380px",
              backgroundColor: "#ffffff",
              borderRadius: "24px",
              padding: "32px 28px 24px",
              boxShadow: "0 20px 60px rgba(0,0,0,0.35)",
              border: "1px solid rgba(0,0,0,0.08)",
              textAlign: "center",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
            }}
          >
            {/* Header */}
            <div
              style={{
                width: "56px",
                height: "56px",
                borderRadius: "16px",
                backgroundColor: "#f3f6fa",
                border: "1px solid #dde6f0",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#1e293b",
                marginBottom: "14px",
              }}
            >
              <Lock size={26} strokeWidth={2.1} />
            </div>
            <h2
              style={{
                fontFamily: "var(--font-oswald), sans-serif",
                fontSize: "24px",
                fontWeight: 700,
                color: "#1e1b18",
                letterSpacing: "0.5px",
                margin: "0 0 6px 0",
              }}
            >
              Выход из киоска
            </h2>
            <p
              style={{
                fontSize: "14px",
                color: "#706761",
                margin: "0 0 24px 0",
              }}
            >
              Введите PIN-код администратора
            </p>

            {/* PIN Dots Display */}
            <div
              style={{
                display: "flex",
                gap: "14px",
                marginBottom: "20px",
                transition: "transform 0.15s ease",
                transform: status === "error" ? "translateX(-4px)" : "none",
              }}
            >
              {[0, 1, 2, 3].map((index) => {
                const isFilled = pin.length > index;
                let bg = "#e8e1d5";
                let borderColor = "transparent";

                if (isFilled) {
                  bg = status === "error" ? "#e05345" : status === "success" ? "#2ea44f" : "#2c2523";
                }
                if (status === "error") {
                  borderColor = "#e05345";
                }

                return (
                  <div
                    key={index}
                    style={{
                      width: "18px",
                      height: "18px",
                      borderRadius: "50%",
                      backgroundColor: bg,
                      border: `2px solid ${borderColor}`,
                      transition: "all 0.15s ease",
                      transform: isFilled ? "scale(1.15)" : "scale(1)",
                    }}
                  />
                );
              })}
            </div>

            {/* Status Message */}
            <div
              style={{
                minHeight: "22px",
                fontSize: "13px",
                fontWeight: 600,
                color:
                  status === "error"
                    ? "#e05345"
                    : status === "success"
                    ? "#2ea44f"
                    : "transparent",
                marginBottom: "16px",
              }}
            >
              {statusMessage || " "}
            </div>

            {/* Numeric Keypad */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, 1fr)",
                gap: "10px",
                width: "100%",
                maxWidth: "280px",
                marginBottom: "20px",
              }}
            >
              {["1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "⌫"].map((key) => {
                const isAction = key === "C" || key === "⌫";

                return (
                  <button
                    key={key}
                    type="button"
                    disabled={status === "success"}
                    onClick={() => {
                      if (key === "C") handleClear();
                      else if (key === "⌫") handleBackspace();
                      else handleKeypadPress(key);
                    }}
                    style={{
                      height: "56px",
                      borderRadius: "14px",
                      border: "1px solid rgba(0,0,0,0.06)",
                      backgroundColor: isAction ? "#f2ebe1" : "#faf5ee",
                      color: isAction ? "#706761" : "#1e1b18",
                      fontSize: isAction ? "18px" : "22px",
                      fontWeight: 600,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      userSelect: "none",
                      WebkitUserSelect: "none",
                      touchAction: "manipulation",
                      transition: "background 0.15s, transform 0.05s",
                    }}
                    onPointerDown={(e) => {
                      e.currentTarget.style.transform = "scale(0.94)";
                      e.currentTarget.style.backgroundColor = "#e5dcce";
                    }}
                    onPointerUp={(e) => {
                      e.currentTarget.style.transform = "scale(1)";
                      e.currentTarget.style.backgroundColor = isAction ? "#f2ebe1" : "#faf5ee";
                    }}
                    onPointerLeave={(e) => {
                      e.currentTarget.style.transform = "scale(1)";
                      e.currentTarget.style.backgroundColor = isAction ? "#f2ebe1" : "#faf5ee";
                    }}
                  >
                    {key === "⌫" ? <Delete size={20} strokeWidth={2.1} /> : key}
                  </button>
                );
              })}
            </div>

            {/* Cancel Button */}
            <button
              type="button"
              onClick={closeModal}
              style={{
                background: "none",
                border: "none",
                color: "#8c827a",
                fontSize: "14px",
                fontWeight: 500,
                padding: "8px 16px",
                cursor: "pointer",
              }}
            >
              Отмена
            </button>
          </div>
        </div>
      )}
    </>
  );
}
