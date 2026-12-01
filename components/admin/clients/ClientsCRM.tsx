"use client";

import React, { useState, useMemo, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Store,
  Users,
  Search,
  ExternalLink,
  Eye,
  CheckCircle2,
  AlertTriangle,
  Plus,
  CreditCard,
  Ban,
  RotateCcw,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { AccountsTable } from "../accounts/AccountsTable";
import { formatCurrencyCOP } from "@/lib/subscription-utils";
import { blockForNonPaymentAction } from "@/app/actions/admin-subscriptions";
import { toast } from "sonner";
import type { TenantAdminSummary } from "@/lib/repositories/subscription-admin.repository";
import type { UserAccountSummary } from "@/lib/repositories/platform-admin.repository";
import type { PlatformMarketReport } from "@/lib/repositories/market-research.repository";
import styles from "./ClientsCRM.module.css";

interface Props {
  tenants: TenantAdminSummary[];
  accounts: UserAccountSummary[];
  marketReport: PlatformMarketReport;
  onOpenDetail: (tenant: TenantAdminSummary) => void;
  onCreateClient?: () => void;
  onExtend: (tenant: TenantAdminSummary) => void;
  onEditDates: (tenant: TenantAdminSummary) => void;
}

export function ClientsCRM({
  tenants,
  accounts,
  marketReport,
  onOpenDetail,
  onCreateClient,
  onExtend,
}: Props) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"restaurants" | "accounts">("restaurants");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [isPending, startTransition] = useTransition();
  const [pendingTenantId, setPendingTenantId] = useState<string | null>(null);

  const benchmarksMap = useMemo(() => {
    const map = new Map<string, (typeof marketReport.tenants)[0]>();
    marketReport.tenants.forEach((b) => map.set(b.tenantId, b));
    return map;
  }, [marketReport.tenants]);

  const activeTenantsCount = tenants.filter((t) => t.isActive).length;
  const suspendedTenantsCount = tenants.length - activeTenantsCount;

  const filteredTenants = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();

    return tenants.filter((t) => {
      if (q) {
        const matchName = t.name.toLowerCase().includes(q);
        const matchSlug = t.slug.toLowerCase().includes(q);
        const matchEmail = t.ownerUser?.email.toLowerCase().includes(q);
        const matchCity = t.city?.toLowerCase().includes(q);
        if (!matchName && !matchSlug && !matchEmail && !matchCity) return false;
      }

      if (statusFilter === "ACTIVE" && !t.isActive) return false;
      if (statusFilter === "SUSPENDED" && t.isActive) return false;

      return true;
    });
  }, [tenants, searchQuery, statusFilter]);

  const tenantOptions = tenants.map((t) => ({
    id: t.id,
    name: t.name,
    slug: t.slug,
  }));

  const handleToggleBlock = (tenant: TenantAdminSummary) => {
    const willBlock = tenant.isActive;
    const msg = willBlock
      ? `¿Bloquear "${tenant.name}" por impago? Su tienda pública dejará de mostrarse.`
      : `¿Reactivar "${tenant.name}" y habilitar su tienda?`;
    if (!confirm(msg)) return;

    setPendingTenantId(tenant.id);
    startTransition(async () => {
      const res = await blockForNonPaymentAction({
        tenantId: tenant.id,
        subscriptionId: tenant.subscription?.id,
        block: willBlock,
      });
      setPendingTenantId(null);
      if (res.success) {
        toast.success(res.message);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  return (
    <div className={styles.wrapper}>
      {/* Header */}
      <div className={styles.header}>
        <div>
          <h2 className={styles.title}>Negocios y Cuentas (CRM Luma)</h2>
          <p className={styles.subtitle}>
            Crea negocios reales al instante, registra cobros o suspende tiendas por impago desde cualquier dispositivo.
          </p>
        </div>

        {onCreateClient && (
          <Button
            variant="primary"
            icon={<Plus size={16} />}
            onClick={onCreateClient}
          >
            Nuevo Cliente
          </Button>
        )}
      </div>

      {/* KPI Summary Cards */}
      <div className={styles.kpiRow}>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>
            Total Negocios
            <Store size={14} />
          </span>
          <span className={styles.kpiValue}>{tenants.length}</span>
          <span className={styles.kpiSub}>Tiendas en Luma</span>
        </div>

        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>
            Activos
            <CheckCircle2 size={14} style={{ color: "#16A34A" }} />
          </span>
          <span className={styles.kpiValue} style={{ color: "#16A34A" }}>
            {activeTenantsCount}
          </span>
          <span className={styles.kpiSub}>Catálogo público activo</span>
        </div>

        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>
            Suspendidos
            <AlertTriangle size={14} style={{ color: "#DC2626" }} />
          </span>
          <span className={styles.kpiValue} style={{ color: "#DC2626" }}>
            {suspendedTenantsCount}
          </span>
          <span className={styles.kpiSub}>Bloqueados / impago</span>
        </div>

        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>
            Cuentas de Acceso
            <Users size={14} />
          </span>
          <span className={styles.kpiValue}>{accounts.length}</span>
          <span className={styles.kpiSub}>Propietarios y equipo</span>
        </div>
      </div>

      {/* View Switcher: Businesses vs Accounts */}
      <div className={styles.viewSwitcher}>
        <button
          type="button"
          className={`${styles.switcherBtn} ${activeTab === "restaurants" ? styles["switcherBtn--active"] : ""}`}
          onClick={() => setActiveTab("restaurants")}
        >
          <Store size={14} />
          <span>Negocios (Tiendas)</span>
          <span className={styles.countTag}>{tenants.length}</span>
        </button>

        <button
          type="button"
          className={`${styles.switcherBtn} ${activeTab === "accounts" ? styles["switcherBtn--active"] : ""}`}
          onClick={() => setActiveTab("accounts")}
        >
          <Users size={14} />
          <span>Cuentas de Usuarios</span>
          <span className={styles.countTag}>{accounts.length}</span>
        </button>
      </div>

      {/* SECTION 1: BUSINESSES DIRECTORY */}
      {activeTab === "restaurants" && (
        <>
          {/* Controls */}
          <div className={styles.controlsBar}>
            <div className={styles.searchBox}>
              <Search size={15} className={styles.searchIcon} />
              <input
                type="text"
                className={styles.searchInput}
                placeholder="Buscar por negocio, slug, ciudad o correo..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <select
              className={styles.filterSelect}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">Todos los Estados</option>
              <option value="ACTIVE">Solo Activos</option>
              <option value="SUSPENDED">Solo Suspendidos</option>
            </select>
          </div>

          {filteredTenants.length === 0 ? (
            <div className={styles.tableContainer}>
              <div className={styles.emptyState}>
                <p>No se encontraron negocios con los filtros aplicados.</p>
                {onCreateClient && tenants.length === 0 && (
                  <div style={{ marginTop: 12 }}>
                    <Button variant="primary" icon={<Plus size={15} />} onClick={onCreateClient}>
                      Crear Primer Cliente
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className={`${styles.tableContainer} ${styles.desktopOnly}`}>
                <div className={styles.tableScroll}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Negocio</th>
                        <th>Estado</th>
                        <th>Plan</th>
                        <th>Ubicación</th>
                        <th>Catálogo</th>
                        <th>Pedidos</th>
                        <th style={{ textAlign: "right" }}>Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTenants.map((t) => {
                        const bm = benchmarksMap.get(t.id);
                        const isBusy = isPending && pendingTenantId === t.id;
                        return (
                          <tr key={t.id}>
                            <td>
                              <div className={styles.restaurantCell}>
                                <span className={styles.restaurantName}>{t.name}</span>
                                <div className={styles.restaurantSub}>
                                  <Link
                                    href={`/${t.slug}`}
                                    target="_blank"
                                    style={{
                                      color: "#2563EB",
                                      textDecoration: "none",
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: "2px",
                                    }}
                                  >
                                    /{t.slug} <ExternalLink size={10} />
                                  </Link>
                                  {t.ownerUser?.email && <span>• {t.ownerUser.email}</span>}
                                </div>
                              </div>
                            </td>

                            <td>
                              <span
                                className={`${styles.statusPill} ${
                                  t.isActive
                                    ? styles["statusPill--active"]
                                    : styles["statusPill--suspended"]
                                }`}
                              >
                                {t.isActive ? "Activo" : "Suspendido"}
                              </span>
                            </td>

                            <td>
                              <span className={styles.planTag}>
                                {t.subscription?.plan.label || "Emprendedor"}
                              </span>
                            </td>

                            <td style={{ fontSize: "0.8125rem", color: "#64748B" }}>
                              {t.city || "Colombia"}
                            </td>

                            <td style={{ fontSize: "0.8125rem", fontVariantNumeric: "tabular-nums" }}>
                              <strong>{bm?.totalMenuItems || 0}</strong> productos
                            </td>

                            <td
                              style={{
                                fontSize: "0.875rem",
                                fontWeight: 600,
                                color: "#0F172A",
                                fontVariantNumeric: "tabular-nums",
                              }}
                            >
                              {bm ? formatCurrencyCOP(bm.totalSalesCop) : formatCurrencyCOP(0)}
                            </td>

                            <td style={{ textAlign: "right" }}>
                              <div style={{ display: "inline-flex", gap: 6, justifyContent: "flex-end" }}>
                                {t.subscription && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    icon={<CreditCard size={13} />}
                                    onClick={() => onExtend(t)}
                                  >
                                    Pago
                                  </Button>
                                )}
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={isBusy}
                                  icon={t.isActive ? <Ban size={13} /> : <RotateCcw size={13} />}
                                  onClick={() => handleToggleBlock(t)}
                                >
                                  {t.isActive ? "Bloquear" : "Activar"}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="primary"
                                  icon={<Eye size={13} />}
                                  onClick={() => onOpenDetail(t)}
                                >
                                  Ficha
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Mobile Card List (< 768px, touch-friendly) */}
              <div className={styles.mobileCardList}>
                {filteredTenants.map((t) => {
                  const bm = benchmarksMap.get(t.id);
                  const isBusy = isPending && pendingTenantId === t.id;
                  return (
                    <div key={t.id} className={styles.mobileCard}>
                      <div className={styles.mobileCardTop}>
                        <div>
                          <div className={styles.restaurantName}>{t.name}</div>
                          <Link
                            href={`/${t.slug}`}
                            target="_blank"
                            style={{
                              fontSize: 12,
                              color: "#2563EB",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 3,
                            }}
                          >
                            /{t.slug} <ExternalLink size={10} />
                          </Link>
                        </div>
                        <span
                          className={`${styles.statusPill} ${
                            t.isActive
                              ? styles["statusPill--active"]
                              : styles["statusPill--suspended"]
                          }`}
                        >
                          {t.isActive ? "Activo" : "Suspendido"}
                        </span>
                      </div>

                      <div className={styles.mobileCardMeta}>
                        <span className={styles.planTag}>
                          {t.subscription?.plan.label || "Emprendedor"}
                        </span>
                        <span>{bm?.totalMenuItems || 0} productos</span>
                        {t.ownerUser?.email && <span>{t.ownerUser.email}</span>}
                      </div>

                      <div className={styles.mobileCardActions}>
                        {t.subscription && (
                          <Button
                            size="sm"
                            variant="outline"
                            icon={<CreditCard size={14} />}
                            onClick={() => onExtend(t)}
                          >
                            Pago
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isBusy}
                          icon={t.isActive ? <Ban size={14} /> : <RotateCcw size={14} />}
                          onClick={() => handleToggleBlock(t)}
                        >
                          {t.isActive ? "Bloquear" : "Activar"}
                        </Button>
                        <Button
                          size="sm"
                          variant="primary"
                          icon={<Eye size={14} />}
                          onClick={() => onOpenDetail(t)}
                        >
                          Ficha
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}

      {/* SECTION 2: ACCOUNTS DIRECTORY */}
      {activeTab === "accounts" && (
        <AccountsTable accounts={accounts} tenants={tenantOptions} />
      )}
    </div>
  );
}
