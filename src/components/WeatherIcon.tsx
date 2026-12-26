"use client";

import {
  Sun,
  CloudSun,
  Cloud,
  CloudFog,
  CloudDrizzle,
  CloudRain,
  Snowflake,
  CloudSnow,
  CloudLightning,
} from "lucide-react";

type Props = {
  code?: number | null;
  size?: number;
};

export function WeatherIcon({ code, size = 28 }: Props) {
  const strokeWidth = 2;

  if (code === 0) {
    return <Sun size={size} strokeWidth={strokeWidth} color="#e59b1a" aria-hidden />;
  }
  if (code === 1 || code === 2) {
    return <CloudSun size={size} strokeWidth={strokeWidth} color="#d98b1c" aria-hidden />;
  }
  if (code === 3) {
    return <Cloud size={size} strokeWidth={strokeWidth} color="#647c96" aria-hidden />;
  }
  if (code === 45 || code === 48) {
    return <CloudFog size={size} strokeWidth={strokeWidth} color="#788ea6" aria-hidden />;
  }
  if (code === 51 || code === 53) {
    return <CloudDrizzle size={size} strokeWidth={strokeWidth} color="#4b89c8" aria-hidden />;
  }
  if (
    code === 55 ||
    code === 56 ||
    code === 57 ||
    code === 61 ||
    code === 63 ||
    code === 65 ||
    code === 66 ||
    code === 67 ||
    code === 80 ||
    code === 81 ||
    code === 82
  ) {
    return <CloudRain size={size} strokeWidth={strokeWidth} color="#3b7dc4" aria-hidden />;
  }
  if (code === 71 || code === 73 || code === 75 || code === 77) {
    return <Snowflake size={size} strokeWidth={strokeWidth} color="#4a9ae0" aria-hidden />;
  }
  if (code === 85 || code === 86) {
    return <CloudSnow size={size} strokeWidth={strokeWidth} color="#4a9ae0" aria-hidden />;
  }
  if (code === 95 || code === 96 || code === 99) {
    return <CloudLightning size={size} strokeWidth={strokeWidth} color="#7b5cc4" aria-hidden />;
  }

  return <CloudSun size={size} strokeWidth={strokeWidth} color="#647c96" aria-hidden />;
}
