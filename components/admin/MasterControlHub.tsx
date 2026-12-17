"use client";

import React, { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  LayoutDashboard,
  Store,
  Users,
  Rocket,
  LifeBuoy,
  Sliders,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  ExternalLink,
  Layers,
  LayoutTemplate,
  CreditCard,
} from "lucide-react";
import { CommandCenterOverview } from "./overview/CommandCenterOverview";
import { ClientsCRM } from "./clients/ClientsCRM";
import { AccountsTable } from "./accounts/AccountsTable";
import { ProspectsDirectory } from "./prospects/ProspectsDirectory";
import { TicketsManager } from "./tickets/TicketsManager";
import { PlansManager } from "./plans/PlansManager";
import { TemplatePreviewsManager } from "./templates/TemplatePreviewsManager";
import { PaymentMethodsManager } from "./payments/PaymentMethodsManager";
import { ClientDetailDrawer } from "./clients/ClientDetailDrawer";
import {
  CreateClientModal,
  type CreateClientInitialValues,
} from "./clients/CreateClientModal";
import { ActivatePaidPlanModal } from "./subscriptions/ActivatePaidPlanModal";
import { ExtendSubscriptionModal } from "./subscriptions/ExtendSubscriptionModal";
import { EditDatesModal } from "./subscriptions/EditDatesModal";
import { AuditHistoryModal } from "./subscriptions/AuditHistoryModal";
import { LinearProgress } from "@/components/ui/LinearProgress";
import { calculateSubscriptionTime } from "@/lib/subscription-utils";
import { logoutAction } from "@/app/actions/settings";
import { updateProspectAction } from "@/app/actions/prospects";
import type { TenantAdminSummary } from "@/lib/repositories/subscription-admin.repository";
import type {
  PlatformGlobalMetrics,
  UserAccountSummary,
} from "@/lib/repositories/platform-admin.repository";
import type { ProspectRecord } from "@/lib/repositories/prospect.repository";
import type { AdminPlanSummary } from "@/lib/plans/plan-validation";
import type { PaymentMethodDefinition } from "@/lib/types/landing";
import styles from "./MasterControlHub.module.css";

type AdminSection =
  | "overview"
  | "clients"
  | "accounts"
  | "prospects"
  | "tickets"
  | "platform";

type PlatformSubTab = "plans" | "templates" | "payments";

interface Props {
  tenants: TenantAdminSummary[];
  accounts: UserAccountSummary[];
  metrics: PlatformGlobalMetrics;
  currentAdminId?: string;
  adminEmail?: string;
  templatePreviewImages?: Record<string, string>;
  disabledTemplateIds?: string[];
  prospects?: ProspectRecord[];
  plans?: AdminPlanSummary[];
  paymentMethods?: PaymentMethodDefinition[];
}

export function MasterControlHub({
  tenants,
  accounts,
  metrics,
  currentAdminId,
  adminEmail = "admin@lumbral.shop",
  templatePreviewImages = {},
  disabledTemplateIds = [],
  prospects = [],
  plans = [],
  paymentMethods = [],
}: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [activeSection, setActiveSection] = useState<AdminSection>("overview");
  const [platformTab, setPlatformTab] = useState<PlatformSubTab>("plans");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [selectedTenantId, setSelectedTenantId] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const [modalTargetTenantId, setModalTargetTenantId] = useState<string | null>(null);
  const [isActivatePaidOpen, setIsActivatePaidOpen] = useState(false);
  const [isExtendOpen, setIsExtendOpen] = useState(false);
  const [isEditDatesOpen, setIsEditDatesOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);

  const [isCreateClientOpen, setIsCreateClientOpen] = useState(false);
  const [createClientInitial, setCreateClientInitial] =
    useState<CreateClientInitialValues | null>(null);

  const selectedDrawerTenant = useMemo(
    () => tenants.find((t) => t.id === selectedTenantId) ?? null,
    [tenants, selectedTenantId]
  );

  const modalTargetTenant = useMemo(
    () => tenants.find((t) => t.id === modalTargetTenantId) ?? null,
    [tenants, modalTargetTenantId]
  );

  const paidPlanPriceMonthly = useMemo(
    () => plans.find((p) => p.key === "EMPRENDEDOR")?.priceMonthly ?? 20000,
    [plans]
  );

  const tenantOptions = useMemo(
    () => tenants.map((t) => ({ id: t.id, name: t.name, slug: t.slug })),
    [tenants]
  );

  const attentionCount = useMemo(() => {
    const now = new Date();
    return tenants.filter((t) => {
      if (!t.isActive) return true;
      if (!t.subscription) return false;
      const calc = calculateSubscriptionTime({
        currentPeriodStart: t.subscription.currentPeriodStart,
        currentPeriodEnd: t.subscription.currentPeriodEnd,
        status: t.subscription.status,
        planKey: t.subscription.plan.key,
        referenceDate: now,
      });
      return (
        calc.urgencyStatus === "EXPIRING_SOON" ||
        calc.urgencyStatus === "GRACE_PERIOD" ||
        calc.urgencyStatus === "EXPIRED" ||
        calc.urgencyStatus === "SUSPENDED"
      );
    }).length;
  }, [tenants]);

  const openTicketsCount = useMemo(() => {
    let count = 0;
    for (const t of tenants) {
      for (const st of t.supportTickets ?? []) {
        if (st.status === "OPEN" || st.status === "IN_PROGRESS") {
          count++;
        }
      }
    }
    return count;
  }, [tenants]);

  const handleRefresh = () => {
    startTransition(() => {
      router.refresh();
    });
  };

  const handleSwitchSection = (section: AdminSection) => {
    setActiveSection(section);
    setMobileMenuOpen(false);
  };

  const handleOpenDetail = (tenant: TenantAdminSummary) => {
    setSelectedTenantId(tenant.id);
    setIsDrawerOpen(true);
  };

  const handleOpenConvertDemo = (tenant: TenantAdminSummary) => {
    setModalTargetTenantId(tenant.id);
    setIsActivatePaidOpen(true);
  };

  const handleOpenExtend = (tenant: TenantAdminSummary) => {
    setModalTargetTenantId(tenant.id);
    setIsExtendOpen(true);
  };

  const handleOpenEditDates = (tenant: TenantAdminSummary) => {
    setModalTargetTenantId(tenant.id);
    setIsEditDatesOpen(true);
  };

  const handleOpenHistory = (tenant: TenantAdminSummary) => {
    setModalTargetTenantId(tenant.id);
    setIsHistoryOpen(true);
  };

  const handleOpenCreateClient = (initial?: CreateClientInitialValues | null) => {
    setCreateClientInitial(initial ?? null);
    setIsCreateClientOpen(true);
  };

  const handleLogout = () => {
    startTransition(async () => {
      await logoutAction();
    });
  };

  const navItems: Array<{
    key: AdminSection;
    label: string;
    icon: React.ReactNode;
    badge?: number;
    badgeNeutral?: boolean;
  }> = [
    { key: "overview", label: "Resumen", icon: <LayoutDashboard size={17} /> },
    {
      key: "clients",
      label: "Clientes",
      icon: <Store size={17} />,
      badge: attentionCount > 0 ? attentionCount : undefined,
    },
    { key: "accounts", label: "Usuarios", icon: <Users size={17} /> },
    {
      key: "prospects",
      label: "Prospectos",
      icon: <Rocket size={17} />,
      badge: prospects.length > 0 ? prospects.length : undefined,
      badgeNeutral: true,
    },
    {
      key: "tickets",
      label: "Soporte",
      icon: <LifeBuoy size={17} />,
      badge: openTicketsCount > 0 ? openTicketsCount : undefined,
    },
    { key: "platform", label: "Plataforma", icon: <Sliders size={17} /> },
  ];

  return (
    <div className={styles.hubContainer}>
      {isPending && <LinearProgress size="sm" className={styles.hubProgressBar} />}

      {mobileMenuOpen && (
        <div
          className={styles.drawerBackdrop}
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`${styles.sidebar} ${
          mobileMenuOpen ? styles.sidebarOpen : ""
        }`}
      >
        <div className={styles.sidebarHeader}>
          <div className={styles.brandMark}>
            <ShieldCheck size={18} />
          </div>
          <div className={styles.brandDetails}>
            <div className={styles.brandTitleRow}>
              <span className={styles.brandTitle}>Lumbral Admin</span>
              <span className={styles.routeTag}>/a/g/s</span>
            </div>
            <span className={styles.adminSub}>SuperAdmin</span>
          </div>
        </div>

        <nav className={styles.sidebarNav} aria-label="Navegación administrativa">
          <div className={styles.navSectionLabel}>Operación</div>
          {navItems.map((item) => {
            const active = activeSection === item.key;
            return (
              <button
                key={item.key}
                type="button"
                className={`${styles.navItem} ${active ? styles.navItemActive : ""}`}
                onClick={() => handleSwitchSection(item.key)}
              >
                <span className={styles.navItemInner}>
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`${styles.navBadge} ${
                      item.badgeNeutral ? styles.navBadgeNeutral : ""
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className={styles.sidebarFooter}>
          <div className={styles.adminIdentity}>
            <span className={styles.adminIdentityLabel}>Sesión activa</span>
            <span className={styles.adminEmail} title={adminEmail}>
              {adminEmail}
            </span>
          </div>

          <Link href="/dashboard/inicio" className={styles.footerLink}>
            <ExternalLink size={15} />
            <span>Ir a mi tienda</span>
          </Link>

          <button
            type="button"
            className={styles.logoutBtn}
            onClick={handleLogout}
            disabled={isPending}
          >
            <LogOut size={15} />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>

      <div className={styles.mainWrapper}>
        <header className={styles.mobileTopBar}>
          <div className={styles.mobileBrand}>
            <ShieldCheck size={18} color="#0B3B2E" />
            <span>Lumbral Admin</span>
          </div>
          <button
            type="button"
            className={styles.menuToggleBtn}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? "Cerrar menú" : "Abrir menú"}
          >
            {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </header>

        <main className={styles.mainContent}>
          {activeSection === "overview" && (
            <CommandCenterOverview
              metrics={metrics}
              tenants={tenants}
              onCreateClient={() => handleOpenCreateClient(null)}
              onNavigate={(tab) => handleSwitchSection(tab)}
              onConvertDemo={handleOpenConvertDemo}
              onExtend={handleOpenExtend}
              onEditDates={handleOpenEditDates}
              onOpenDetail={handleOpenDetail}
            />
          )}

          {activeSection === "clients" && (
            <ClientsCRM
              tenants={tenants}
              onCreateClient={() => handleOpenCreateClient(null)}
              onConvertDemo={handleOpenConvertDemo}
              onExtend={handleOpenExtend}
              onEditDates={handleOpenEditDates}
              onViewHistory={handleOpenHistory}
              onOpenDetail={handleOpenDetail}
              onRefresh={handleRefresh}
            />
          )}

          {activeSection === "accounts" && (
            <AccountsTable
              accounts={accounts}
              tenants={tenantOptions}
              currentAdminId={currentAdminId}
            />
          )}

          {activeSection === "prospects" && (
            <ProspectsDirectory
              prospects={prospects}
              onConvertToClient={(initial) => handleOpenCreateClient(initial)}
            />
          )}

          {activeSection === "tickets" && (
            <TicketsManager
              tenants={tenants}
              onOpenDetail={handleOpenDetail}
            />
          )}

          {activeSection === "platform" && (
            <div className={styles.platformSection}>
              <div className={styles.platformHeader}>
                <div className={styles.platformTitleGroup}>
                  <h1 className={styles.platformTitle}>Plataforma</h1>
                  <p className={styles.platformSub}>
                    Planes comerciales, catálogo de plantillas y medios de pago disponibles.
                  </p>
                </div>

                <div className={styles.subTabBar} role="tablist" aria-label="Configuración de plataforma">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={platformTab === "plans"}
                    className={`${styles.subTabBtn} ${
                      platformTab === "plans" ? styles.subTabBtnActive : ""
                    }`}
                    onClick={() => setPlatformTab("plans")}
                  >
                    <Layers size={15} />
                    <span>Planes</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={platformTab === "templates"}
                    className={`${styles.subTabBtn} ${
                      platformTab === "templates" ? styles.subTabBtnActive : ""
                    }`}
                    onClick={() => setPlatformTab("templates")}
                  >
                    <LayoutTemplate size={15} />
                    <span>Plantillas</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={platformTab === "payments"}
                    className={`${styles.subTabBtn} ${
                      platformTab === "payments" ? styles.subTabBtnActive : ""
                    }`}
                    onClick={() => setPlatformTab("payments")}
                  >
                    <CreditCard size={15} />
                    <span>Medios de pago</span>
                  </button>
                </div>
              </div>

              {platformTab === "plans" && <PlansManager plans={plans} />}
              {platformTab === "templates" && (
                <TemplatePreviewsManager
                  initialPreviewImages={templatePreviewImages}
                  initialDisabledIds={disabledTemplateIds}
                />
              )}
              {platformTab === "payments" && (
                <PaymentMethodsManager initialMethods={paymentMethods} />
              )}
            </div>
          )}
        </main>
      </div>

      <CreateClientModal
        isOpen={isCreateClientOpen}
        onClose={() => {
          setIsCreateClientOpen(false);
          setCreateClientInitial(null);
        }}
        initialValues={createClientInitial}
        disabledTemplateIds={disabledTemplateIds}
        plans={plans}
        onSuccess={async (created) => {
          if (created?.prospectId && created.tenantId) {
            await updateProspectAction({
              id: created.prospectId,
              status: "CONVERTED",
              convertedTenantId: created.tenantId,
            });
          }
          setIsCreateClientOpen(false);
          setCreateClientInitial(null);
          handleRefresh();
        }}
      />

      <ActivatePaidPlanModal
        tenant={modalTargetTenant}
        paidPlanPriceMonthly={paidPlanPriceMonthly}
        isOpen={isActivatePaidOpen}
        onClose={() => setIsActivatePaidOpen(false)}
        onSuccess={() => {
          setIsActivatePaidOpen(false);
          handleRefresh();
        }}
      />

      <ExtendSubscriptionModal
        tenant={modalTargetTenant}
        isOpen={isExtendOpen}
        onClose={() => setIsExtendOpen(false)}
        onSuccess={() => {
          setIsExtendOpen(false);
          handleRefresh();
        }}
      />

      <EditDatesModal
        tenant={modalTargetTenant}
        isOpen={isEditDatesOpen}
        onClose={() => setIsEditDatesOpen(false)}
        onSuccess={() => {
          setIsEditDatesOpen(false);
          handleRefresh();
        }}
      />

      <AuditHistoryModal
        tenant={modalTargetTenant}
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
      />

      <ClientDetailDrawer
        tenant={selectedDrawerTenant}
        currentAdminId={currentAdminId}
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        onConvertDemo={handleOpenConvertDemo}
        onExtend={handleOpenExtend}
        onEditDates={handleOpenEditDates}
        onViewHistory={handleOpenHistory}
        onRefresh={handleRefresh}
      />
    </div>
  );
}
