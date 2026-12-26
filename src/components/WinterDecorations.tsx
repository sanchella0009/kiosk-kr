"use client";

import React from "react";

type SnowflakeSpec = {
  left: number;
  size: number;
  duration: number;
  delay: number;
  opacity: number;
  crystal: boolean;
  swayVariant: 1 | 2 | 3;
};

// Deterministic snowflake configuration across full screen width (avoids hydration mismatch)
const SNOWFLAKES: SnowflakeSpec[] = [
  { left: 2, size: 7, duration: 15, delay: -3, opacity: 0.85, crystal: false, swayVariant: 1 },
  { left: 6, size: 13, duration: 20, delay: -11, opacity: 0.78, crystal: true, swayVariant: 2 },
  { left: 10, size: 6, duration: 13, delay: -6, opacity: 0.72, crystal: false, swayVariant: 3 },
  { left: 14, size: 9, duration: 17, delay: -14, opacity: 0.82, crystal: false, swayVariant: 1 },
  { left: 19, size: 14, duration: 22, delay: -4, opacity: 0.76, crystal: true, swayVariant: 2 },
  { left: 23, size: 6, duration: 14, delay: -9, opacity: 0.72, crystal: false, swayVariant: 3 },
  { left: 28, size: 8, duration: 16, delay: -1, opacity: 0.8, crystal: false, swayVariant: 1 },
  { left: 32, size: 12, duration: 19, delay: -16, opacity: 0.74, crystal: true, swayVariant: 2 },
  { left: 37, size: 6, duration: 12, delay: -7, opacity: 0.7, crystal: false, swayVariant: 3 },
  { left: 41, size: 9, duration: 18, delay: -12, opacity: 0.82, crystal: false, swayVariant: 1 },
  { left: 46, size: 14, duration: 23, delay: -5, opacity: 0.75, crystal: true, swayVariant: 2 },
  { left: 50, size: 7, duration: 15, delay: -10, opacity: 0.8, crystal: false, swayVariant: 3 },
  { left: 54, size: 13, duration: 19, delay: -2, opacity: 0.82, crystal: true, swayVariant: 1 },
  { left: 57, size: 8, duration: 16, delay: -13, opacity: 0.78, crystal: false, swayVariant: 2 },
  { left: 60, size: 12, duration: 21, delay: -6, opacity: 0.8, crystal: true, swayVariant: 3 },
  { left: 63, size: 7, duration: 14, delay: -15, opacity: 0.76, crystal: false, swayVariant: 1 },
  { left: 66, size: 9, duration: 17, delay: -8, opacity: 0.84, crystal: false, swayVariant: 2 },
  { left: 69, size: 14, duration: 22, delay: -1, opacity: 0.78, crystal: true, swayVariant: 3 },
  { left: 72, size: 7, duration: 15, delay: -11, opacity: 0.76, crystal: false, swayVariant: 1 },
  { left: 75, size: 13, duration: 20, delay: -4, opacity: 0.82, crystal: true, swayVariant: 2 },
  { left: 78, size: 8, duration: 14, delay: -17, opacity: 0.8, crystal: false, swayVariant: 3 },
  { left: 81, size: 10, duration: 18, delay: -3, opacity: 0.84, crystal: false, swayVariant: 1 },
  { left: 84, size: 13, duration: 21, delay: -12, opacity: 0.78, crystal: true, swayVariant: 2 },
  { left: 87, size: 7, duration: 15, delay: -6, opacity: 0.76, crystal: false, swayVariant: 3 },
  { left: 90, size: 12, duration: 19, delay: -14, opacity: 0.82, crystal: true, swayVariant: 1 },
  { left: 93, size: 8, duration: 16, delay: -2, opacity: 0.8, crystal: false, swayVariant: 2 },
  { left: 96, size: 11, duration: 18, delay: -9, opacity: 0.78, crystal: true, swayVariant: 3 },
  { left: 16, size: 7, duration: 19, delay: -18, opacity: 0.72, crystal: false, swayVariant: 2 },
  { left: 48, size: 8, duration: 21, delay: -14, opacity: 0.78, crystal: false, swayVariant: 1 },
  { left: 58, size: 6, duration: 13, delay: -7, opacity: 0.74, crystal: false, swayVariant: 3 },
  { left: 67, size: 11, duration: 20, delay: -16, opacity: 0.78, crystal: true, swayVariant: 1 },
  { left: 76, size: 7, duration: 16, delay: -5, opacity: 0.76, crystal: false, swayVariant: 2 },
  { left: 86, size: 9, duration: 17, delay: -10, opacity: 0.82, crystal: false, swayVariant: 3 },
  { left: 94, size: 6, duration: 13, delay: -12, opacity: 0.74, crystal: false, swayVariant: 1 },
];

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

      {/* Gentle Falling Snow across entire viewport */}
      <div className="winter-snowfall" aria-hidden="true">
        {SNOWFLAKES.map((flake, i) => (
          <span
            key={i}
            className={`winter-flake winter-flake-sway-${flake.swayVariant}${
              flake.crystal ? " winter-flake-crystal" : ""
            }`}
            style={{
              left: `${flake.left}%`,
              width: `${flake.size}px`,
              height: `${flake.size}px`,
              opacity: flake.opacity,
              animationDuration: `${flake.duration}s`,
              animationDelay: `${flake.delay}s`,
            }}
          >
            {flake.crystal ? (
              <svg
                viewBox="0 0 24 24"
                width={flake.size}
                height={flake.size}
                fill="none"
              >
                <path
                  d="M12 2v20M2 12h20M4.93 4.93l14.14 14.14M19.07 4.93L4.93 19.07"
                  stroke="#6cb5f5"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
                <path
                  d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4"
                  stroke="#ffffff"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                />
                <circle cx="12" cy="12" r="2.2" fill="#8bc7fa" />
              </svg>
            ) : null}
          </span>
        ))}
      </div>

      {/* Organic growing & gently melting snowdrifts along the bottom edge */}
      <div className="winter-drifts" aria-hidden="true">
        {/* Back icy-blue drift layer */}
        <svg
          className="winter-drift winter-drift-back"
          viewBox="0 0 1920 72"
          width="1920"
          height="72"
          preserveAspectRatio="none"
        >
          <path
            d="M0 72 V34 C160 12 310 42 490 26 C670 10 830 44 1010 30 C1190 16 1350 40 1540 22 C1700 8 1820 26 1920 18 V72 Z"
            fill="#c6e2fb"
          />
        </svg>

        {/* Middle frosted snow layer */}
        <svg
          className="winter-drift winter-drift-mid"
          viewBox="0 0 1920 64"
          width="1920"
          height="64"
          preserveAspectRatio="none"
        >
          <path
            d="M0 64 V24 C190 38 360 10 560 28 C760 44 920 14 1140 30 C1340 44 1520 14 1720 28 C1810 34 1870 22 1920 16 V64 Z"
            fill="#e5f2ff"
          />
        </svg>

        {/* Front bright snowbank layer */}
        <svg
          className="winter-drift winter-drift-front"
          viewBox="0 0 1920 52"
          width="1920"
          height="52"
          preserveAspectRatio="none"
        >
          <path
            d="M0 52 V18 C140 6 280 30 450 22 C630 12 790 36 980 26 C1160 16 1330 34 1520 18 C1680 6 1810 24 1920 12 V52 Z"
            fill="#ffffff"
          />
          <path
            d="M0 18 C140 6 280 30 450 22 C630 12 790 36 980 26 C1160 16 1330 34 1520 18 C1680 6 1810 24 1920 12"
            fill="none"
            stroke="#cbe4fa"
            strokeWidth="2"
            opacity="0.85"
          />
        </svg>
      </div>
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
        <span className="winter-countdown-icon" aria-hidden="true">🎄</span>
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
          🎄 До Нового {nextYear} года:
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
      <span className="winter-countdown-icon" aria-hidden="true">❄️</span>
      <span>Зимняя сказка в Красной Горке</span>
    </div>
  );
}
