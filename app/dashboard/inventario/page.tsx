import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getSession } from "@/lib/session";
import { productService } from "@/lib/modules/products/application/product.service";
import { inventoryService } from "@/lib/modules/inventory/application/inventory.service";
import { InventoryHubClient } from "@/components/dashboard/inventory/InventoryHubClient";
import { requirePagePermission } from "@/lib/access/server";

export const metadata: Metadata = { title: "Inventario | Lumbral" };

export default async function DashboardInventarioPage({
  searchParams,
}: {
  searchParams: Promise<{ filtro?: string | string[] }>;
}) {
  await requirePagePermission("inventory.view");
  const session = await getSession();
  if (!session) redirect("/login");

  const { products } = await productService.listByTenant(session.tenantId, {
    status: "ACTIVE",
  });
  const initialSnapshot = await inventoryService.getWorkspaceSnapshot(
    session.tenantId,
    undefined,
    products
  );

  const { filtro } = await searchParams;

  return (
    <InventoryHubClient
      products={products}
      initialSnapshot={initialSnapshot}
      initialFilter={filtro === "stock" ? "LOW_OR_OUT" : "ALL"}
    />
  );
}
