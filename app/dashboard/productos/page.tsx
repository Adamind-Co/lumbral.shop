import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getSession } from "@/lib/session";
import { productService } from "@/lib/modules/products/application/product.service";
import { ProductsPageClient } from "@/components/dashboard/products/ProductsPageClient";
import { requirePagePermission } from "@/lib/access/server";

export const metadata: Metadata = { title: "Productos | Lumbral" };

export default async function DashboardProductosPage() {
  await requirePagePermission("products.view");
  const session = await getSession();
  if (!session) redirect("/login");

  const { products, summary, suggestedCode, catalogCategories } =
    await productService.getProductsWorkspace(session.tenantId);

  return (
    <ProductsPageClient
      initialProducts={products}
      initialSummary={summary}
      suggestedCode={suggestedCode}
      catalogCategories={catalogCategories}
    />
  );
}
