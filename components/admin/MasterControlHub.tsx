"use client";

import React, { useState, useTransition, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  LayoutDashboard,
  Clock,
  Store,
  BarChart3,
  LifeBuoy,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  LayoutTemplate,
  Rocket,
  Layers,
  CreditCard,
} from "lucide-react";
import { CommandCenterOverview } from "./overview/CommandCenterOverview";
import { SubscriptionsDashboardClient } from "./subscriptions/SubscriptionsDashboardClient";
import { ClientsCRM } from "./clients/ClientsCRM";
import { ProspectsDirectory } from "./prospects/ProspectsDirectory";
import { TicketsManager } from "./tickets/TicketsManager";
import { MarketResearchBI } from "./market-research/MarketResearchBI";
import { TemplatePreviewsManager } from "./templates/TemplatePreviewsManager";
import { PaymentMethodsManager } from "./payments/PaymentMethodsManager";
import { PlansManager } from "./plans/PlansManager";
import { RestaurantDetailDrawer } from "./clients/RestaurantDetailDrawer";
import {
  CreateClientModal,
  type CreateClientInitialValues,
} from "./clients/CreateClientModal";
import { updateProspectAction } from "@/app/actions/prospects";
import type { ProspectRecord } from "@/lib/repositories/prospect.repository";
import { ExtendSubscriptionModal } from "./subscriptions/ExtendSubscriptionModal";
import { EditDatesModal } from "./subscriptions/EditDatesModal";
import { TenantPermissionsModal } from "./subscriptions/TenantPermissionsModal";
import { ChangePlanModal } from "./subscriptions/ChangePlanModal";
import { AuditHistoryModal } from "./subscriptions/AuditHistoryModal";
import { LinearProgress } from "@/components/ui/LinearProgress";
import { calculateSubscriptionTime } from "@/lib/subscription-utils";
import { logoutAction } from "@/app/actions/settings";
import type { TenantAdminSummary } from "@/lib/repositories/subscription-admin.repository";
import type {
  PlatformGlobalMetrics as GlobalMetricsType,
  UserAccountSummary,
} from "@/lib/repositories/platform-admin.repository";
import type { PlatformMarketReport } from "@/lib/repositories/market-research.repository";
import type { AdminPlanSummary } from "@/lib/plans/plan-validation";
import type { PaymentMethodDefinition } from "@/lib/types/landing";
import styles from "./MasterControlHub.module.css";

interface Props {
  tenants: TenantAdminSummary[];
  accounts: UserAccountSummary[];
  metrics: GlobalMetricsType;
  marketReport: PlatformMarketReport;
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
  marketReport,
  adminEmail = "admin@luma.internal",
  templatePreviewImages = {},
  disabledTemplateIds = [],
  prospects = [],
  plans = [],
  paymentMethods = [],
}: Props) {
  const router = useRouter();

  const [activeSection, setActiveSection] = useState<
    | "overview"
    | "subscriptions"
    | "clients"
    | "prospects"
    | "plans"
    | "tickets"
    | "bi"
    | "templates"
    | "payments"
  >("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  // Modals & Drawer State
  const [selectedTenantForDrawer, setSelectedTenantForDrawer] = useState<TenantAdminSummary | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const [selectedTenantForModal, setSelectedTenantForModal] = useState<TenantAdminSummary | null>(null);
  const [isExtendOpen, setIsExtendOpen] = useState(false);
  const [isDatesOpen, setIsDatesOpen] = useState(false);
  const [isPermissionsOpen, setIsPermissionsOpen] = useState(false);
  const [isChangePlanOpen, setIsChangePlanOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isCreateClientOpen, setIsCreateClientOpen] = useState(false);
  const [createClientInitial, setCreateClientInitial] =
    useState<CreateClientInitialValues | null>(null);

  const handleRefresh = () => {
    router.refresh();
  };

  const handleSwitch = (sec: typeof activeSection) => {
    setMobileMenuOpen(false);
    startTransition(() => {
      setActiveSection(sec);
    });
  };

  // Open Drawer handler
  const handleOpenDetail = (tenant: TenantAdminSummary) => {
    setSelectedTenantForDrawer(tenant);
    setIsDrawerOpen(true);
  };

  const handleOpenDetailById = (tenantId: string) => {
    const found = tenants.find((t) => t.id === tenantId);
    if (found) {
      setSelectedTenantForDrawer(found);
      setIsDrawerOpen(true);
    }
  };

  // Matching benchmark data for drawer
  const benchmarkForDrawer = useMemo(() => {
    if (!selectedTenantForDrawer) return null;
    return (
      marketReport.tenants.find((b) => b.tenantId === selectedTenantForDrawer.id) || null
    );
  }, [selectedTenantForDrawer, marketReport.tenants]);

  // Urgent attention count (subscriptions)
  const attentionCount = useMemo(() => {
    const now = new Date();
    return tenants.filter((t) => {
      if (!t.subscription) return false;
      const calc = calculateSubscriptionTime({
        currentPeriodStart: t.subscription.currentPeriodStart,
        currentPeriodEnd: t.subscription.currentPeriodEnd,
        trialEndsAt: t.subscription.trialEndsAt,
        status: t.subscription.status,
        planKey: t.subscription.plan.key,
        referenceDate: now,
      });
      return (
        calc.urgencyStatus === "EXPIRING_SOON" ||
        calc.urgencyStatus === "GRACE_PERIOD" ||
        calc.urgencyStatus === "EXPIRED" ||
        calc.urgencyStatus === "CANCELLED"
      );
    }).length;
  }, [tenants]);

  // Open tickets count
  const { openTicketsCount, totalTicketsCount } = useMemo(() => {
    let openCount = 0;
    let totalCount = 0;
    tenants.forEach((t) => {
      t.supportTickets?.forEach((st) => {
        totalCount++;
        if (st.status === "OPEN" || st.status === "IN_PROGRESS") {
          openCount++;
        }
      });
    });
    return { openTicketsCount: openCount, totalTicketsCount: totalCount };
  }, [tenants]);

  return (
    <div className={styles.hubContainer}>
      {isPending && <LinearProgress size="sm" className={styles.hubProgressBar} />}

      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className={styles.drawerBackdrop}
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Modern Left Sidebar */}
      <aside
        className={`${styles.sidebar} ${
          mobileMenuOpen ? styles["sidebar--mobileOpen"] : ""
        }`}
      >
        {/* Sidebar Header */}
        <div className={styles.sidebarHeader}>
          <div className={styles.brandIcon}>
            <ShieldCheck size={20} />
          </div>
          <div className={styles.brandDetails}>
            <div className={styles.brandTitleRow}>
              <span className={styles.brandTitle}>Luma Core</span>
              <span className={styles.routeTag}>/a/g/s</span>
            </div>
            <span className={styles.adminBadge}>SUPERADMIN</span>
          </div>
        </div>

        {/* Sidebar Navigation */}
        <nav className={styles.sidebarNav}>
          <div className={styles.navSectionLabel}>Módulos de Control</div>

          {/* 1. Centro de Control */}
          <button
            type="button"
            className={`${styles.navItem} ${
              activeSection === "overview" ? styles["navItem--active"] : ""
            }`}
            onClick={() => handleSwitch("overview")}
          >
            <div className={styles.navItemInner}>
              <LayoutDashboard size={18} />
              <span className={styles.navItemText}>Centro de Control</span>
            </div>
          </button>

          {/* 2. Suscripciones y Vigencias */}
          <button
            type="button"
            className={`${styles.navItem} ${
              activeSection === "subscriptions" ? styles["navItem--active"] : ""
            }`}
            onClick={() => handleSwitch("subscriptions")}
          >
            <div className={styles.navItemInner}>
              <Clock size={18} />
              <span className={styles.navItemText}>Suscripciones & Vigencias</span>
            </div>
            {attentionCount > 0 ? (
              <span
                className={`${styles.counterBadge} ${styles["counterBadge--alert"]}`}
                title={`${attentionCount} requieren atención`}
              >
                {attentionCount}
              </span>
            ) : (
              <span className={styles.counterBadge}>{tenants.length}</span>
            )}
          </button>

          {/* 3. Clientes y Cuentas */}
          <button
            type="button"
            className={`${styles.navItem} ${
              activeSection === "clients" ? styles["navItem--active"] : ""
            }`}
            onClick={() => handleSwitch("clients")}
          >
            <div className={styles.navItemInner}>
              <Store size={18} />
              <span className={styles.navItemText}>Clientes & Cuentas</span>
            </div>
            <span className={styles.counterBadge}>{tenants.length}</span>
          </button>

          {/* 3b. Pilotos & Prospectos */}
          <button
            type="button"
            className={`${styles.navItem} ${
              activeSection === "prospects" ? styles["navItem--active"] : ""
            }`}
            onClick={() => handleSwitch("prospects")}
          >
            <div className={styles.navItemInner}>
              <Rocket size={18} />
              <span className={styles.navItemText}>Pilotos & Prospectos</span>
            </div>
            <span className={styles.counterBadge}>{prospects.length}</span>
          </button>

          {/* 3c. Gestor de Planes */}
          <button
            type="button"
            className={`${styles.navItem} ${
              activeSection === "plans" ? styles["navItem--active"] : ""
            }`}
            onClick={() => handleSwitch("plans")}
          >
            <div className={styles.navItemInner}>
              <Layers size={18} />
              <span className={styles.navItemText}>Gestor de Planes</span>
            </div>
            <span className={styles.counterBadge}>
              {plans.filter((p) => p.isActive).length}
            </span>
          </button>

          {/* 4. Gestor de Tickets & Novedades */}
          <button
            type="button"
            className={`${styles.navItem} ${
              activeSection === "tickets" ? styles["navItem--active"] : ""
            }`}
            onClick={() => handleSwitch("tickets")}
          >
            <div className={styles.navItemInner}>
              <LifeBuoy size={18} />
              <span className={styles.navItemText}>Gestor de Tickets</span>
            </div>
            {openTicketsCount > 0 ? (
              <span
                className={`${styles.counterBadge} ${styles["counterBadge--warning"]}`}
                title={`${openTicketsCount} tickets abiertos o en atención`}
              >
                {openTicketsCount}
              </span>
            ) : (
              <span className={styles.counterBadge}>{totalTicketsCount}</span>
            )}
          </button>

          {/* 5. Analítica & Benchmarking (BI) */}
          <button
            type="button"
            className={`${styles.navItem} ${
              activeSection === "bi" ? styles["navItem--active"] : ""
            }`}
            onClick={() => handleSwitch("bi")}
          >
            <div className={styles.navItemInner}>
              <BarChart3 size={18} />
              <span className={styles.navItemText}>Analítica & BI</span>
            </div>
          </button>

          {/* 6. Plantillas & Muestras */}
          <button
            type="button"
            className={`${styles.navItem} ${
              activeSection === "templates" ? styles["navItem--active"] : ""
            }`}
            onClick={() => handleSwitch("templates")}
          >
            <div className={styles.navItemInner}>
              <LayoutTemplate size={18} />
              <span className={styles.navItemText}>Plantillas</span>
            </div>
          </button>

          {/* 7. Medios de Pago */}
          <button
            type="button"
            className={`${styles.navItem} ${
              activeSection === "payments" ? styles["navItem--active"] : ""
            }`}
            onClick={() => handleSwitch("payments")}
          >
            <div className={styles.navItemInner}>
              <CreditCard size={18} />
              <span className={styles.navItemText}>Medios de Pago</span>
            </div>
            <span className={styles.counterBadge}>
              {paymentMethods.filter((m) => m.isActive !== false).length}
            </span>
          </button>
        </nav>

        {/* Sidebar Footer */}
        <div className={styles.sidebarFooter}>
          {/* User info */}
          <div className={styles.userInfoCard}>
            <div className={styles.userAvatar}>
              <ShieldCheck size={16} />
            </div>
            <div className={styles.userDetails}>
              <span className={styles.userEmail} title={adminEmail}>
                {adminEmail}
              </span>
              <span className={styles.userRole}>Super Administrador</span>
            </div>
          </div>

          {/* Footer Actions: Ir al Panel & Cerrar Sesión */}
          <div className={styles.footerActions}>
            <Link href="/dashboard/inicio" className={styles.restaurantLink}>
              <Store size={15} />
              <span>Ir al Panel</span>
            </Link>

            <form action={logoutAction} className={styles.logoutForm}>
              <button type="submit" className={styles.logoutBtn}>
                <LogOut size={15} />
                <span>Cerrar Sesión</span>
              </button>
            </form>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className={styles.mainArea}>
        {/* Mobile Header Bar */}
        <div className={styles.mobileHeader}>
          <div className={styles.mobileBrand}>
            <ShieldCheck size={18} color="#2563EB" />
            <span>Luma Core</span>
            <span className={styles.routeTag}>/a/g/s</span>
          </div>
          <button
            type="button"
            className={styles.mobileToggleBtn}
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>

        {/* Dynamic Section Content */}
        <div className={styles.mainContentWrapper}>
          {activeSection === "overview" && (
            <CommandCenterOverview
              tenants={tenants}
              metrics={metrics}
              plans={plans}
              onNavigate={(sec) => handleSwitch(sec)}
              onExtend={(t) => {
                setSelectedTenantForModal(t);
                setIsExtendOpen(true);
              }}
              onEditDates={(t) => {
                setSelectedTenantForModal(t);
                setIsDatesOpen(true);
              }}
              onOpenDetail={handleOpenDetail}
            />
          )}

          {activeSection === "subscriptions" && (
            <SubscriptionsDashboardClient
              tenants={tenants}
              plans={plans}
              onOpenDetail={handleOpenDetail}
            />
          )}

          {activeSection === "clients" && (
            <ClientsCRM
              tenants={tenants}
              accounts={accounts}
              marketReport={marketReport}
              onOpenDetail={handleOpenDetail}
              onCreateClient={() => {
                setCreateClientInitial(null);
                setIsCreateClientOpen(true);
              }}
              onExtend={(t) => {
                setSelectedTenantForModal(t);
                setIsExtendOpen(true);
              }}
              onEditDates={(t) => {
                setSelectedTenantForModal(t);
                setIsDatesOpen(true);
              }}
            />
          )}

          {activeSection === "prospects" && (
            <ProspectsDirectory
              prospects={prospects}
              onConvertToClient={(initial) => {
                setCreateClientInitial(initial);
                setIsCreateClientOpen(true);
              }}
            />
          )}

          {activeSection === "plans" && <PlansManager plans={plans} />}

          {activeSection === "tickets" && (
            <TicketsManager
              tenants={tenants}
              onOpenDetail={handleOpenDetail}
            />
          )}

          {activeSection === "bi" && (
            <MarketResearchBI
              report={marketReport}
              plans={plans}
              onOpenDetail={handleOpenDetailById}
            />
          )}

          {activeSection === "templates" && (
            <TemplatePreviewsManager
              initialPreviewImages={templatePreviewImages}
              initialDisabledIds={disabledTemplateIds}
            />
          )}

          {activeSection === "payments" && (
            <PaymentMethodsManager initialMethods={paymentMethods} />
          )}
        </div>
      </main>

      {/* Ficha Integral de la Tienda (Drawer) */}
      <RestaurantDetailDrawer
        tenant={selectedTenantForDrawer}
        benchmark={benchmarkForDrawer}
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        onExtend={(t) => {
          setSelectedTenantForModal(t);
          setIsExtendOpen(true);
        }}
        onEditDates={(t) => {
          setSelectedTenantForModal(t);
          setIsDatesOpen(true);
        }}
        onPermissions={(t) => {
          setSelectedTenantForModal(t);
          setIsPermissionsOpen(true);
        }}
        onChangePlan={(t) => {
          setSelectedTenantForModal(t);
          setIsChangePlanOpen(true);
        }}
        onViewHistory={(t) => {
          setSelectedTenantForModal(t);
          setIsHistoryOpen(true);
        }}
      />

      {/* Shared Action Modals */}
      <ExtendSubscriptionModal
        tenant={selectedTenantForModal}
        isOpen={isExtendOpen}
        onClose={() => setIsExtendOpen(false)}
        onSuccess={handleRefresh}
      />

      <EditDatesModal
        tenant={selectedTenantForModal}
        isOpen={isDatesOpen}
        onClose={() => setIsDatesOpen(false)}
        onSuccess={handleRefresh}
      />

      <TenantPermissionsModal
        tenant={selectedTenantForModal}
        isOpen={isPermissionsOpen}
        onClose={() => setIsPermissionsOpen(false)}
        onSuccess={handleRefresh}
      />

      <ChangePlanModal
        tenant={selectedTenantForModal}
        plans={plans}
        isOpen={isChangePlanOpen}
        onClose={() => setIsChangePlanOpen(false)}
        onSuccess={handleRefresh}
      />

      <AuditHistoryModal
        tenant={selectedTenantForModal}
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
      />

      <CreateClientModal
        isOpen={isCreateClientOpen}
        initialValues={createClientInitial}
        disabledTemplateIds={disabledTemplateIds}
        plans={plans}
        onGoToPlans={() => {
          setIsCreateClientOpen(false);
          setCreateClientInitial(null);
          handleSwitch("plans");
        }}
        onClose={() => {
          setIsCreateClientOpen(false);
          setCreateClientInitial(null);
        }}
        onSuccess={async (created) => {
          if (created?.prospectId) {
            await updateProspectAction({
              id: created.prospectId,
              status: "CONVERTED",
              convertedTenantId: created.tenantId,
            });
          }
          handleRefresh();
        }}
      />
    </div>
  );
}
