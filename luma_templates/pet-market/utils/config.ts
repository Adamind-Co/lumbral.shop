import { resolveStoredTemplateParams } from "@/lib/templates/registry";
import type { TemplateParamValue, ThemeConfig } from "@/lib/types/landing";
import { parseServiceCategories } from "./pet-mapping";
import { resolvePetPalette, type PetPaletteTokens } from "./palettes";

export interface PetTemplateConfig {
  palette: PetPaletteTokens;
  desktopColumns: 3 | 4;
  showUtilityBar: boolean;
  utilityBarText: string;
  showCategoryStrip: boolean;
  careNote: string;
  /** Normalized category names whose items are services (button says serviceCtaLabel) */
  serviceCategories: string[];
  serviceCtaLabel: string;
}

export function resolvePetParams(
  _rawParams?: Record<string, TemplateParamValue> | null,
  themeConfig?: Pick<ThemeConfig, "templateParams" | "templateParamsById"> | null
): PetTemplateConfig {
  const resolved = resolveStoredTemplateParams("pet-market", themeConfig);

  return {
    palette: resolvePetPalette(resolved.palette),
    desktopColumns: resolved.desktopColumns === "3" ? 3 : 4,
    showUtilityBar: resolved.showUtilityBar !== false,
    utilityBarText:
      typeof resolved.utilityBarText === "string" ? resolved.utilityBarText.trim() : "",
    showCategoryStrip: resolved.showCategoryStrip !== false,
    careNote:
      typeof resolved.careNote === "string" ? resolved.careNote.trim() : "",
    serviceCategories: parseServiceCategories(
      typeof resolved.serviceCategories === "string" ? resolved.serviceCategories : ""
    ),
    serviceCtaLabel:
      typeof resolved.serviceCtaLabel === "string" && resolved.serviceCtaLabel.trim()
        ? resolved.serviceCtaLabel.trim()
        : "Agendar",
  };
}
