import { resolveTemplateParams } from "@/lib/templates/registry";
import type { TemplateParamValue, ThemeConfig } from "@/lib/types/landing";
import { resolvePalette, type FloralPaletteId, type FloralPaletteTokens } from "./palettes";

export interface FloralTemplateConfig {
  paletteId: FloralPaletteId;
  palette: FloralPaletteTokens;
  desktopColumns: "3" | "4";
  imageRatio: "4:5" | "1:1";
  showServiceLine: boolean;
  groupByOccasion: boolean;
  showPromoBand: boolean;
  promoBandText: string;
  trustCardChip: string;
  showWhatsappFab: boolean;
  seasonalNote: string;
}

const DEFAULT_PROMO_BAND_TEXT =
  "¿No encuentras lo que buscas? Cuéntanos por WhatsApp y lo armamos a tu medida.";
const DEFAULT_TRUST_CARD_CHIP = "Tarjeta dedicatoria incluida";
const DEFAULT_SEASONAL_NOTE =
  "Las flores pueden variar según temporada, manteniendo estilo y colores.";

export function resolveFloralParams(
  rawParams?: Record<string, TemplateParamValue> | null,
  themeConfig?: Pick<ThemeConfig, "templateParams" | "templateParamsById"> | null
): FloralTemplateConfig {
  const source = themeConfig?.templateParamsById?.["floral-catalog"] ?? rawParams;
  const resolved = resolveTemplateParams("floral-catalog", source);
  const palette = resolvePalette(resolved.palette);
  const desktopColumns = resolved.desktopColumns === "3" ? "3" : "4";
  const imageRatio = resolved.imageRatio === "1:1" ? "1:1" : "4:5";
  const showServiceLine =
    typeof resolved.showServiceLine === "boolean" ? resolved.showServiceLine : true;
  const groupByOccasion =
    typeof resolved.groupByOccasion === "boolean" ? resolved.groupByOccasion : true;
  const showPromoBand =
    typeof resolved.showPromoBand === "boolean" ? resolved.showPromoBand : true;
  const showWhatsappFab =
    typeof resolved.showWhatsappFab === "boolean" ? resolved.showWhatsappFab : true;

  const promoBandText =
    typeof resolved.promoBandText === "string"
      ? resolved.promoBandText.trim().slice(0, 120)
      : DEFAULT_PROMO_BAND_TEXT;

  const trustCardChip =
    typeof resolved.trustCardChip === "string"
      ? resolved.trustCardChip.trim().slice(0, 60)
      : DEFAULT_TRUST_CARD_CHIP;

  const rawNote =
    typeof resolved.seasonalNote === "string"
      ? resolved.seasonalNote.trim().slice(0, 140)
      : DEFAULT_SEASONAL_NOTE;

  return {
    paletteId: palette.id,
    palette,
    desktopColumns,
    imageRatio,
    showServiceLine,
    groupByOccasion,
    showPromoBand,
    promoBandText,
    trustCardChip,
    showWhatsappFab,
    seasonalNote: rawNote,
  };
}
