"use client";

import React, { useMemo, useState } from "react";
import {
  Search,
  Plus,
  X,
  ArrowUpRight,
  CalendarPlus,
  CalendarRange,
  History,
  Lock,
  Unlock,
  Trash2,
  Eye,
  Store,
} from "lucide-react";
import type { TenantAdminSummary } from "@/lib/repositories/subscription-admin.repository";
import { calculateSubscriptionTime } from "@/lib/subscription-utils";
import {
  toggleTenantStatusAction,
  deleteTenantAction,
} from "@/app/actions/admin-subscriptions";
import { SubscriptionTimeBadge } from "@/components/admin/subscriptions/SubscriptionTimeBadge";
import { ConfirmationModal } from "@/components/ui/ConfirmationModal";
import { Button } from "@/components/ui/Button";
import { toast } from "sonner";
import styles from "./ClientsCRM.module.css";

interface ClientsCRMProps {
  tenants: TenantAdminSummary[];
  onCreateClient: () => void;
  onConvertDemo: (tenant: TenantAdminSummary) => void;
  onExtend: (tenant: TenantAdminSummary) => void;
  onEditDates: (tenant: TenantAdminSummary) => void;
  onViewHistory: (tenant: TenantAdminSummary) => void;
  onOpenDetail: (tenant: TenantAdminSummary) => void;
  onRefresh: () => Promise<void> | void;
}

type FilterKey = "ALL" | "DEMO" | "PAID" | "EXPIRING" | "EXPIRED" | "BLOCKED";
type SortKey = "EXPIRY" | "RECENT" | "NAME";

const SHORT_DATE_FMT = new Intl.DateTimeFormat("es-CO", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

export function ClientsCRM({
  tenants,
  onCreateClient,
  onConvertDemo,
  onExtend,
  onEditDates,
  onViewHistory,
  onOpenDetail,
  onRefresh,
}: ClientsCRMProps) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterKey>("ALL");
  const [sortBy, setSortBy] = useState<SortKey>("EXPIRY");

  const [blockTarget, setBlockTarget] = useState<TenantAdminSummary | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TenantAdminSummary | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const enriched = useMemo(() => {
    return tenants.map((t) => {
      const time = calculateSubscriptionTime({
        currentPeriodStart: t.subscription?.currentPeriodStart,
        currentPeriodEnd: t.subscription?.currentPeriodEnd,
        status: !t.isActive ? "SUSPENDED" : t.subscription?.status,
        planKey: t.subscription?.plan.key,
      });
      const isDemo = t.subscription?.plan.key === "DEMO";
      const isPaid = t.subscription?.plan.key === "EMPRENDEDOR";
      return {
        tenant: t,
        time,
        isDemo,
        isPaid,
      };
    });
  }, [tenants]);

  const counts = useMemo(() => {
    let demo = 0;
    let paid = 0;
    let expiring = 0;
    let expired = 0;
    let blocked = 0;

    for (const item of enriched) {
      if (!item.tenant.isActive) blocked++;
      if (item.isDemo) demo++;
      if (item.isPaid) paid++;
      if (
        item.tenant.isActive &&
        (item.time.urgencyStatus === "EXPIRING_SOON" ||
          item.time.urgencyStatus === "GRACE_PERIOD")
      ) {
        expiring++;
      }
      if (item.time.isExpired || item.time.isLockedOut) {
        expired++;
      }
    }

    return {
      all: enriched.length,
      demo,
      paid,
      expiring,
      expired,
      blocked,
    };
  }, [enriched]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();

    const list = enriched.filter(({ tenant, time, isDemo, isPaid }) => {
      if (filter === "DEMO" && !isDemo) return false;
      if (filter === "PAID" && !isPaid) return false;
      if (
        filter === "EXPIRING" &&
        (!tenant.isActive ||
          (time.urgencyStatus !== "EXPIRING_SOON" &&
            time.urgencyStatus !== "GRACE_PERIOD"))
      ) {
        return false;
      }
      if (filter === "EXPIRED" && !time.isExpired && !time.isLockedOut) return false;
      if (filter === "BLOCKED" && tenant.isActive) return false;

      if (!q) return true;
      return (
        tenant.name.toLowerCase().includes(q) ||
        tenant.slug.toLowerCase().includes(q) ||
        (tenant.city?.toLowerCase().includes(q) ?? false) ||
        (tenant.ownerUser?.email.toLowerCase().includes(q) ?? false) ||
        (tenant.ownerUser?.name?.toLowerCase().includes(q) ?? false)
      );
    });

    list.sort((a, b) => {
      if (sortBy === "NAME") {
        return a.tenant.name.localeCompare(b.tenant.name, "es");
      }
      if (sortBy === "RECENT") {
        return new Date(b.tenant.createdAt).getTime() - new Date(a.tenant.createdAt).getTime();
      }
      const aEnd = a.tenant.subscription?.currentPeriodEnd
        ? new Date(a.tenant.subscription.currentPeriodEnd).getTime()
        : Number.MAX_SAFE_INTEGER;
      const bEnd = b.tenant.subscription?.currentPeriodEnd
        ? new Date(b.tenant.subscription.currentPeriodEnd).getTime()
        : Number.MAX_SAFE_INTEGER;
      return aEnd - bEnd;
    });

    return list;
  }, [enriched, search, filter, sortBy]);

  const handleToggleBlock = async () => {
    if (!blockTarget) return;
    setActionLoading(true);
    const nextActive = !blockTarget.isActive;
    const res = await toggleTenantStatusAction({
      tenantId: blockTarget.id,
      isActive: nextActive,
      blockUsers: !nextActive,
    });
    setActionLoading(false);

    if (res.success) {
      toast.success(nextActive ? "Tienda reactivada." : "Tienda y accesos bloqueados.");
      setBlockTarget(null);
      await onRefresh();
    } else {
      toast.error(res.message ?? "No se pudo actualizar la tienda.");
    }
  };

  const handleDeleteTenant = async () => {
    if (!deleteTarget) return;
    setActionLoading(true);
    const res = await deleteTenantAction({
      tenantId: deleteTarget.id,
      confirmationSlug: deleteTarget.slug,
    });
    setActionLoading(false);

    if (res.success) {
      toast.success(`Tienda "${deleteTarget.name}" eliminada.`);
      setDeleteTarget(null);
      await onRefresh();
    } else {
      toast.error(res.message ?? "No se pudo eliminar la tienda.");
    }
  };

  const filters: { key: FilterKey; label: string; count: number }[] = [
    { key: "ALL", label: "Todos", count: counts.all },
    { key: "DEMO", label: "Demo", count: counts.demo },
    { key: "PAID", label: "Plan Emprendedor", count: counts.paid },
    { key: "EXPIRING", label: "Por vencer", count: counts.expiring },
    { key: "EXPIRED", label: "Vencidos", count: counts.expired },
    { key: "BLOCKED", label: "Bloqueados", count: counts.blocked },
  ];

  return (
    <div className={styles.root}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <h1 className={styles.title}>Clientes</h1>
          <p className={styles.subtitle}>
            Tiendas en periodo demo, suscripciones activas y control de acceso.
          </p>
        </div>

        <Button variant="primary" size="md" icon={<Plus size={16} />} onClick={onCreateClient}>
          Nuevo cliente
        </Button>
      </div>

      <div className={styles.toolbar}>
        <div className={styles.searchAndSortRow}>
          <div className={styles.searchWrap}>
            <Search size={16} className={styles.searchIcon} />
            <input
              type="text"
              className={styles.searchInput}
              placeholder="Buscar por negocio, slug, correo o ciudad..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                type="button"
                className={styles.clearBtn}
                onClick={() => setSearch("")}
                aria-label="Limpiar búsqueda"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className={styles.sortRow}>
            <label htmlFor="clients-sort" className={styles.sortLabel}>
              Ordenar:
            </label>
            <select
              id="clients-sort"
              className={styles.sortSelect}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
            >
              <option value="EXPIRY">Próximo vencimiento</option>
              <option value="RECENT">Más recientes</option>
              <option value="NAME">Nombre A-Z</option>
            </select>
          </div>
        </div>

        <div className={styles.filtersRow}>
          {filters.map((f) => {
            const active = filter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                className={`${styles.filterPill} ${active ? styles.filterPillActive : ""}`}
                onClick={() => setFilter(f.key)}
              >
                <span>{f.label}</span>
                <span className={styles.filterCount}>{f.count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className={styles.emptyState}>
          <Store size={28} color="#94A3B8" />
          <strong>Sin resultados</strong>
          <span>Ajusta el filtro o crea un nuevo cliente.</span>
        </div>
      ) : (
        <>
          <div className={styles.tableCard}>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Negocio</th>
                    <th>Plan</th>
                    <th>Vigencia</th>
                    <th>Productos</th>
                    <th>Estado</th>
                    <th style={{ textAlign: "right" }}>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(({ tenant, isDemo }) => {
                    const isBlocked = !tenant.isActive;
                    const endDate = tenant.subscription?.currentPeriodEnd
                      ? SHORT_DATE_FMT.format(new Date(tenant.subscription.currentPeriodEnd))
                      : "Sin fecha";

                    return (
                      <tr
                        key={tenant.id}
                        className={`${styles.tableRow} ${isBlocked ? styles.rowBlocked : ""}`}
                      >
                        <td>
                          <div className={styles.businessCell}>
                            <button
                              type="button"
                              className={styles.businessNameBtn}
                              onClick={() => onOpenDetail(tenant)}
                            >
                              {tenant.name}
                            </button>
                            <div className={styles.businessMeta}>
                              <span className={styles.slugBadge}>/{tenant.slug}</span>
                              {tenant.city && <span>· {tenant.city}</span>}
                            </div>
                            {tenant.ownerUser && (
                              <span className={styles.ownerSub}>{tenant.ownerUser.email}</span>
                            )}
                          </div>
                        </td>

                        <td>
                          <span
                            className={`${styles.planBadge} ${
                              isDemo ? styles.planDemo : styles.planPaid
                            }`}
                          >
                            {isDemo ? "Demo" : "Plan Emprendedor"}
                          </span>
                        </td>

                        <td>
                          <div className={styles.validityCell}>
                            <SubscriptionTimeBadge
                              start={tenant.subscription?.currentPeriodStart}
                              end={tenant.subscription?.currentPeriodEnd}
                              status={!tenant.isActive ? "SUSPENDED" : tenant.subscription?.status}
                              planKey={tenant.subscription?.plan.key}
                              showProgress={false}
                            />
                            <span className={styles.endDateText}>Vence {endDate}</span>
                          </div>
                        </td>

                        <td className={styles.numCell}>{tenant.productsCount}</td>

                        <td>
                          <span
                            className={`${styles.statusPill} ${
                              isBlocked ? styles.statusBlocked : styles.statusActive
                            }`}
                          >
                            {isBlocked ? "Bloqueada" : "Activa"}
                          </span>
                        </td>

                        <td>
                          <div className={styles.actionsCell}>
                            {isDemo ? (
                              <Button
                                variant="primary"
                                size="sm"
                                icon={<ArrowUpRight size={14} />}
                                onClick={() => onConvertDemo(tenant)}
                              >
                                Activar pago
                              </Button>
                            ) : (
                              <Button
                                variant="secondary"
                                size="sm"
                                icon={<CalendarPlus size={14} />}
                                onClick={() => onExtend(tenant)}
                              >
                                + Días
                              </Button>
                            )}

                            <button
                              type="button"
                              className={styles.iconBtn}
                              title="Ver ficha"
                              onClick={() => onOpenDetail(tenant)}
                            >
                              <Eye size={15} />
                            </button>
                            <button
                              type="button"
                              className={styles.iconBtn}
                              title="Ajustar fechas"
                              onClick={() => onEditDates(tenant)}
                            >
                              <CalendarRange size={15} />
                            </button>
                            <button
                              type="button"
                              className={styles.iconBtn}
                              title="Historial de facturación"
                              onClick={() => onViewHistory(tenant)}
                            >
                              <History size={15} />
                            </button>
                            <button
                              type="button"
                              className={styles.iconBtn}
                              title={isBlocked ? "Reactivar tienda" : "Bloquear tienda"}
                              onClick={() => setBlockTarget(tenant)}
                            >
                              {isBlocked ? <Unlock size={15} /> : <Lock size={15} />}
                            </button>
                            <button
                              type="button"
                              className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                              title="Eliminar tienda"
                              onClick={() => setDeleteTarget(tenant)}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className={styles.mobileList}>
            {filtered.map(({ tenant, isDemo }) => {
              const isBlocked = !tenant.isActive;
              return (
                <div key={tenant.id} className={styles.mobileCard}>
                  <div className={styles.mobileHeader}>
                    <div className={styles.businessCell}>
                      <button
                        type="button"
                        className={styles.businessNameBtn}
                        onClick={() => onOpenDetail(tenant)}
                      >
                        {tenant.name}
                      </button>
                      <span className={styles.slugBadge}>/{tenant.slug}</span>
                      {tenant.ownerUser && (
                        <span className={styles.ownerSub}>{tenant.ownerUser.email}</span>
                      )}
                    </div>
                    <span
                      className={`${styles.planBadge} ${isDemo ? styles.planDemo : styles.planPaid}`}
                    >
                      {isDemo ? "Demo" : "Plan Emprendedor"}
                    </span>
                  </div>

                  <div className={styles.mobileStats}>
                    <SubscriptionTimeBadge
                      start={tenant.subscription?.currentPeriodStart}
                      end={tenant.subscription?.currentPeriodEnd}
                      status={!tenant.isActive ? "SUSPENDED" : tenant.subscription?.status}
                      planKey={tenant.subscription?.plan.key}
                      showProgress={false}
                    />
                    <span className={styles.numCell}>{tenant.productsCount} productos</span>
                  </div>

                  <div className={styles.mobileActions}>
                    {isDemo ? (
                      <Button
                        variant="primary"
                        size="sm"
                        icon={<ArrowUpRight size={14} />}
                        onClick={() => onConvertDemo(tenant)}
                      >
                        Activar pago
                      </Button>
                    ) : (
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={<CalendarPlus size={14} />}
                        onClick={() => onExtend(tenant)}
                      >
                        + Días
                      </Button>
                    )}

                    <div className={styles.actionsCell}>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        onClick={() => onOpenDetail(tenant)}
                        aria-label="Ver ficha"
                      >
                        <Eye size={15} />
                      </button>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        onClick={() => setBlockTarget(tenant)}
                        aria-label={isBlocked ? "Reactivar tienda" : "Bloquear tienda"}
                      >
                        {isBlocked ? <Unlock size={15} /> : <Lock size={15} />}
                      </button>
                      <button
                        type="button"
                        className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                        onClick={() => setDeleteTarget(tenant)}
                        aria-label="Eliminar tienda"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {blockTarget && (
        <ConfirmationModal
          isOpen
          onClose={() => !actionLoading && setBlockTarget(null)}
          onConfirm={handleToggleBlock}
          title={blockTarget.isActive ? "Bloquear tienda" : "Reactivar tienda"}
          variant={blockTarget.isActive ? "warning" : "primary"}
          confirmText={blockTarget.isActive ? "Bloquear tienda" : "Reactivar tienda"}
          isLoading={actionLoading}
          message={
            blockTarget.isActive
              ? `¿Bloquear "${blockTarget.name}" y suspender sus usuarios? La tienda pública dejará de responder hasta reactivarla.`
              : `¿Reactivar "${blockTarget.name}" y restaurar su acceso al catálogo y panel?`
          }
        />
      )}

      {deleteTarget && (
        <ConfirmationModal
          isOpen
          onClose={() => !actionLoading && setDeleteTarget(null)}
          onConfirm={handleDeleteTenant}
          title="Eliminar tienda permanentemente"
          variant="danger"
          confirmText="Eliminar tienda"
          isLoading={actionLoading}
          requiredConfirmText={deleteTarget.slug}
          confirmInputLabel={
            <>
              Escribe <code>{deleteTarget.slug}</code> para confirmar:
            </>
          }
          message={`Se eliminarán "${deleteTarget.name}", sus productos, categorías, suscripción, usuarios y tickets asociados. Esta acción es irreversible.`}
        />
      )}
    </div>
  );
}
