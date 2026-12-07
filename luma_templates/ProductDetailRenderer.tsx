import React from "react";
import type { TemplateId } from "@/lib/types/landing";
import type { LumaProductDetailComponent, LumaProductDetailProps } from "./contracts";
import { TemplateErrorBoundary } from "./shared/TemplateErrorBoundary";

const PRODUCT_DETAIL_LOADERS: Record<TemplateId, () => Promise<LumaProductDetailComponent>> = {
  "editorial-clean": () =>
    import("./editorial-clean/components/EditorialCleanProductDetail").then(
      (m) => m.EditorialCleanProductDetail
    ),
  "boutique-minimal": () =>
    import("./boutique-minimal/components/BoutiqueMinimalProductDetail").then(
      (m) => m.BoutiqueMinimalProductDetail
    ),
  "local-warm": () =>
    import("./local-warm/components/LocalWarmProductDetail").then(
      (m) => m.LocalWarmProductDetail
    ),
  "catalog-express": () =>
    import("./catalog-express/components/CatalogExpressProductDetail").then(
      (m) => m.CatalogExpressProductDetail
    ),
  "urban-catalog": () =>
    import("./urban-catalog/components/UrbanCatalogProductDetail").then(
      (m) => m.UrbanCatalogProductDetail
    ),
  "floral-catalog": () =>
    import("./floral-catalog/components/FloralCatalogProductDetail").then(
      (m) => m.FloralCatalogProductDetail
    ),
};

/**
 * Orquestador central de vistas de detalle de producto (/a/[productSlug]).
 * Carga dinámicamente únicamente la vista de detalle de la plantilla activa.
 */
export async function ProductDetailRenderer(props: LumaProductDetailProps) {
  const loader =
    PRODUCT_DETAIL_LOADERS[props.landing.templateId] ??
    PRODUCT_DETAIL_LOADERS["editorial-clean"];
  const SelectedDetail = await loader();

  return (
    <TemplateErrorBoundary
      templateId={props.landing.templateId}
      storeName={props.tenant.name}
      whatsappUrl={props.tenant.whatsappUrl}
    >
      <SelectedDetail {...props} />
    </TemplateErrorBoundary>
  );
}
