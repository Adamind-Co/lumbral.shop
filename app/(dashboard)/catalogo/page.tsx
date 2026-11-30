import { getSession } from "@/lib/session";
import { redirect } from "next/navigation";
import { getSanitizedCatalogForTenant } from "@/lib/catalog/catalog-data";
import { planRepository } from "@/lib/repositories/plan.repository";
import { PLAN_LIMITS, type PlanKey } from "@/lib/types";
import { MenuPageClient } from "@/components/dashboard/menu/MenuPageClient";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Catálogo | Luma" };

export default async function MenuPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const [sanitizedMenu, planInfo] = await Promise.all([
    getSanitizedCatalogForTenant(session.tenantId),
    planRepository.getPlanForTenant(session.tenantId),
  ]);

  const plan = (planInfo?.plan.key ?? session.plan ?? "EMPRENDEDOR") as PlanKey;
  const limits = planInfo?.limits ?? PLAN_LIMITS[plan];

  return (
    <MenuPageClient
      initialMenu={sanitizedMenu}
      plan={plan}
      planLabel={limits.label}
      maxMenuItems={null}
    />
  );
}
