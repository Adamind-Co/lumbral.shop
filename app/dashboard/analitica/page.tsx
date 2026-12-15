import { getSession } from "@/lib/session";
import { redirect } from "next/navigation";
import { tenantRepository } from "@/lib/repositories/tenant.repository";
import { orderRepository } from "@/lib/repositories/order.repository";
import { planRepository } from "@/lib/repositories/plan.repository";
import { getFallbackPlanLimits, getPlanLimits, isDashboardModuleLocked } from "@/lib/types";
import type { PlanKey, PlanRecord } from "@/lib/types";
import { PlanUpsellView } from "@/components/dashboard/PlanUpsellView";
import { BarChart3 } from "lucide-react";
import styles from "@/app/(dashboard)/analytics/page.module.css";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Analítica | Luma" };

export default async function DashboardAnaliticaPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const [tenant, planInfo] = await Promise.all([
    tenantRepository.findById(session.tenantId),
    planRepository.getPlanForTenant(session.tenantId),
  ]);
  if (!tenant) redirect("/login");

  const planRecord = (planInfo?.plan ?? tenant.subscription?.plan) as PlanRecord | undefined;
  const plan = (planRecord?.key ?? "EMPRENDEDOR") as PlanKey;
  const limits = planInfo?.limits ?? (planRecord ? getPlanLimits(planRecord) : getFallbackPlanLimits(plan));

  if (isDashboardModuleLocked(plan, "/analytics", limits)) {
    return (
      <PlanUpsellView
        moduleName="Analítica de Negocio"
        currentPlanLabel={limits.label}
        recommendedPlanLabel="Pro"
        recommendedPlanPrice="$49.900 COP / mes"
        description="Actualiza tu plan para desbloquear el resumen de ventas, ticket promedio y rendimiento de pedidos de tu tienda."
        features={[
          "Resumen de ingresos y pedidos completados",
          "Ticket promedio y productos más vendidos",
          "Exportación de reportes de ventas",
        ]}
        icon={<BarChart3 size={28} strokeWidth={1.8} />}
      />
    );
  }

  const orders = await orderRepository.findByTenant(session.tenantId, 100);
  const completedOrders = orders.filter((o) => o.status !== "CANCELLED");
  const totalRevenue = completedOrders.reduce((sum, o) => sum + (o.total || 0), 0);
  const avgTicket = completedOrders.length > 0 ? totalRevenue / completedOrders.length : 0;

  const formatCOP = (n: number) =>
    new Intl.NumberFormat("es-CO", {
      style: "currency",
      currency: "COP",
      maximumFractionDigits: 0,
    }).format(n);

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <div className={styles.titleRow}>
            <h1 className={styles.title}>Analítica de Negocio</h1>
          </div>
          <p className={styles.subtitle}>
            Resumen comercial basado en los últimos {orders.length} pedidos de {tenant.name}.
          </p>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "1rem" }}>
        <div style={{ padding: "1.25rem", borderRadius: "12px", border: "1px solid #E2E8F0", background: "#fff" }}>
          <div style={{ fontSize: "0.875rem", color: "#64748B" }}>Pedidos activos/completados</div>
          <div style={{ fontSize: "1.75rem", fontWeight: 700, marginTop: "0.25rem", fontVariantNumeric: "tabular-nums" }}>
            {completedOrders.length}
          </div>
        </div>
        <div style={{ padding: "1.25rem", borderRadius: "12px", border: "1px solid #E2E8F0", background: "#fff" }}>
          <div style={{ fontSize: "0.875rem", color: "#64748B" }}>Ingresos registrados</div>
          <div style={{ fontSize: "1.75rem", fontWeight: 700, marginTop: "0.25rem", fontVariantNumeric: "tabular-nums" }}>
            {formatCOP(totalRevenue)}
          </div>
        </div>
        <div style={{ padding: "1.25rem", borderRadius: "12px", border: "1px solid #E2E8F0", background: "#fff" }}>
          <div style={{ fontSize: "0.875rem", color: "#64748B" }}>Ticket promedio</div>
          <div style={{ fontSize: "1.75rem", fontWeight: 700, marginTop: "0.25rem", fontVariantNumeric: "tabular-nums" }}>
            {formatCOP(avgTicket)}
          </div>
        </div>
      </div>
    </div>
  );
}
