import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { getSanitizedCatalogForTenant } from "@/lib/catalog/catalog-data";
import { ProductEditorPage } from "@/components/dashboard/menu/ProductEditorPage";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Editar Producto — Catálogo | Luma",
};

export default async function DashboardEditProductPage({
  params,
}: {
  params: Promise<{ itemId: string }>;
}) {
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

  return (
    <ProductEditorPage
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
