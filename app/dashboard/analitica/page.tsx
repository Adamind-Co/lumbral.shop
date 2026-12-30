import { getSession } from "@/lib/session";
import { redirect } from "next/navigation";
import { withTenant } from "@/lib/db/rls";
import { tenantRepository } from "@/lib/repositories/tenant.repository";
import { Package, CheckCircle2, AlertCircle, FolderTree } from "lucide-react";
import styles from "@/app/(dashboard)/analytics/page.module.css";
import type { Metadata } from "next";
import { requirePagePermission } from "@/lib/access/server";

export const metadata: Metadata = { title: "Analítica | Lumbral" };

export default async function DashboardAnaliticaPage() {
  await requirePagePermission("dashboard.view");
  const session = await getSession();
  if (!session) redirect("/login");

  const [tenant, [totalProducts, availableProducts, categoriesCount]] = await Promise.all([
    tenantRepository.findById(session.tenantId),
    withTenant(session.tenantId, (tx) =>
      Promise.all([
        tx.product.count({
          where: { tenantId: session.tenantId, deletedAt: null },
        }),
        tx.catalogItem.count({
          where: {
            tenantId: session.tenantId,
            isPublished: true,
            isAvailable: true,
          },
        }),
        tx.category.count({
          where: { catalog: { tenantId: session.tenantId } },
        }),
      ])
    ),
  ]);
  if (!tenant) redirect("/login");

  const unavailableProducts = Math.max(0, totalProducts - availableProducts);

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <div className={styles.titleRow}>
            <h1 className={styles.title}>Resumen del Catálogo</h1>
          </div>
          <p className={styles.subtitle}>
            Estado actual de productos y categorías publicadas en {tenant.name}.
          </p>
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
          gap: "1rem",
        }}
      >
        <div style={{ padding: "1.25rem", borderRadius: "12px", border: "1px solid #E4E7EC", background: "#fff" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.875rem", color: "#475569" }}>
            <Package size={15} /> Total de productos
          </div>
          <div style={{ fontSize: "1.75rem", fontWeight: 700, marginTop: "0.25rem", fontVariantNumeric: "tabular-nums" }}>
            {totalProducts}
          </div>
        </div>
        <div style={{ padding: "1.25rem", borderRadius: "12px", border: "1px solid #E4E7EC", background: "#fff" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.875rem", color: "#475569" }}>
            <CheckCircle2 size={15} /> Disponibles
          </div>
          <div style={{ fontSize: "1.75rem", fontWeight: 700, marginTop: "0.25rem", fontVariantNumeric: "tabular-nums", color: "#15803D" }}>
            {availableProducts}
          </div>
        </div>
        <div style={{ padding: "1.25rem", borderRadius: "12px", border: "1px solid #E4E7EC", background: "#fff" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.875rem", color: "#475569" }}>
            <AlertCircle size={15} /> Pausados / agotados
          </div>
          <div style={{ fontSize: "1.75rem", fontWeight: 700, marginTop: "0.25rem", fontVariantNumeric: "tabular-nums" }}>
            {unavailableProducts}
          </div>
        </div>
        <div style={{ padding: "1.25rem", borderRadius: "12px", border: "1px solid #E4E7EC", background: "#fff" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.875rem", color: "#475569" }}>
            <FolderTree size={15} /> Categorías
          </div>
          <div style={{ fontSize: "1.75rem", fontWeight: 700, marginTop: "0.25rem", fontVariantNumeric: "tabular-nums" }}>
            {categoriesCount}
          </div>
        </div>
      </div>
    </div>
  );
}
