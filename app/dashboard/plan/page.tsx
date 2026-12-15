import { getSession } from "@/lib/session";
import { redirect } from "next/navigation";
import { tenantRepository } from "@/lib/repositories/tenant.repository";
import type { PlanKey, PlanRecord } from "@/lib/types";
import { SubscriptionPlansCard } from "@/components/dashboard/settings/SubscriptionPlansCard";
import styles from "@/app/(dashboard)/configuraciones/page.module.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Mi Plan | Luma",
};

export default async function DashboardPlanPage() {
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
            <h1 className={styles.title}>Mi Plan</h1>
            <p className={styles.subtitle}>
              Consulta los detalles de tu suscripción actual y las opciones disponibles para tu negocio.
            </p>
          </div>
        </div>
      </div>

      <div className={styles.subpageContent}>
        <SubscriptionPlansCard
          currentPlan={currentPlan}
          planLabel={planRecord?.label}
          priceMonthly={planRecord?.priceMonthly}
          restaurantName={tenant.name}
          tenantSlug={tenant.slug}
        />
      </div>
    </div>
  );
}
