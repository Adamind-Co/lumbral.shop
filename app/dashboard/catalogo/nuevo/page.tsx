import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { getSanitizedCatalogForTenant } from "@/lib/catalog/catalog-data";
import { ProductEditorPage } from "@/components/dashboard/menu/ProductEditorPage";
import { landingRepository } from "@/lib/repositories/landing.repository";
import { resolveProductImageFrame } from "@/lib/catalog/product-image-aspect";
import type { Metadata } from "next";
import { requirePagePermission } from "@/lib/access/server";

export const metadata: Metadata = {
  title: "Nuevo Producto — Catálogo | Lumbral",
};

export default async function DashboardNewProductPage() {
  await requirePagePermission("catalog.manage");
  const session = await getSession();
  if (!session) redirect("/login");

  const catalog = await getSanitizedCatalogForTenant(session.tenantId);
  if (!catalog) redirect("/dashboard/catalogo");

  const categories = catalog.categories.map((c) => ({
    id: c.id,
    name: c.name,
    parentId: c.parentId,
  }));

  // Crop product photos to the card ratio customers see: the published template, else the draft
  const { payload, publishedPayload } = await landingRepository.getEditorLanding(session.tenantId);
  const storefront = publishedPayload ?? payload;
  const imageFrame = resolveProductImageFrame(storefront.templateId, storefront.themeConfig);

  return (
    <ProductEditorPage
      imageFrame={imageFrame}
      categories={categories}
      reusableGroups={catalog.reusableModifierGroups}
    />
  );
}
