import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { getSanitizedCatalogForTenant } from "@/lib/catalog/catalog-data";
import { ProductEditorPage } from "@/components/dashboard/menu/ProductEditorPage";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Nuevo Producto — Catálogo | Luma",
};

export default async function DashboardNewProductPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const catalog = await getSanitizedCatalogForTenant(session.tenantId);
  if (!catalog) redirect("/dashboard/catalogo");

  const categories = catalog.categories.map((c) => ({
    id: c.id,
    name: c.name,
    parentId: c.parentId,
  }));

  return (
    <ProductEditorPage
      categories={categories}
      reusableGroups={catalog.reusableModifierGroups}
    />
  );
}
