import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getSession } from "@/lib/session";
import { productService } from "@/lib/modules/products/application/product.service";
import { inventoryService } from "@/lib/modules/inventory/application/inventory.service";
import { InventoryHubClient } from "@/components/dashboard/inventory/InventoryHubClient";

export const metadata: Metadata = { title: "Inventario | Luma" };

export default async function DashboardInventarioPage() {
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

  return (
    <InventoryHubClient
      products={products}
      initialSnapshot={initialSnapshot}
    />
  );
}
