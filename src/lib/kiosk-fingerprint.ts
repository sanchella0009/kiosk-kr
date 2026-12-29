export type KioskDeviceProfile = {
  kioskId: string;
  isTauri: boolean;
  platform: string;
  screen: string;
};

export function detectIsTauri(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.__TAURI__ || w.__TAURI_INTERNALS__);
}

function getWebGLFingerprint(): string {
  try {
    const canvas = document.createElement("canvas");
    const gl =
      canvas.getContext("webgl") ||
      (canvas.getContext("experimental-webgl") as WebGLRenderingContext | null);
    if (!gl) return "no-webgl";
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    if (dbg) {
      const vendor = String(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) || "");
      const renderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || "");
      return `${vendor}|${renderer}`;
    }
    return String(gl.getParameter(gl.RENDERER) || "webgl");
  } catch {
    return "webgl-err";
  }
}

function getCanvasFingerprint(): string {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 220;
    canvas.height = 48;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "no-canvas";
    ctx.textBaseline = "top";
    ctx.font = "14px 'Segoe UI', Arial, sans-serif";
    ctx.fillStyle = "#1d6f54";
    ctx.fillRect(4, 4, 90, 22);
    ctx.fillStyle = "#14243a";
    ctx.fillText("KioskCamp-FP-2026", 8, 8);
    ctx.strokeStyle = "#e86a33";
    ctx.beginPath();
    ctx.arc(165, 24, 14, 0, Math.PI * 2);
    ctx.stroke();
    return canvas.toDataURL().slice(-64);
  } catch {
    return "canvas-err";
  }
}

function fnv1aHex(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const p1 = (h1 >>> 0).toString(16).padStart(8, "0");
  const p2 = (h2 >>> 0).toString(16).padStart(8, "0");
  return (p1 + p2).slice(0, 8).toUpperCase();
}

async function sha256ShortHex(input: string): Promise<string> {
  try {
    if (typeof crypto !== "undefined" && crypto.subtle) {
      const encoded = new TextEncoder().encode(input);
      const digest = await crypto.subtle.digest("SHA-256", encoded);
      const bytes = Array.from(new Uint8Array(digest));
      return bytes
        .slice(0, 4)
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("")
        .toUpperCase();
    }
  } catch {
    // Fallback below
  }
  return fnv1aHex(input);
}

/**
 * Computes a deterministic device ID from stable hardware/runtime characteristics.
 * Produces the exact same Kiosk-XXXXXXXX ID after restarts or cache clears on the same device.
 */
export async function getKioskDeviceProfile(): Promise<KioskDeviceProfile> {
  const isTauri = detectIsTauri();
  const screenStr = `${window.screen.width}x${window.screen.height}`;
  const dpr = Number(window.devicePixelRatio || 1).toFixed(2);
  const nav = navigator as Navigator & { deviceMemory?: number };
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";

  const signals = [
    isTauri ? "runtime:tauri" : "runtime:browser",
    `screen:${screenStr}x${window.screen.colorDepth}@${dpr}`,
    `cores:${navigator.hardwareConcurrency || 0}`,
    `mem:${nav.deviceMemory || 0}`,
    `touch:${navigator.maxTouchPoints || 0}`,
    `plat:${navigator.platform || ""}`,
    `lang:${navigator.language || ""}`,
    `tz:${tz}`,
    `gl:${getWebGLFingerprint()}`,
    `cv:${getCanvasFingerprint()}`,
  ].join("||");

  const hash = await sha256ShortHex(signals);
  const kioskId = `Kiosk-${hash}`;

  try {
    localStorage.setItem("kiosk_id", kioskId);
  } catch {
    // ignore storage errors
  }

  const platform = isTauri
    ? `Tauri App (${navigator.platform || "Windows"})`
    : `Browser (${navigator.platform || "Web"})`;

  return {
    kioskId,
    isTauri,
    platform,
    screen: screenStr,
  };
}

export async function exitKioskApplication(): Promise<void> {
  try {
    const w = window as unknown as {
      __TAURI__?: {
        process?: { exit?: (code?: number) => Promise<void> };
        core?: { invoke?: (cmd: string) => Promise<unknown> };
      };
      __TAURI_INTERNALS__?: { invoke?: (cmd: string) => Promise<unknown> };
    };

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
    console.warn("Tauri exit error:", err);
  }

  try {
    window.close();
  } catch {
    // ignore
  }
}
