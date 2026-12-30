import { getSession } from "@/lib/session";
import { redirect } from "next/navigation";
import { tenantRepository } from "@/lib/repositories/tenant.repository";
import type { PlanKey, PlanRecord } from "@/lib/types";
import { SubscriptionPlansCard } from "@/components/dashboard/settings/SubscriptionPlansCard";
import styles from "@/app/(dashboard)/configuraciones/page.module.css";
import type { Metadata } from "next";
import { requirePagePermission } from "@/lib/access/server";

export const metadata: Metadata = {
  title: "Mi plan | Lumbral",
};

export default async function DashboardPlanPage() {
  await requirePagePermission("billing.view");
  const session = await getSession();
  if (!session) redirect("/login");

  const tenant = await tenantRepository.findById(session.tenantId);
  if (!tenant) redirect("/login");

  const planRecord = tenant.subscription?.plan as PlanRecord | undefined;
  const currentPlan = (planRecord?.key ?? "EMPRENDEDOR") as PlanKey;

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.headerTop}>
          <div>
            <h1 className={styles.title}>Mi plan</h1>
            <p className={styles.subtitle}>
              Consulta la vigencia de tu suscripción y activa o renueva tu plan con nuestro equipo.
            </p>
          </div>
        </div>
      </div>

      <div className={styles.subpageContent}>
        <SubscriptionPlansCard
          currentPlan={currentPlan}
          planLabel={planRecord?.label}
          priceMonthly={planRecord?.priceMonthly}
          customPriceCop={tenant.subscription?.customPriceCop ?? null}
          subscriptionStatus={tenant.subscription?.status}
          currentPeriodEnd={tenant.subscription?.currentPeriodEnd}
          restaurantName={tenant.name}
          tenantSlug={tenant.slug}
        />
      </div>
    </div>
  );
}
