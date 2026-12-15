import React from "react";
import type { LumaTemplateProps } from "../../contracts";
import { AmbientEffectsOverlay } from "../../shared/AmbientEffectsOverlay";
import { resolvePetParams } from "../utils/config";
import { flattenPetItems, getPetStoreStatusSummary } from "../utils/pet-mapping";
import { petPaletteToCssVars } from "../utils/palettes";
import { PetMarketShell } from "./PetMarketShell";
import { PetStoreFooter } from "./PetStoreFooter";
import styles from "./PetMarketTemplate.module.css";

const CATALOG_SECTION_ID = "pt-catalog-main";

export function PetMarketTemplate({
  tenant,
  landing,
  categories,
  isPreview = false,
}: LumaTemplateProps) {
  const config = resolvePetParams(
    landing.themeConfig.templateParams,
    landing.themeConfig
  );
  const motionLevel = landing.themeConfig.motionLevel ?? "subtle";
  const paletteVars = petPaletteToCssVars(config.palette);

  const orderedItems = flattenPetItems(categories);
  const statusSummary = getPetStoreStatusSummary(
    tenant.businessHours,
    tenant.isStoreOpen,
    tenant.timezone
  );
  const headline = landing.heroConfig.headline?.trim() || tenant.name;
  const subheadline =
    landing.heroConfig.subheadline?.trim() || tenant.description || "";
  const heroImage = landing.heroConfig.imageUrl?.trim() || tenant.coverUrl?.trim() || null;

  const ctaLabel = landing.heroConfig.ctaLabel?.trim();
  const ctaType = landing.heroConfig.ctaType;
  const ctaHref =
    ctaType === "whatsapp"
      ? tenant.whatsappUrl || `#${CATALOG_SECTION_ID}`
      : ctaType === "external" && landing.heroConfig.ctaUrl
        ? landing.heroConfig.ctaUrl
        : `#${CATALOG_SECTION_ID}`;

  return (
    <div
      className={`${styles.root} ${isPreview ? styles.rootPreview : ""}`}
      data-template="pet-market"
      data-luma-motion={motionLevel}
      style={paletteVars as React.CSSProperties}
    >
      <AmbientEffectsOverlay
        effect={landing.themeConfig.ambientEffect}
        contained={isPreview}
      />

      <PetMarketShell
        tenant={tenant}
        categories={categories}
        orderedItems={orderedItems}
        config={config}
        motionLevel={motionLevel}
        statusSummary={statusSummary}
        headline={headline}
        subheadline={subheadline}
        heroImage={heroImage}
        ctaLabel={ctaLabel}
        ctaType={ctaType}
        ctaHref={ctaHref}
        catalogSectionId={CATALOG_SECTION_ID}
        isPreview={isPreview}
      />

      {!isPreview && (
        <PetStoreFooter
          tenant={tenant}
          footerConfig={landing.footerConfig}
          motionLevel={motionLevel}
        />
      )}
    </div>
  );
}
