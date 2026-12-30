"use client";

import React, { useState, useEffect, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  X,
  ExternalLink,
  Store,
  Clock,
  History,
  Mail,
  MapPin,
  LifeBuoy,
  Plus,
  Ban,
  RotateCcw,
  Trash2,
  UserPlus,
  KeyRound,
  CheckCircle2,
  CreditCard,
  Calendar,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ConfirmationModal } from "@/components/ui/ConfirmationModal";
import { SubscriptionTimeBadge } from "../subscriptions/SubscriptionTimeBadge";
import { ChangePasswordModal } from "../accounts/ChangePasswordModal";
import { CreateAccountModal } from "../accounts/CreateAccountModal";
import {
  formatDateShort,
  formatDateTime,
  formatCurrencyCOP,
} from "@/lib/subscription-utils";
import type {
  TenantAdminSummary,
  TenantUserSummary,
} from "@/lib/repositories/subscription-admin.repository";
import type { UserAccountSummary } from "@/lib/repositories/platform-admin.repository";
import {
  createSupportTicketAction,
  updateSupportTicketStatusAction,
} from "@/app/actions/support-tickets";
import {
  deleteTenantAction,
  toggleTenantStatusAction,
} from "@/app/actions/admin-subscriptions";
import {
  deleteUserAction,
  toggleUserBlockedAction,
} from "@/app/actions/platform-admin-accounts";
import { toast } from "sonner";
import { TenantModulesCard } from "./TenantModulesCard";
import { TenantWhatsAppCard } from "./TenantWhatsAppCard";
import { TenantRolesCard } from "./TenantRolesCard";
import styles from "./ClientDetailDrawer.module.css";

interface Props {
  tenant: TenantAdminSummary | null;
  currentAdminId?: string;
  isOpen: boolean;
  onClose: () => void;
  onConvertDemo: (tenant: TenantAdminSummary) => void;
  onExtend: (tenant: TenantAdminSummary) => void;
  onEditDates: (tenant: TenantAdminSummary) => void;
  onViewHistory: (tenant: TenantAdminSummary) => void;
  onRefresh: () => void;
}

export function ClientDetailDrawer({
  tenant,
  currentAdminId,
  isOpen,
  onClose,
  onConvertDemo,
  onExtend,
  onEditDates,
  onViewHistory,
  onRefresh,
}: Props) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"summary" | "users" | "activity">("summary");
  const [isPending, startTransition] = useTransition();

  // Ticket creation
  const [tickets, setTickets] = useState(tenant?.supportTickets || []);
  const [isAddingTicket, setIsAddingTicket] = useState(false);
  const [ticketTitle, setTicketTitle] = useState("");
  const [ticketDescription, setTicketDescription] = useState("");
  const [isSubmittingTicket, setIsSubmittingTicket] = useState(false);

  // Store block / delete confirmations
  const [confirmBlockTenant, setConfirmBlockTenant] = useState(false);
  const [confirmDeleteTenant, setConfirmDeleteTenant] = useState(false);

  // User modals & confirmations
  const [isCreateUserOpen, setIsCreateUserOpen] = useState(false);
  const [passwordUser, setPasswordUser] = useState<UserAccountSummary | null>(null);
  const [userToBlock, setUserToBlock] = useState<TenantUserSummary | null>(null);
  const [userToDelete, setUserToDelete] = useState<TenantUserSummary | null>(null);

  useEffect(() => {
    if (tenant?.supportTickets) {
      setTickets(tenant.supportTickets);
    }
  }, [tenant]);

  if (!isOpen || !tenant) return null;

  const sub = tenant.subscription;
  const plan = sub?.plan;
  const isDemo = plan?.key === "DEMO";
  const openTicketsCount = tickets.filter(
    (t) => t.status === "OPEN" || t.status === "IN_PROGRESS"
  ).length;

  const toUserSummary = (u: TenantUserSummary): UserAccountSummary => ({
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    isBlocked: u.isBlocked,
    blockedAt: u.blockedAt,
    blockedReason: u.blockedReason,
    createdAt: u.createdAt,
    lastLoginAt: u.lastLoginAt,
    isSoleTenantUser: tenant.users.length <= 1,
    tenant: {
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      isActive: tenant.isActive,
      planKey: plan?.key ?? "EMPRENDEDOR",
      planLabel: plan?.label ?? "Plan Emprendedor",
    },
  });

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketTitle.trim() || !ticketDescription.trim()) return;
    setIsSubmittingTicket(true);
    const res = await createSupportTicketAction({
      tenantId: tenant.id,
      title: ticketTitle.trim(),
      description: ticketDescription.trim(),
      category: "GENERAL",
      priority: "MEDIUM",
    });
    setIsSubmittingTicket(false);

    if (res.success && res.data) {
      toast.success("Ticket registrado");
      setTickets([res.data, ...tickets]);
      setIsAddingTicket(false);
      setTicketTitle("");
      setTicketDescription("");
      router.refresh();
    } else {
      toast.error(res.message);
    }
  };

  const handleTicketStatusChange = async (ticketId: string, nextStatus: string) => {
    const res = await updateSupportTicketStatusAction({
      id: ticketId,
      status: nextStatus as "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED",
    });
    if (res.success) {
      toast.success("Estado actualizado");
      setTickets((prev) =>
        prev.map((t) => (t.id === ticketId ? { ...t, status: nextStatus } : t))
      );
      router.refresh();
    } else {
      toast.error(res.message);
    }
  };

  const handleConfirmToggleTenant = () => {
    startTransition(async () => {
      const res = await toggleTenantStatusAction({
        tenantId: tenant.id,
        isActive: !tenant.isActive,
        blockUsers: tenant.isActive,
      });
      if (res.success) {
        toast.success(res.message);
        setConfirmBlockTenant(false);
        onRefresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const handleConfirmDeleteTenant = () => {
    startTransition(async () => {
      const res = await deleteTenantAction({
        tenantId: tenant.id,
        confirmationSlug: tenant.slug,
      });
      if (res.success) {
        toast.success(res.message);
        setConfirmDeleteTenant(false);
        onClose();
        onRefresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const handleConfirmBlockUser = () => {
    if (!userToBlock) return;
    startTransition(async () => {
      const res = await toggleUserBlockedAction({
        userId: userToBlock.id,
        block: !userToBlock.isBlocked,
      });
      if (res.success) {
        toast.success(res.message);
        setUserToBlock(null);
        onRefresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const handleConfirmDeleteUser = () => {
    if (!userToDelete) return;
    const isSole = tenant.users.length <= 1;
    startTransition(async () => {
      const res = await deleteUserAction({
        userId: userToDelete.id,
        confirmationEmail: userToDelete.email,
        deleteTenantIfSoleUser: isSole,
      });
      if (res.success) {
        toast.success(res.message);
        setUserToDelete(null);
        if (isSole) onClose();
        onRefresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  return (
    <div className={styles.drawerOverlay}>
      <div className={styles.drawerPanel}>
        {/* Header */}
        <div className={styles.drawerHeader}>
          <div className={styles.topRow}>
            <div className={styles.titleGroup}>
              <h2 className={styles.storeName}>{tenant.name}</h2>
              <div className={styles.metaRow}>
                <Link href={`/${tenant.slug}`} target="_blank" className={styles.slugLink}>
                  /{tenant.slug} <ExternalLink size={11} />
                </Link>
                {tenant.city && (
                  <span>
                    <MapPin size={11} style={{ display: "inline", marginRight: 2 }} />
                    {tenant.city}
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              className={styles.closeBtn}
              onClick={onClose}
              aria-label="Cerrar ficha"
            >
              <X size={16} />
            </button>
          </div>

          <div className={styles.statusStrip}>
            <span
              className={`${styles.statusPill} ${
                tenant.isActive ? styles["statusPill--active"] : styles["statusPill--blocked"]
              }`}
            >
              {tenant.isActive ? "Activo" : "Bloqueado"}
            </span>

            {plan && (
              <span className={styles.planPill}>
                {plan.label}
                {(sub?.customPriceCop ?? plan.priceMonthly) > 0
                  ? ` · ${formatCurrencyCOP(sub?.customPriceCop ?? plan.priceMonthly)}/mes`
                  : ""}
                {sub?.customPriceCop != null && sub.customPriceCop !== plan.priceMonthly
                  ? " · Tarifa personalizada"
                  : ""}
              </span>
            )}

            {sub && (
              <SubscriptionTimeBadge
                start={sub.currentPeriodStart}
                end={sub.currentPeriodEnd}
                status={sub.status}
                planKey={plan?.key}
                showProgress={false}
              />
            )}
          </div>
        </div>

        {/* 3 Clean Tabs */}
        <div className={styles.tabsBar}>
          <button
            type="button"
            className={`${styles.tabBtn} ${activeTab === "summary" ? styles["tabBtn--active"] : ""}`}
            onClick={() => setActiveTab("summary")}
          >
            <Store size={14} />
            <span>Resumen</span>
          </button>

          <button
            type="button"
            className={`${styles.tabBtn} ${activeTab === "users" ? styles["tabBtn--active"] : ""}`}
            onClick={() => setActiveTab("users")}
          >
            <Mail size={14} />
            <span>Usuarios ({tenant.users.length})</span>
          </button>

          <button
            type="button"
            className={`${styles.tabBtn} ${activeTab === "activity" ? styles["tabBtn--active"] : ""}`}
            onClick={() => setActiveTab("activity")}
          >
            <History size={14} />
            <span>Historial y soporte</span>
            {openTicketsCount > 0 && <span className={styles.tabBadge}>{openTicketsCount}</span>}
          </button>
        </div>

        <div className={styles.drawerBody}>
          {/* TAB 1: SUMMARY & PLAN */}
          {activeTab === "summary" && (
            <>
              <div className={styles.actionsBar}>
                {isDemo ? (
                  <Button
                    size="sm"
                    variant="primary"
                    icon={<CreditCard size={14} />}
                    onClick={() => onConvertDemo(tenant)}
                  >
                    Activar Plan Emprendedor
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="primary"
                    icon={<Clock size={14} />}
                    onClick={() => onExtend(tenant)}
                  >
                    Agregar días / pago
                  </Button>
                )}

                <Button
                  size="sm"
                  variant="outline"
                  icon={<Calendar size={14} />}
                  onClick={() => onEditDates(tenant)}
                >
                  Ajustar fechas
                </Button>

                <Button
                  size="sm"
                  variant="outline"
                  icon={tenant.isActive ? <Ban size={14} /> : <RotateCcw size={14} />}
                  onClick={() => setConfirmBlockTenant(true)}
                >
                  {tenant.isActive ? "Bloquear tienda" : "Reactivar tienda"}
                </Button>
              </div>

              <div className={styles.grid2}>
                <div className={styles.statBox}>
                  <span className={styles.statLabel}>Inicio</span>
                  <span className={styles.statValue}>
                    {formatDateShort(sub?.currentPeriodStart) || "Sin fecha"}
                  </span>
                </div>

                <div className={styles.statBox}>
                  <span className={styles.statLabel}>Vencimiento</span>
                  <span className={styles.statValue}>
                    {formatDateShort(sub?.currentPeriodEnd) || "Sin límite"}
                  </span>
                </div>

                <div className={styles.statBox}>
                  <span className={styles.statLabel}>Productos</span>
                  <span className={styles.statValue}>{tenant.productsCount}</span>
                </div>

                <div className={styles.statBox}>
                  <span className={styles.statLabel}>WhatsApp</span>
                  <span className={styles.statValue}>
                    {tenant.whatsappNumber || tenant.phone || "Sin configurar"}
                  </span>
                </div>
              </div>

              <div className={styles.sectionCard}>
                <h4 className={styles.sectionTitle}>Datos del negocio</h4>
                <div className={styles.infoRows}>
                  <div>
                    <span>Propietario:</span>{" "}
                    <strong>{tenant.ownerUser?.name || "Sin asignar"}</strong>
                  </div>
                  <div>
                    <span>Correo:</span>{" "}
                    <strong>{tenant.ownerUser?.email || "—"}</strong>
                  </div>
                  <div>
                    <span>Plantilla activa:</span> <strong>{tenant.templateId}</strong>
                  </div>
                  <div>
                    <span>Entregas:</span>{" "}
                    <strong>
                      {[
                        tenant.allowDelivery ? "Domicilio" : null,
                        tenant.allowTakeout ? "Recoger" : null,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "Solo catálogo"}
                    </strong>
                  </div>
                </div>
              </div>

              <TenantModulesCard key={tenant.id} tenantId={tenant.id} />
              <TenantWhatsAppCard key={`whatsapp-${tenant.id}`} tenantId={tenant.id} />

              {tenant.slug !== "luma-platform" && (
                <div className={styles.dangerBox}>
                  <div>
                    <div className={styles.dangerTitle}>Eliminar tienda</div>
                    <div className={styles.dangerDesc}>
                      Borra permanentemente el negocio, su catálogo y sus cuentas asociadas.
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="danger"
                    icon={<Trash2 size={13} />}
                    onClick={() => setConfirmDeleteTenant(true)}
                  >
                    Eliminar
                  </Button>
                </div>
              )}
            </>
          )}

          {/* TAB 2: USERS */}
          {activeTab === "users" && (
            <>
              <div className={styles.sectionHeaderRow}>
                <span className={styles.sectionTitle}>Cuentas con acceso</span>
                <Button
                  size="sm"
                  variant="primary"
                  icon={<UserPlus size={14} />}
                  onClick={() => setIsCreateUserOpen(true)}
                >
                  Agregar usuario
                </Button>
              </div>

              <div className={styles.usersList}>
                {tenant.users.map((u) => {
                  const isSelf = Boolean(currentAdminId && u.id === currentAdminId);
                  return (
                    <div key={u.id} className={styles.userRowCard}>
                      <div className={styles.userRowTop}>
                        <div>
                          <div className={styles.userRowName}>
                            {u.name}{" "}
                            <span className={styles.roleTag}>
                              {u.role === "SUPERADMIN" ? "Super Admin" : "Propietario"}
                            </span>
                            {u.isBlocked && (
                              <span className={styles.blockedTag}>Bloqueado</span>
                            )}
                          </div>
                          <div className={styles.userRowEmail}>{u.email}</div>
                          <div className={styles.userRowMeta}>
                            Último ingreso: {u.lastLoginAt ? formatDateTime(u.lastLoginAt) : "Nunca"}
                          </div>
                        </div>
                      </div>

                      <div className={styles.userRowActions}>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isSelf}
                          icon={u.isBlocked ? <CheckCircle2 size={13} /> : <Ban size={13} />}
                          onClick={() => setUserToBlock(u)}
                        >
                          {u.isBlocked ? "Desbloquear" : "Bloquear"}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          icon={<KeyRound size={13} />}
                          onClick={() => setPasswordUser(toUserSummary(u))}
                        >
                          Clave
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={isSelf}
                          icon={<Trash2 size={13} />}
                          onClick={() => setUserToDelete(u)}
                        >
                          Eliminar
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <TenantRolesCard key={tenant.id} tenantId={tenant.id} />
            </>
          )}

          {/* TAB 3: HISTORY & SUPPORT */}
          {activeTab === "activity" && (
            <>
              <div className={styles.sectionCard}>
                <div className={styles.sectionHeaderRow}>
                  <h4 className={styles.sectionTitle}>Movimientos recientes</h4>
                  <Button size="sm" variant="outline" onClick={() => onViewHistory(tenant)}>
                    Ver completo
                  </Button>
                </div>

                {!sub?.billingEvents || sub.billingEvents.length === 0 ? (
                  <p className={styles.mutedText}>Sin movimientos registrados.</p>
                ) : (
                  <div className={styles.timeline}>
                    {sub.billingEvents.slice(0, 5).map((ev) => (
                      <div key={ev.id} className={styles.timelineItem}>
                        <span className={styles.timelineDate}>{formatDateShort(ev.createdAt)}</span>
                        <div className={styles.timelineContent}>
                          <strong>{ev.note || ev.type}</strong>
                          {ev.amount != null && ev.amount > 0 && (
                            <span className={styles.amountText}>
                              {formatCurrencyCOP(ev.amount)}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className={styles.sectionCard}>
                <div className={styles.sectionHeaderRow}>
                  <h4 className={styles.sectionTitle}>
                    <LifeBuoy size={14} /> Soporte
                  </h4>
                  <Button
                    size="sm"
                    variant="outline"
                    icon={isAddingTicket ? <X size={13} /> : <Plus size={13} />}
                    onClick={() => setIsAddingTicket(!isAddingTicket)}
                  >
                    {isAddingTicket ? "Cancelar" : "Nuevo ticket"}
                  </Button>
                </div>

                {isAddingTicket && (
                  <form onSubmit={handleCreateTicket} className={styles.ticketForm}>
                    <input
                      type="text"
                      className={styles.ticketInput}
                      placeholder="Asunto del ticket"
                      value={ticketTitle}
                      onChange={(e) => setTicketTitle(e.target.value)}
                      required
                    />
                    <textarea
                      className={styles.ticketInput}
                      rows={2}
                      placeholder="Detalle"
                      value={ticketDescription}
                      onChange={(e) => setTicketDescription(e.target.value)}
                      required
                    />
                    <div style={{ display: "flex", justifyContent: "flex-end" }}>
                      <Button type="submit" size="sm" loading={isSubmittingTicket}>
                        Guardar ticket
                      </Button>
                    </div>
                  </form>
                )}

                {tickets.length === 0 ? (
                  <p className={styles.mutedText}>Sin tickets registrados.</p>
                ) : (
                  <div className={styles.ticketsList}>
                    {tickets.map((t) => (
                      <div key={t.id} className={styles.ticketItem}>
                        <div className={styles.ticketTop}>
                          <strong>{t.title}</strong>
                          <select
                            className={styles.statusSelect}
                            value={t.status}
                            onChange={(e) => handleTicketStatusChange(t.id, e.target.value)}
                          >
                            <option value="OPEN">Abierto</option>
                            <option value="IN_PROGRESS">En atención</option>
                            <option value="RESOLVED">Resuelto</option>
                            <option value="CLOSED">Cerrado</option>
                          </select>
                        </div>
                        <p className={styles.ticketDesc}>{t.description}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Modals */}
      <CreateAccountModal
        tenants={[{ id: tenant.id, name: tenant.name, slug: tenant.slug }]}
        defaultTenantId={tenant.id}
        isOpen={isCreateUserOpen}
        onClose={() => setIsCreateUserOpen(false)}
        onSuccess={onRefresh}
      />

      <ChangePasswordModal
        user={passwordUser}
        isOpen={Boolean(passwordUser)}
        onClose={() => setPasswordUser(null)}
        onSuccess={onRefresh}
      />

      <ConfirmationModal
        isOpen={confirmBlockTenant}
        onClose={() => !isPending && setConfirmBlockTenant(false)}
        onConfirm={handleConfirmToggleTenant}
        title={tenant.isActive ? "Bloquear tienda" : "Reactivar tienda"}
        variant={tenant.isActive ? "warning" : "primary"}
        confirmText={tenant.isActive ? "Bloquear tienda" : "Reactivar tienda"}
        isLoading={isPending}
        message={
          tenant.isActive ? (
            <span>
              ¿Bloquear <strong>{tenant.name}</strong>? Su tienda dejará de ser visible y sus
              usuarios serán bloqueados.
            </span>
          ) : (
            <span>
              ¿Reactivar <strong>{tenant.name}</strong> y desbloquear sus usuarios?
            </span>
          )
        }
      />

      <ConfirmationModal
        isOpen={confirmDeleteTenant}
        onClose={() => !isPending && setConfirmDeleteTenant(false)}
        onConfirm={handleConfirmDeleteTenant}
        title="Eliminar tienda"
        variant="danger"
        confirmText="Eliminar permanentemente"
        isLoading={isPending}
        requiredConfirmText={tenant.slug}
        confirmInputLabel={
          <>
            Escribe el slug <code>{tenant.slug}</code> para eliminar
          </>
        }
        message={
          <span>
            Se eliminará <strong>{tenant.name}</strong>, todo su catálogo y sus{" "}
            {tenant.users.length} cuenta(s). Esta acción no se puede deshacer.
          </span>
        }
      />

      <ConfirmationModal
        isOpen={!!userToBlock}
        onClose={() => !isPending && setUserToBlock(null)}
        onConfirm={handleConfirmBlockUser}
        title={userToBlock?.isBlocked ? "Desbloquear usuario" : "Bloquear usuario"}
        variant={userToBlock?.isBlocked ? "primary" : "warning"}
        confirmText={userToBlock?.isBlocked ? "Desbloquear" : "Bloquear"}
        isLoading={isPending}
        message={
          <span>
            {userToBlock?.isBlocked ? "¿Desbloquear acceso a " : "¿Bloquear acceso a "}
            <strong>{userToBlock?.email}</strong>?
          </span>
        }
      />

      <ConfirmationModal
        isOpen={!!userToDelete}
        onClose={() => !isPending && setUserToDelete(null)}
        onConfirm={handleConfirmDeleteUser}
        title="Eliminar usuario"
        variant="danger"
        confirmText={tenant.users.length <= 1 ? "Eliminar usuario y tienda" : "Eliminar usuario"}
        isLoading={isPending}
        requiredConfirmText={userToDelete?.email}
        confirmInputLabel={
          <>
            Escribe <code>{userToDelete?.email}</code> para confirmar
          </>
        }
        message={
          <span>
            Se eliminará la cuenta de <strong>{userToDelete?.name}</strong>.
            {tenant.users.length <= 1 && (
              <> Como es el único usuario, también se eliminará la tienda.</>
            )}
          </span>
        }
      />
    </div>
  );
}
