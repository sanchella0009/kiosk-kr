"use client";

import React, { useEffect, useRef } from "react";
import { Snowflake, TreePine } from "lucide-react";

type BulbSpec = {
  x: number;
  y: number;
  color: string;
  glow: string;
  group: 1 | 2 | 3 | 4;
};

const BULB_PALETTE = [
  { color: "#f6c142", glow: "rgba(255, 206, 68, 0.8)" },
  { color: "#e54b58", glow: "rgba(240, 74, 88, 0.75)" },
  { color: "#4da8e8", glow: "rgba(77, 178, 255, 0.78)" },
  { color: "#27a57c", glow: "rgba(42, 198, 146, 0.75)" },
];

// 24 bulbs positioned along 4 gentle catenary swags across 1920px width
const GARLAND_BULBS: BulbSpec[] = Array.from({ length: 24 }, (_, idx) => {
  const swagIdx = Math.floor(idx / 6);
  const localIdx = idx % 6;
  const swagWidth = 480;
  const t = (localIdx + 0.5) / 6;
  const x = Math.round(swagIdx * swagWidth + t * swagWidth);
  // Subtle parabola sag: y = 4 at edges, 16 at center
  const sag = 4 * t * (1 - t);
  const y = Math.round(4 + sag * 12);
  const palette = BULB_PALETTE[idx % BULB_PALETTE.length];
  const group = ((idx % 4) + 1) as 1 | 2 | 3 | 4;
  return { x, y, color: palette.color, glow: palette.glow, group };
});

type Flake = {
  x: number;
  y: number;
  r: number;
  vy: number;
  swayAmp: number;
  swaySpeed: number;
  phase: number;
  angle: number;
  spin: number;
  crystal: boolean;
  alpha: number;
};

type Puff = {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  r: number;
};

function WinterSnowCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const COLS = 72;
    const MIN_HEIGHT = 5;
    const MAX_HEIGHT = 44;

    // Front snowdrift height per column (grows where flakes actually land)
    const front = new Float32Array(COLS);
    // Back snowdrift height (soft delayed depth layer)
    const back = new Float32Array(COLS);

    const initDrifts = () => {
      for (let i = 0; i < COLS; i++) {
        const u = i / (COLS - 1);
        const gentleWave =
          Math.sin(u * Math.PI * 3.2) * 2.2 +
          Math.cos(u * Math.PI * 6.5) * 1.1;
        front[i] = Math.max(MIN_HEIGHT, 8 + gentleWave);
        back[i] = Math.max(MIN_HEIGHT + 2, 12 + Math.sin((u + 0.18) * Math.PI * 4) * 2.8);
      }
    };
    initDrifts();

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const FLAKE_COUNT = 38;
    const flakes: Flake[] = [];
    const puffs: Puff[] = [];

    const spawnFlake = (randomY: boolean): Flake => {
      const crystal = Math.random() < 0.36;
      const r = crystal ? 4.8 + Math.random() * 3.4 : 2.3 + Math.random() * 2.6;
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * (height - 40) : -12 - Math.random() * 60,
        r,
        vy: crystal ? 26 + Math.random() * 20 : 34 + Math.random() * 28,
        swayAmp: 12 + Math.random() * 18,
        swaySpeed: 0.6 + Math.random() * 0.8,
        phase: Math.random() * Math.PI * 2,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.9,
        crystal,
        alpha: 0.68 + Math.random() * 0.25,
      };
    };

    for (let i = 0; i < FLAKE_COUNT; i++) {
      flakes.push(spawnFlake(true));
    }

    // Natural thaw cycle: when average snow gets high, a brief gentle thaw melts it slightly
    let thawing = false;
    let thawTimer = 0;

    const depositSnow = (x: number, radius: number) => {
      const colFloat = (x / Math.max(1, width)) * (COLS - 1);
      const center = Math.round(colFloat);
      // Visible local mound right where the snowflake landed
      const amount = radius * 0.42;
      const spread = 3;

      for (let d = -spread; d <= spread; d++) {
        const idx = center + d;
        if (idx < 0 || idx >= COLS) continue;
        const weight = Math.exp(-(d * d) / 3.2);
        const next = front[idx] + amount * weight;
        front[idx] = next > MAX_HEIGHT ? MAX_HEIGHT : next;
      }

      // Tiny landing sparkle puff
      if (puffs.length < 24) {
        const clamped = Math.max(0, Math.min(COLS - 1, center));
        puffs.push({
          x,
          y: height - front[clamped] + 1,
          life: 0,
          maxLife: 0.35,
          r: radius * 0.9,
        });
      }
    };

    const relaxAndMelt = (dt: number) => {
      // 1. Soft snow settling / avalanching between neighboring columns so mounds look organic
      const maxSlope = 1.65;
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < COLS - 1; i++) {
          const diff = front[i] - front[i + 1];
          if (Math.abs(diff) > maxSlope) {
            const shift = (diff - Math.sign(diff) * maxSlope) * 0.28;
            front[i] -= shift;
            front[i + 1] += shift;
          }
        }
      }

      // 2. Compute average height to trigger natural occasional thawing
      let sum = 0;
      for (let i = 0; i < COLS; i++) sum += front[i];
      const avg = sum / COLS;

      if (!thawing && avg > 29) {
        thawing = true;
        thawTimer = 14 + Math.random() * 8; // gentle 14-22s partial thaw
      } else if (thawing) {
        thawTimer -= dt;
        if (thawTimer <= 0 || avg < 11) {
          thawing = false;
        }
      }

      // 3. Apply very gentle compaction normally, or soft thaw during thaw phase
      const meltRate = thawing ? 1.15 : 0.055;
      for (let i = 0; i < COLS; i++) {
        // Taller peaks compact slightly faster than valleys
        const excess = Math.max(0, front[i] - MIN_HEIGHT);
        const delta = meltRate * (0.45 + excess / MAX_HEIGHT) * dt;
        front[i] = Math.max(MIN_HEIGHT, front[i] - delta);

        // Back layer smoothly follows front layer with slight offset + height for 3D depth
        const shiftedIdx = (i + 5) % COLS;
        const targetBack = Math.min(MAX_HEIGHT + 6, front[shiftedIdx] * 1.12 + 4);
        back[i] += (targetBack - back[i]) * Math.min(1, dt * 0.65);
      }
    };

    const drawDriftLayer = (
      arr: Float32Array,
      fillStyle: string | CanvasGradient,
      strokeStyle?: string
    ) => {
      const step = width / (COLS - 1);
      ctx.beginPath();
      ctx.moveTo(0, height);
      ctx.lineTo(0, height - arr[0]);

      for (let i = 0; i < COLS - 1; i++) {
        const x0 = i * step;
        const y0 = height - arr[i];
        const x1 = (i + 1) * step;
        const y1 = height - arr[i + 1];
        const mx = (x0 + x1) * 0.5;
        const my = (y0 + y1) * 0.5;
        ctx.quadraticCurveTo(x0, y0, mx, my);
      }

      ctx.lineTo(width, height - arr[COLS - 1]);
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fillStyle = fillStyle;
      ctx.fill();

      if (strokeStyle) {
        ctx.beginPath();
        ctx.moveTo(0, height - arr[0]);
        for (let i = 0; i < COLS - 1; i++) {
          const x0 = i * step;
          const y0 = height - arr[i];
          const x1 = (i + 1) * step;
          const y1 = height - arr[i + 1];
          ctx.quadraticCurveTo(x0, y0, (x0 + x1) * 0.5, (y0 + y1) * 0.5);
        }
        ctx.lineTo(width, height - arr[COLS - 1]);
        ctx.strokeStyle = strokeStyle;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    };

    const drawCrystal = (x: number, y: number, r: number, angle: number, alpha: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.globalAlpha = alpha;
      ctx.lineCap = "round";

      // Icy-blue outer stroke so crystal is visible over white cards too
      ctx.strokeStyle = "#6bb5f5";
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      for (let k = 0; k < 3; k++) {
        const a = (k * Math.PI) / 3;
        const dx = Math.cos(a) * r;
        const dy = Math.sin(a) * r;
        ctx.moveTo(-dx, -dy);
        ctx.lineTo(dx, dy);
      }
      ctx.stroke();

      // Bright white inner sparkle
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.restore();
    };

    const drawDot = (x: number, y: number, r: number, alpha: number) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = "#b5dcff";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x - r * 0.22, y - r * 0.22, r * 0.62, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.restore();
    };

    const renderFrame = (dt: number, elapsed: number) => {
      ctx.clearRect(0, 0, width, height);

      // Update & draw flakes
      if (!prefersReduced) {
        for (let i = 0; i < flakes.length; i++) {
          const f = flakes[i];
          f.y += f.vy * dt;
          f.angle += f.spin * dt;
          const swayX = Math.sin(elapsed * f.swaySpeed + f.phase) * f.swayAmp;
          const drawX = ((f.x + swayX) % width + width) % width;

          const colIdx = Math.max(
            0,
            Math.min(COLS - 1, Math.round((drawX / Math.max(1, width)) * (COLS - 1)))
          );
          const surfaceY = height - front[colIdx];

          if (f.y >= surfaceY) {
            depositSnow(drawX, f.r);
            flakes[i] = spawnFlake(false);
            continue;
          }

          if (f.crystal) {
            drawCrystal(drawX, f.y, f.r, f.angle, f.alpha);
          } else {
            drawDot(drawX, f.y, f.r, f.alpha);
          }
        }

        relaxAndMelt(dt);
      }

      // Draw back icy drift layer
      const backGrad = ctx.createLinearGradient(0, height - MAX_HEIGHT - 10, 0, height);
      backGrad.addColorStop(0, "rgba(196, 224, 250, 0.78)");
      backGrad.addColorStop(1, "rgba(218, 237, 254, 0.88)");
      drawDriftLayer(back, backGrad);

      // Draw front snowbank layer (grows directly where snowflakes hit)
      const frontGrad = ctx.createLinearGradient(0, height - MAX_HEIGHT, 0, height);
      frontGrad.addColorStop(0, "rgba(255, 255, 255, 0.97)");
      frontGrad.addColorStop(1, "rgba(241, 248, 255, 0.99)");
      drawDriftLayer(front, frontGrad, "rgba(176, 213, 246, 0.85)");

      // Draw tiny landing glints where flakes just touched down
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          puffs.splice(i, 1);
          continue;
        }
        const progress = p.life / p.maxLife;
        ctx.save();
        ctx.globalAlpha = (1 - progress) * 0.75;
        ctx.beginPath();
        ctx.arc(p.x, p.y - progress * 3, p.r * (0.7 + progress * 0.7), 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
        ctx.restore();
      }
    };

    if (prefersReduced) {
      renderFrame(0, 0);
      window.addEventListener("resize", resize);
      return () => window.removeEventListener("resize", resize);
    }

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let paused = false;

    const tick = (now: number) => {
      if (paused) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;
      renderFrame(dt, elapsed);
      rafId = window.requestAnimationFrame(tick);
    };

    const onVisibility = () => {
      paused = document.hidden;
      if (!paused) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      } else if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
    };

    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", onVisibility);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return <canvas ref={canvasRef} className="winter-snow-canvas" aria-hidden="true" />;
}

export function WinterOverlay() {
  return (
    <>
      {/* Top Festive Garland */}
      <div className="winter-garland" aria-hidden="true">
        <svg
          viewBox="0 0 1920 44"
          width="1920"
          height="44"
          preserveAspectRatio="xMidYMin slice"
          className="winter-garland-svg"
        >
          {/* Dark evergreen cord with 4 soft swags */}
          <path
            d="M 0 4 Q 240 28 480 4 Q 720 28 960 4 Q 1200 28 1440 4 Q 1680 28 1920 4"
            fill="none"
            stroke="#24473b"
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.78"
          />
          {GARLAND_BULBS.map((bulb, i) => (
            <g
              key={i}
              transform={`translate(${bulb.x}, ${bulb.y})`}
              className={`winter-bulb winter-bulb-g${bulb.group}`}
            >
              {/* Socket cap stays solid */}
              <rect x="-2.2" y="0" width="4.4" height="4" rx="1" fill="#233d34" />
              {/* Unlit glass base so dimmed bulb still looks like tinted glass */}
              <ellipse cx="0" cy="9.5" rx="4.2" ry="6" fill={bulb.color} opacity="0.28" />
              {/* Animated lit glow + bright glass + filament core */}
              <g className="winter-bulb-lit">
                <circle cx="0" cy="11" r="14" fill={bulb.glow} />
                <ellipse cx="0" cy="9.5" rx="4.4" ry="6.2" fill={bulb.color} />
                <ellipse cx="0" cy="9.5" rx="2.1" ry="3.2" fill="#fffef5" opacity="0.82" />
              </g>
            </g>
          ))}
        </svg>
      </div>

      {/* Interactive-physics falling snow + landing-driven bottom snowdrifts */}
      <WinterSnowCanvas />
    </>
  );
}

export function WinterHeroDecor() {
  return (
    <>
      {/* Delicate snow cap along top edge of the hero card */}
      <svg
        className="winter-hero-snowcap"
        viewBox="0 0 600 22"
        width="600"
        height="22"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0 0 H600 V10 C560 18 520 7 475 13 C425 20 385 8 330 14 C275 19 235 6 180 13 C125 20 70 8 30 14 C15 16 5 13 0 11 Z"
          fill="#ffffff"
          opacity="0.92"
        />
      </svg>

      {/* Pine branch + cranberry berries tucked in top-right corner */}
      <svg
        className="winter-hero-sprig"
        viewBox="0 0 120 72"
        width="106"
        height="64"
        fill="none"
        aria-hidden="true"
      >
        {/* Evergreen needles */}
        <path
          d="M118 4 C96 14 78 24 56 36 M112 10 L96 6 M104 16 L88 10 M96 22 L78 16 M86 28 L68 22 M108 14 L106 28 M96 20 L94 36 M84 26 L82 42 M72 32 L72 48"
          stroke="#1f6f54"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <path
          d="M118 14 C100 26 86 38 72 52 M106 24 L112 36 M94 34 L102 46 M84 42 L92 54"
          stroke="#2c8767"
          strokeWidth="2.6"
          strokeLinecap="round"
          opacity="0.85"
        />
        {/* Winter cranberry berries */}
        <circle cx="94" cy="24" r="4.5" fill="#d1383f" />
        <circle cx="102" cy="28" r="4" fill="#e04f56" />
        <circle cx="98" cy="18" r="3.6" fill="#c12e35" />
        <circle cx="93" cy="22.5" r="1.2" fill="rgba(255,255,255,0.7)" />
        <circle cx="101" cy="26.5" r="1.1" fill="rgba(255,255,255,0.7)" />
        {/* Tiny golden star sparkle */}
        <path
          d="M52 14 L54 19 L59 21 L54 23 L52 28 L50 23 L45 21 L50 19 Z"
          fill="#e2aa32"
          opacity="0.9"
        />
      </svg>
    </>
  );
}

type CountdownProps = {
  now: Date;
};

function pluralDays(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return "день";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "дня";
  return "дней";
}

export function WinterCountdown({ now }: CountdownProps) {
  const month = now.getMonth(); // 0 = Jan, 11 = Dec
  const day = now.getDate();
  const year = now.getFullYear();

  // During Jan 1 - Jan 10: celebrate the New Year!
  if (month === 0 && day <= 10) {
    return (
      <div className="winter-countdown winter-countdown-celebrate" suppressHydrationWarning>
        <TreePine size={16} strokeWidth={2.2} className="winter-countdown-icon" aria-hidden="true" />
        <span>С Новым {year} годом! Волшебной смены!</span>
      </div>
    );
  }

  // From Nov 15 through Dec 31: live countdown to next Jan 1
  if (month === 11 || (month === 10 && day >= 15)) {
    const nextYear = year + 1;
    const target = new Date(nextYear, 0, 1, 0, 0, 0, 0);
    const diffMs = Math.max(0, target.getTime() - now.getTime());
    const totalSec = Math.floor(diffMs / 1000);
    const days = Math.floor(totalSec / 86400);
    const hours = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const pad = (v: number) => String(v).padStart(2, "0");

    return (
      <div className="winter-countdown" suppressHydrationWarning>
        <span className="winter-countdown-label">
          <TreePine size={15} strokeWidth={2.2} aria-hidden="true" />
          До Нового {nextYear} года:
        </span>
        <span className="winter-countdown-timer">
          {days > 0 ? `${days} ${pluralDays(days)} ` : ""}
          {pad(hours)}:{pad(mins)}:{pad(secs)}
        </span>
      </div>
    );
  }

  // Any other winter day (e.g. Jan 11 - Feb 28)
  return (
    <div className="winter-countdown" suppressHydrationWarning>
      <Snowflake size={15} strokeWidth={2.2} className="winter-countdown-icon" aria-hidden="true" />
      <span>Зимняя сказка в Красной Горке</span>
    </div>
  );
}
