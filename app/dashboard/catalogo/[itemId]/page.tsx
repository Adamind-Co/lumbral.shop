import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { getSanitizedCatalogForTenant } from "@/lib/catalog/catalog-data";
import { ProductEditorPage } from "@/components/dashboard/menu/ProductEditorPage";
import { landingRepository } from "@/lib/repositories/landing.repository";
import { resolveProductImageFrame } from "@/lib/catalog/product-image-aspect";
import type { Metadata } from "next";
import { requirePagePermission } from "@/lib/access/server";

export const metadata: Metadata = {
  title: "Editar Producto — Catálogo | Lumbral",
};

export default async function DashboardEditProductPage({
  params,
}: {
  params: Promise<{ itemId: string }>;
}) {
  await requirePagePermission("catalog.manage");
  const session = await getSession();
  if (!session) redirect("/login");

  const { itemId } = await params;
  const catalog = await getSanitizedCatalogForTenant(session.tenantId);
  if (!catalog) redirect("/dashboard/catalogo");

  let foundCategoryId = "";
  let foundItem: (typeof catalog.categories)[number]["items"][number] | null = null;

  for (const cat of catalog.categories) {
    const match = cat.items.find((i) => i.id === itemId);
    if (match) {
      foundCategoryId = cat.id;
      foundItem = match;
      break;
    }
  }

  if (!foundItem) notFound();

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
      initialItem={{
        id: foundItem.id,
        categoryId: foundCategoryId,
        slug: foundItem.slug,
        name: foundItem.name,
        description: foundItem.description ?? "",
        price: foundItem.price,
        compareAtPrice: foundItem.compareAtPrice,
        imageUrl: foundItem.imageUrl ?? "",
        images: foundItem.images,
        discount: foundItem.discount,
        details: foundItem.details,
        isAvailable: foundItem.isAvailable,
        modifierGroups: foundItem.modifierGroups,
      }}
    />
  );
}
