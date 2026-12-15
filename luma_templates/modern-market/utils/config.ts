import { resolveStoredTemplateParams } from "@/lib/templates/registry";
import type { TemplateParamValue, ThemeConfig } from "@/lib/types/landing";

export interface ModernMarketConfig {
  accentColor: string;
  accentForeground: string;
  showAnnouncementBar: boolean;
  announcementText: string;
  desktopColumns: 3 | 4;
  imageRatio: "1:1" | "4:5";
  showBenefitsStrip: boolean;
  showCategoryStrip: boolean;
  shippingNote: string;
}

function getContrastForeground(hexColor: string): string {
  const clean = hexColor.trim().replace(/^#/, "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  if (full.length !== 6) return "#FFFFFF";
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return "#FFFFFF";
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? "#111315" : "#FFFFFF";
}

export function resolveModernMarketParams(
  _rawParams?: Record<string, TemplateParamValue> | null,
  themeConfig?: Pick<ThemeConfig, "primaryColor" | "templateParams" | "templateParamsById"> | null,
  fallbackBrandColor = "#18181B"
): ModernMarketConfig {
  const resolved = resolveStoredTemplateParams("modern-market", themeConfig);
  const accentColor =
    themeConfig?.primaryColor?.trim() || fallbackBrandColor || "#18181B";

  return {
    accentColor,
    accentForeground: getContrastForeground(accentColor),
    showAnnouncementBar: resolved.showAnnouncementBar !== false,
    announcementText:
      typeof resolved.announcementText === "string" && resolved.announcementText.trim()
        ? resolved.announcementText.trim()
        : "Compra fácil y confirma tu pedido al instante por WhatsApp",
    desktopColumns: resolved.desktopColumns === "3" ? 3 : 4,
    imageRatio: resolved.imageRatio === "4:5" ? "4:5" : "1:1",
    showBenefitsStrip: resolved.showBenefitsStrip !== false,
    showCategoryStrip: resolved.showCategoryStrip !== false,
    shippingNote:
      typeof resolved.shippingNote === "string" ? resolved.shippingNote.trim() : "",
  };
}

export function modernMarketCssVars(
  accentColor: string,
  accentForeground: string
): Record<string, string> {
  return {
    "--mm-canvas": "#F8F9FA",
    "--mm-surface": "#FFFFFF",
    "--mm-surface-muted": "#F1F3F5",
    "--mm-border": "#E5E7EB",
    "--mm-ink": "#111315",
    "--mm-ink-2": "#5A6069",
    "--mm-accent": accentColor,
    "--mm-accent-fg": accentForeground,
  };
}
