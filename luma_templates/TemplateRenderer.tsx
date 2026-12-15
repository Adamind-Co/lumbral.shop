import React from "react";
import type { TemplateId } from "@/lib/types/landing";
import type { LumaTemplateComponent, LumaTemplateProps } from "./contracts";
import { LazyWelcomePopup } from "./shared/islands/LazyWelcomePopup";
import { TemplateErrorBoundary } from "./shared/TemplateErrorBoundary";

const TEMPLATE_LOADERS: Record<TemplateId, () => Promise<LumaTemplateComponent>> = {
  "editorial-clean": () =>
    import("./editorial-clean/components/EditorialCleanTemplate").then(
      (m) => m.EditorialCleanTemplate
    ),
  "boutique-minimal": () =>
    import("./boutique-minimal/components/BoutiqueMinimalTemplate").then(
      (m) => m.BoutiqueMinimalTemplate
    ),
  "local-warm": () =>
    import("./local-warm/components/LocalWarmTemplate").then(
      (m) => m.LocalWarmTemplate
    ),
  "catalog-express": () =>
    import("./catalog-express/components/CatalogExpressTemplate").then(
      (m) => m.CatalogExpressTemplate
    ),
  "urban-catalog": () =>
    import("./urban-catalog/components/UrbanCatalogTemplate").then(
      (m) => m.UrbanCatalogTemplate
    ),
  "floral-catalog": () =>
    import("./floral-catalog/components/FloralCatalogTemplate").then(
      (m) => m.FloralCatalogTemplate
    ),
  "bakery-cakes": () =>
    import("./bakery-cakes/components/BakeryCatalogTemplate").then(
      (m) => m.BakeryCatalogTemplate
    ),
  "pet-market": () =>
    import("./pet-market/components/PetMarketTemplate").then(
      (m) => m.PetMarketTemplate
    ),
  "modern-market": () =>
    import("./modern-market/components/ModernMarketTemplate").then(
      (m) => m.ModernMarketTemplate
    ),
};

/**
 * Orquestador central de plantillas de Luma (Server Component).
 * Carga dinámicamente únicamente la plantilla activa vía import() para evitar enviar las 4 al cliente.
 */
export async function TemplateRenderer(props: LumaTemplateProps) {
  const loader =
    TEMPLATE_LOADERS[props.landing.templateId] ?? TEMPLATE_LOADERS["editorial-clean"];
  const SelectedTemplate = await loader();

  return (
    <TemplateErrorBoundary
      templateId={props.landing.templateId}
      storeName={props.tenant.name}
      whatsappUrl={props.tenant.whatsappUrl}
    >
      <SelectedTemplate {...props} />
      <LazyWelcomePopup
        tenantId={props.tenant.id}
        tenantSlug={props.tenant.slug}
        popup={props.landing.popupConfig}
        primaryColor={props.landing.themeConfig.primaryColor || props.tenant.brandColor}
        isPreview={props.isPreview}
      />
    </TemplateErrorBoundary>
  );
}
