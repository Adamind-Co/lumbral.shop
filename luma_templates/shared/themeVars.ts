import type React from "react";
import type { ThemeConfig } from "@/lib/types/landing";

const RADIUS_MAP: Record<ThemeConfig["borderRadius"], string> = {
  sharp: "6px",
  rounded: "14px",
  pill: "22px",
};

const SURFACE_MAP: Record<ThemeConfig["surfaceTone"], string> = {
  light: "#FFFFFF",
  soft: "#F8FAFC",
  warm: "#FFFBF5",
  dark: "#0F172A",
};

/**
 * Genera las variables CSS estándar que cualquier plantilla de Luma puede consumir.
 */
export function buildLumaThemeVars(theme: ThemeConfig): React.CSSProperties {
  const isDark = theme.surfaceTone === "dark";
  return {
    "--luma-primary": theme.primaryColor || "#4F46E5",
    "--luma-accent": theme.accentColor || "#0D9488",
    "--luma-radius": RADIUS_MAP[theme.borderRadius] || "14px",
    "--luma-surface": SURFACE_MAP[theme.surfaceTone] || "#FFFFFF",
    "--luma-text": isDark ? "#F8FAFC" : "#0F172A",
    "--luma-muted": isDark ? "#CBD5E1" : "#475569",
  } as React.CSSProperties;
}

export function isSectionVisible(
  sections: { key: string; isVisible: boolean }[],
  key: string
): boolean {
  return sections.find((s) => s.key === key)?.isVisible ?? true;
}
