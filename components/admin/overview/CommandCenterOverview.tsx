"use client";

import React, { useMemo } from "react";
import {
  Plus,
  Store,
  Clock,
  BadgeCheck,
  Wallet,
} from "lucide-react";
import type { PlatformGlobalMetrics } from "@/lib/repositories/platform-admin.repository";
import type { TenantAdminSummary } from "@/lib/repositories/subscription-admin.repository";
import { AttentionQueue } from "@/components/admin/common/AttentionQueue";
import { Button } from "@/components/ui/Button";
import styles from "./CommandCenterOverview.module.css";

interface CommandCenterOverviewProps {
  metrics: PlatformGlobalMetrics;
  tenants: TenantAdminSummary[];
  onCreateClient: () => void;
  onNavigate: (tab: "clients" | "accounts" | "tickets") => void;
  onConvertDemo: (tenant: TenantAdminSummary) => void;
  onExtend: (tenant: TenantAdminSummary) => void;
  onEditDates: (tenant: TenantAdminSummary) => void;
  onOpenDetail: (tenant: TenantAdminSummary) => void;
}

const COP_FMT = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
});

const DATE_FMT = new Intl.DateTimeFormat("es-CO", {
  day: "2-digit",
  month: "short",
});

const EVENT_LABELS: Record<string, string> = {
  DEMO_CONVERTED: "Paso a Plan Emprendedor",
  TRIAL_STARTED: "Demo iniciado",
  DEMO_EXTENDED: "Demo extendido",
  SUBSCRIPTION_EXTENDED: "Días agregados",
  PAYMENT_RECORDED: "Pago registrado",
  RENEWAL: "Renovación",
  SUSPENDED: "Tienda bloqueada",
  REACTIVATED: "Tienda reactivada",
  PLAN_CHANGED: "Cambio de plan",
  DATES_ADJUSTED: "Fechas ajustadas",
};

export function CommandCenterOverview({
  metrics,
  tenants,
  onCreateClient,
  onNavigate,
  onConvertDemo,
  onExtend,
  onEditDates,
  onOpenDetail,
}: CommandCenterOverviewProps) {
  const openTickets = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      status: string;
      tenant: TenantAdminSummary;
      createdAt: Date | string;
    }> = [];

    for (const t of tenants) {
      for (const tk of t.supportTickets) {
        if (tk.status === "OPEN" || tk.status === "IN_PROGRESS") {
          items.push({
            id: tk.id,
            title: tk.title,
            status: tk.status,
            tenant: t,
            createdAt: tk.createdAt,
          });
        }
      }
    }

    items.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    return items.slice(0, 5);
  }, [tenants]);

  const recentEvents = useMemo(() => {
    const items: Array<{
      id: string;
      type: string;
      amount: number | null;
      createdAt: Date | string;
      tenant: TenantAdminSummary;
    }> = [];

    for (const t of tenants) {
      for (const ev of t.subscription?.billingEvents ?? []) {
        items.push({
          id: ev.id,
          type: ev.type,
          amount: ev.amount,
          createdAt: ev.createdAt,
          tenant: t,
        });
      }
    }

    items.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    return items.slice(0, 5);
  }, [tenants]);

  return (
    <div className={styles.root}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <h1 className={styles.title}>Resumen</h1>
          <p className={styles.subtitle}>
            Estado de tiendas demo, suscripciones pagas y vencimientos próximos.
          </p>
        </div>

        <Button variant="primary" size="md" icon={<Plus size={16} />} onClick={onCreateClient}>
          Nuevo cliente
        </Button>
      </div>

      <div className={styles.kpiGrid}>
        <div className={styles.kpiCard}>
          <div className={styles.kpiHeader}>
            <span className={styles.kpiLabel}>Tiendas activas</span>
            <span className={styles.kpiIcon}>
              <Store size={16} />
            </span>
          </div>
          <div className={styles.kpiValue}>{metrics.activeTenants}</div>
          <div className={styles.kpiMeta}>
            {metrics.totalTenants} registradas · {metrics.suspendedTenants} bloqueadas
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={styles.kpiHeader}>
            <span className={styles.kpiLabel}>En Demo</span>
            <span className={`${styles.kpiIcon} ${styles.kpiIconDemo}`}>
              <Clock size={16} />
            </span>
          </div>
          <div className={styles.kpiValue}>{metrics.demoTenants}</div>
          <div className={styles.kpiMeta}>
            {metrics.expiringSoonCount} por vencer · {metrics.expiredCount} vencidas
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={styles.kpiHeader}>
            <span className={styles.kpiLabel}>Plan Emprendedor</span>
            <span className={`${styles.kpiIcon} ${styles.kpiIconPaid}`}>
              <BadgeCheck size={16} />
            </span>
          </div>
          <div className={styles.kpiValue}>{metrics.paidTenants}</div>
          <div className={styles.kpiMeta}>
            {metrics.totalProducts} productos publicados · {metrics.blockedUsers} usuarios bloqueados
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={styles.kpiHeader}>
            <span className={styles.kpiLabel}>Recaudado este mes</span>
            <span className={`${styles.kpiIcon} ${styles.kpiIconRevenue}`}>
              <Wallet size={16} />
            </span>
          </div>
          <div className={styles.kpiValue}>{COP_FMT.format(metrics.collectedThisMonthCop)}</div>
          <div className={styles.kpiMeta}>
            MRR estimado {COP_FMT.format(metrics.mrrEstimatedCop)}
          </div>
        </div>
      </div>

      <AttentionQueue
        tenants={tenants}
        onConvertDemo={onConvertDemo}
        onExtend={onExtend}
        onEditDates={onEditDates}
        onOpenDetail={onOpenDetail}
      />

      <div className={styles.bottomGrid}>
        <section className={styles.panelCard}>
          <div className={styles.panelHeader}>
            <h2 className={styles.panelTitle}>Tickets pendientes</h2>
            <button
              type="button"
              className={styles.panelLink}
              onClick={() => onNavigate("tickets")}
            >
              Ver todos ({metrics.openTicketsCount})
            </button>
          </div>

          {openTickets.length === 0 ? (
            <div className={styles.emptyInline}>No hay tickets pendientes.</div>
          ) : (
            <div className={styles.list}>
              {openTickets.map((tk) => (
                <div key={tk.id} className={styles.listItem}>
                  <div className={styles.listItemInfo}>
                    <span className={styles.listItemTitle}>{tk.title}</span>
                    <span className={styles.listItemSub}>
                      {tk.tenant.name} · {DATE_FMT.format(new Date(tk.createdAt))}
                    </span>
                  </div>
                  <span
                    className={`${styles.statusBadge} ${
                      tk.status === "IN_PROGRESS" ? styles.statusProgress : styles.statusOpen
                    }`}
                  >
                    {tk.status === "IN_PROGRESS" ? "En curso" : "Abierto"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className={styles.panelCard}>
          <div className={styles.panelHeader}>
            <h2 className={styles.panelTitle}>Últimos movimientos</h2>
            <button
              type="button"
              className={styles.panelLink}
              onClick={() => onNavigate("clients")}
            >
              Ir a clientes
            </button>
          </div>

          {recentEvents.length === 0 ? (
            <div className={styles.emptyInline}>Sin movimientos registrados aún.</div>
          ) : (
            <div className={styles.list}>
              {recentEvents.map((ev) => (
                <div key={ev.id} className={styles.listItem}>
                  <div className={styles.listItemInfo}>
                    <span className={styles.listItemTitle}>
                      {EVENT_LABELS[ev.type] ?? ev.type}
                    </span>
                    <span className={styles.listItemSub}>{ev.tenant.name}</span>
                  </div>
                  <div className={styles.listItemRight}>
                    <span className={styles.amountText}>
                      {(ev.amount ?? 0) > 0 ? COP_FMT.format(ev.amount!) : "$0"}
                    </span>
                    <span className={styles.dateText}>
                      {DATE_FMT.format(new Date(ev.createdAt))}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
