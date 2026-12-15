"use client";

import React from "react";
import type { PlatformGlobalMetrics } from "@/lib/repositories/platform-admin.repository";
import { formatCurrencyCOP } from "@/lib/subscription-utils";
import styles from "./GlobalPlatformMetrics.module.css";
import {
  TrendingUp,
  ShoppingBag,
  Store,
  Users,
  UtensilsCrossed,
  DollarSign,
  Layers,
  Sparkles,
  PieChart,
} from "lucide-react";

interface Props {
  metrics: PlatformGlobalMetrics;
}

export function GlobalPlatformMetrics({ metrics }: Props) {
  return (
    <div className={styles.wrapper}>
      {/* Primary KPI Row */}
      <div className={styles.kpiRow}>
        {/* GMV */}
        <div className={`${styles.kpiCard} ${styles["kpiCard--gmv"]}`}>
          <div className={styles.cardHeader}>
            <span className={styles.cardLabel}>Ventas Totales Plataforma (GMV)</span>
            <div className={`${styles.iconCircle} ${styles["icon--green"]}`}>
              <TrendingUp size={20} />
            </div>
          </div>
          <div className={styles.cardBody}>
            <span className={styles.largeValue}>{formatCurrencyCOP(metrics.totalGmvCop)}</span>
            <span className={styles.subText}>Facturado en pedidos registrados</span>
          </div>
        </div>

        {/* MRR SaaS */}
        <div className={`${styles.kpiCard} ${styles["kpiCard--mrr"]}`}>
          <div className={styles.cardHeader}>
            <span className={styles.cardLabel}>MRR Recurrente Estimado</span>
            <div className={`${styles.iconCircle} ${styles["icon--blue"]}`}>
              <DollarSign size={20} />
            </div>
          </div>
          <div className={styles.cardBody}>
            <span className={styles.largeValue}>{formatCurrencyCOP(metrics.mrrTotalCop)}/mes</span>
            <span className={styles.subText}>{metrics.totalSubscriptions} suscripciones activas</span>
          </div>
        </div>

        {/* Total Orders */}
        <div className={styles.kpiCard}>
          <div className={styles.cardHeader}>
            <span className={styles.cardLabel}>Volumen de Pedidos</span>
            <div className={`${styles.iconCircle} ${styles["icon--amber"]}`}>
              <ShoppingBag size={20} />
            </div>
          </div>
          <div className={styles.cardBody}>
            <span className={styles.largeValue}>{metrics.totalOrders.toLocaleString()}</span>
            <span className={styles.subText}>
              <strong>{metrics.ordersToday}</strong> hoy • <strong>{metrics.ordersThisMonth}</strong> este mes
            </span>
          </div>
        </div>

        {/* Average Ticket */}
        <div className={styles.kpiCard}>
          <div className={styles.cardHeader}>
            <span className={styles.cardLabel}>Ticket Promedio por Pedido</span>
            <div className={`${styles.iconCircle} ${styles["icon--purple"]}`}>
              <Sparkles size={20} />
            </div>
          </div>
          <div className={styles.cardBody}>
            <span className={styles.largeValue}>{formatCurrencyCOP(metrics.averageTicketCop)}</span>
            <span className={styles.subText}>En pedidos no cancelados</span>
          </div>
        </div>
      </div>

      {/* Secondary Detailed Breakdown Grid */}
      <div className={styles.detailsGrid}>
        {/* Restaurants & Ecosystem Card */}
        <div className={styles.detailCard}>
          <div className={styles.detailCardHeader}>
            <div className={styles.detailHeaderTitle}>
              <Store size={18} className={styles.detailIcon} />
              <h3>Salud del Ecosistema Lumbral</h3>
            </div>
            <span className={styles.totalBadge}>{metrics.totalTenants} Total</span>
          </div>
          <div className={styles.statList}>
            <div className={styles.statItem}>
              <span className={styles.statItemLabel}>Tiendas Activas Operando:</span>
              <strong className={styles.statItemVal} style={{ color: "#16A34A" }}>
                {metrics.activeTenants}
              </strong>
            </div>
            <div className={styles.statItem}>
              <span className={styles.statItemLabel}>Tiendas Suspendidas / Inactivas:</span>
              <strong className={styles.statItemVal} style={{ color: "#DC2626" }}>
                {metrics.suspendedTenants}
              </strong>
            </div>
            <div className={styles.statItem}>
              <span className={styles.statItemLabel}>Total de Productos en Catálogos:</span>
              <strong className={styles.statItemVal}>{metrics.totalMenuItems.toLocaleString()}</strong>
            </div>
            <div className={styles.statItem}>
              <span className={styles.statItemLabel}>Catálogos Activos:</span>
              <strong className={styles.statItemVal}>{metrics.totalTables.toLocaleString()}</strong>
            </div>
          </div>
        </div>

        {/* Users & Accounts Distribution */}
        <div className={styles.detailCard}>
          <div className={styles.detailCardHeader}>
            <div className={styles.detailHeaderTitle}>
              <Users size={18} className={styles.detailIcon} />
              <h3>Distribución de Cuentas y Accesos</h3>
            </div>
            <span className={styles.totalBadge}>{metrics.totalUsers} Cuentas</span>
          </div>
          <div className={styles.statList}>
            <div className={styles.statItem}>
              <span className={styles.statItemLabel}>Super Administradores (Plataforma):</span>
              <strong className={styles.statItemVal} style={{ color: "#2563EB" }}>
                {metrics.usersByRole.SUPERADMIN || 0}
              </strong>
            </div>
            <div className={styles.statItem}>
              <span className={styles.statItemLabel}>Propietarios de Tienda (Owners):</span>
              <strong className={styles.statItemVal}>{metrics.usersByRole.OWNER || 0}</strong>
            </div>
            <div className={styles.statItem}>
              <span className={styles.statItemLabel}>Gerentes (Managers):</span>
              <strong className={styles.statItemVal}>{metrics.usersByRole.MANAGER || 0}</strong>
            </div>
            <div className={styles.statItem}>
              <span className={styles.statItemLabel}>Equipo Operativo:</span>
              <strong className={styles.statItemVal}>
                {(metrics.usersByRole.WAITER || 0) + (metrics.usersByRole.KITCHEN || 0)}
              </strong>
            </div>
          </div>
        </div>

        {/* Subscription Plan Distribution */}
        {(() => {
          const BAR_COLORS = ["#64748B", "#16A34A", "#7C3AED", "#EA580C", "#2563EB"];
          const planItems =
            metrics.planBreakdown && metrics.planBreakdown.length > 0
              ? metrics.planBreakdown
              : Object.entries(metrics.planDistribution ?? {}).map(([key, count]) => ({
                  id: key,
                  key,
                  label: key,
                  priceMonthly: null as number | null,
                  count,
                }));

          return (
            <div className={styles.detailCard}>
              <div className={styles.detailCardHeader}>
                <div className={styles.detailHeaderTitle}>
                  <PieChart size={18} className={styles.detailIcon} />
                  <h3>Distribución de Planes SaaS</h3>
                </div>
                <span className={styles.totalBadge}>
                  {planItems.length} {planItems.length === 1 ? "Plan" : "Planes"}
                </span>
              </div>
              <div className={styles.planBars}>
                {planItems.length === 0 ? (
                  <p style={{ margin: 0, fontSize: "0.8125rem", color: "#64748B" }}>
                    No hay planes registrados en la base de datos.
                  </p>
                ) : (
                  planItems.map((item, idx) => (
                    <div key={item.id} className={styles.planBarRow}>
                      <div className={styles.planBarHeader}>
                        <span className={styles.planBarName}>
                          {item.label}
                          {typeof item.priceMonthly === "number"
                            ? item.priceMonthly === 0
                              ? " (Gratis)"
                              : ` (${formatCurrencyCOP(item.priceMonthly)}/m)`
                            : ""}
                        </span>
                        <span className={styles.planBarCount}>
                          {item.count} {item.count === 1 ? "negocio" : "negocios"}
                        </span>
                      </div>
                      <div className={styles.barTrack}>
                        <div
                          className={styles.barFill}
                          style={{
                            width: `${
                              metrics.totalTenants > 0
                                ? (item.count / metrics.totalTenants) * 100
                                : 0
                            }%`,
                            backgroundColor: BAR_COLORS[idx % BAR_COLORS.length],
                          }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
}
