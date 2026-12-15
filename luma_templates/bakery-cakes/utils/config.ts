import { resolveStoredTemplateParams } from "@/lib/templates/registry";
import type { TemplateParamValue, ThemeConfig } from "@/lib/types/landing";
import { resolveBakeryPalette, type BakeryPaletteTokens } from "./palettes";

export interface BakeryTemplateConfig {
  palette: BakeryPaletteTokens;
  desktopColumns: 3 | 4;
  imageRatio: "4:5" | "1:1";
  showServiceLine: boolean;
  minLeadHours: number;
  prepTimeChip: string;
  searchPlaceholder: string;
  showCustomOrderBand: boolean;
  customOrderText: string;
  freshnessNote: string;
  deliveryZonesInfo: string;
  showWhatsappFab: boolean;
}

export function resolveBakeryParams(
  _rawParams?: Record<string, TemplateParamValue> | null,
  themeConfig?: Pick<ThemeConfig, "templateParams" | "templateParamsById"> | null
): BakeryTemplateConfig {
  const resolved = resolveStoredTemplateParams("bakery-cakes", themeConfig);
  const parsedLead = Number.parseInt(String(resolved.minLeadHours ?? "0"), 10);

  return {
    palette: resolveBakeryPalette(resolved.palette),
    desktopColumns: resolved.desktopColumns === "3" ? 3 : 4,
    imageRatio: resolved.imageRatio === "1:1" ? "1:1" : "4:5",
    showServiceLine: resolved.showServiceLine !== false,
    minLeadHours: Number.isFinite(parsedLead) && parsedLead >= 0 ? parsedLead : 0,
    prepTimeChip:
      typeof resolved.prepTimeChip === "string" ? resolved.prepTimeChip.trim() : "",
    searchPlaceholder:
      typeof resolved.searchPlaceholder === "string" ? resolved.searchPlaceholder.trim() : "",
    showCustomOrderBand: resolved.showCustomOrderBand !== false,
    customOrderText:
      typeof resolved.customOrderText === "string" && resolved.customOrderText.trim()
        ? resolved.customOrderText.trim()
        : "¿Buscas algo personalizado o para una ocasión especial? Cotízalo por WhatsApp.",
    freshnessNote:
      typeof resolved.freshnessNote === "string" ? resolved.freshnessNote.trim() : "",
    deliveryZonesInfo:
      typeof resolved.deliveryZonesInfo === "string" ? resolved.deliveryZonesInfo.trim() : "",
    showWhatsappFab: resolved.showWhatsappFab !== false,
  };
}
