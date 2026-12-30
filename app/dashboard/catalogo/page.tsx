import { getSession } from "@/lib/session";
import { redirect } from "next/navigation";
import { getSanitizedCatalogForTenant } from "@/lib/catalog/catalog-data";
import { productService } from "@/lib/modules/products/application/product.service";
import { planRepository } from "@/lib/repositories/plan.repository";
import { getFallbackPlanLimits, type PlanKey } from "@/lib/types";
import { MenuPageClient } from "@/components/dashboard/menu/MenuPageClient";
import type { Metadata } from "next";
import { requirePagePermission } from "@/lib/access/server";

export const metadata: Metadata = { title: "Catálogo | Lumbral" };

export default async function DashboardCatalogoPage() {
  await requirePagePermission("catalog.manage");
  const session = await getSession();
  if (!session) redirect("/login");

  const [sanitizedMenu, planInfo, masterList] = await Promise.all([
    getSanitizedCatalogForTenant(session.tenantId),
    planRepository.getPlanForTenant(session.tenantId),
    productService.listByTenant(session.tenantId, {
      status: "ACTIVE",
      catalogState: "UNPUBLISHED",
    }),
  ]);

  const plan = (planInfo?.plan.key ?? session.plan ?? "EMPRENDEDOR") as PlanKey;
  const limits = planInfo?.limits ?? getFallbackPlanLimits(plan);

  return (
    <MenuPageClient
      initialMenu={sanitizedMenu}
      unmountedMasterProducts={masterList.products}
      plan={plan}
      planLabel={limits.label}
      maxMenuItems={null}
    />
  );
}
