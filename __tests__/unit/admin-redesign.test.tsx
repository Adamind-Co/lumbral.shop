import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { AttentionQueue } from "@/components/admin/common/AttentionQueue";
import { ClientDetailDrawer } from "@/components/admin/clients/ClientDetailDrawer";
import { ActivatePaidPlanModal } from "@/components/admin/subscriptions/ActivatePaidPlanModal";
import { AccountsTable } from "@/components/admin/accounts/AccountsTable";
import { MasterControlHub } from "@/components/admin/MasterControlHub";
import type { TenantAdminSummary } from "@/lib/repositories/subscription-admin.repository";
import type {
  PlatformGlobalMetrics,
  UserAccountSummary,
} from "@/lib/repositories/platform-admin.repository";

const {
  mockRefresh,
  mockConvertDemoToPaid,
  mockDeleteTenant,
  mockToggleTenantStatus,
  mockToggleUserBlocked,
  mockDeleteUser,
} = vi.hoisted(() => ({
  mockRefresh: vi.fn(),
  mockConvertDemoToPaid: vi.fn(),
  mockDeleteTenant: vi.fn(),
  mockToggleTenantStatus: vi.fn(),
  mockToggleUserBlocked: vi.fn(),
  mockDeleteUser: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: mockRefresh,
  }),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock("@/app/actions/support-tickets", () => ({
  createSupportTicketAction: vi.fn(),
  updateSupportTicketStatusAction: vi.fn(),
  updateSupportTicketNoteAction: vi.fn(),
}));

vi.mock("@/app/actions/settings", () => ({
  logoutAction: vi.fn(),
}));

vi.mock("@/app/actions/admin-subscriptions", () => ({
  convertDemoToPaidAction: (...args: unknown[]) => mockConvertDemoToPaid(...args),
  deleteTenantAction: (...args: unknown[]) => mockDeleteTenant(...args),
  toggleTenantStatusAction: (...args: unknown[]) => mockToggleTenantStatus(...args),
  extendSubscriptionAction: vi.fn(),
  updateSubscriptionDatesAction: vi.fn(),
  getSubscriptionAuditHistoryAction: vi.fn().mockResolvedValue({ success: true, data: [] }),
}));

vi.mock("@/app/actions/platform-admin-accounts", () => ({
  toggleUserBlockedAction: (...args: unknown[]) => mockToggleUserBlocked(...args),
  deleteUserAction: (...args: unknown[]) => mockDeleteUser(...args),
  createUserForTenantAction: vi.fn(),
  createTenantWithOwnerAction: vi.fn(),
  updateUserDetailsAction: vi.fn(),
  changeUserPasswordAction: vi.fn(),
  sendPasswordResetEmailAction: vi.fn(),
}));

function makeTenant(overrides: Partial<TenantAdminSummary> = {}): TenantAdminSummary {
  return {
    id: "tenant-1",
    name: "Casa Botánica",
    slug: "casa-botanica",
    businessCategory: "GENERAL",
    phone: "3001234567",
    address: "Calle 10 # 5-20",
    city: "Medellín",
    isActive: true,
    createdAt: new Date("2026-10-01"),
    onboarding: true,
    allowTakeout: true,
    allowDelivery: true,
    allowWhatsAppOrdering: true,
    whatsappNumber: "3001234567",
    templateId: "vitrina",
    productsCount: 18,
    usersCount: 1,
    subscription: {
      id: "sub-1",
      status: "TRIAL",
      customPriceCop: null,
      currentPeriodStart: new Date("2026-10-17T12:00:00Z"),
      currentPeriodEnd: new Date("2026-10-24T12:00:00Z"), // 2 days from fake Oct 22
      plan: {
        id: "plan-demo",
        key: "DEMO",
        label: "Demo",
        priceMonthly: 0,
        defaultDays: 7,
      },
      billingEvents: [
        {
          id: "ev-1",
          createdAt: new Date("2026-10-17T12:00:00Z"),
          type: "TRIAL_STARTED",
          amount: 0,
          currency: "COP",
          fromPlanKey: null,
          toPlanKey: "DEMO",
          note: "Demo iniciado por 7 días",
          metadata: null,
        },
      ],
    },
    ownerUser: {
      id: "user-owner",
      email: "laura@botanica.co",
      name: "Laura Mejía",
      role: "OWNER",
      isBlocked: false,
      lastLoginAt: new Date("2026-10-21T12:00:00Z"),
    },
    users: [
      {
        id: "user-owner",
        email: "laura@botanica.co",
        name: "Laura Mejía",
        role: "OWNER",
        isBlocked: false,
        blockedAt: null,
        blockedReason: null,
        lastLoginAt: new Date("2026-10-21T12:00:00Z"),
        createdAt: new Date("2026-10-01T12:00:00Z"),
      },
    ],
    supportTickets: [],
    ...overrides,
  };
}

const SAMPLE_METRICS: PlatformGlobalMetrics = {
  totalTenants: 2,
  activeTenants: 2,
  suspendedTenants: 0,
  demoTenants: 1,
  paidTenants: 1,
  expiringSoonCount: 1,
  expiredCount: 0,
  mrrEstimatedCop: 20000,
  collectedThisMonthCop: 20000,
  totalUsers: 2,
  blockedUsers: 0,
  totalProducts: 42,
  openTicketsCount: 0,
  prospectsCount: 1,
};

const SAMPLE_ACCOUNTS: UserAccountSummary[] = [
  {
    id: "user-owner",
    email: "laura@botanica.co",
    name: "Laura Mejía",
    role: "OWNER",
    isBlocked: false,
    blockedAt: null,
    blockedReason: null,
    createdAt: new Date("2026-10-01T12:00:00Z"),
    lastLoginAt: new Date("2026-10-21T12:00:00Z"),
    isSoleTenantUser: true,
    tenant: {
      id: "tenant-1",
      name: "Casa Botánica",
      slug: "casa-botanica",
      isActive: true,
      planKey: "DEMO",
      planLabel: "Demo",
    },
  },
];

describe("Admin Redesign — Two-Plan Flows, Blocking & Typed Confirmation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-10-22T12:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("AttentionQueue shows 'Activar pago' for expiring DEMO and 'Renovar' for expiring EMPRENDEDOR", () => {
    const demoTenant = makeTenant();
    const paidTenant = makeTenant({
      id: "tenant-paid",
      name: "Atelier Norte",
      slug: "atelier-norte",
      subscription: {
        id: "sub-paid",
        status: "ACTIVE",
        customPriceCop: null,
        currentPeriodStart: new Date("2026-09-24T12:00:00Z"),
        currentPeriodEnd: new Date("2026-10-24T12:00:00Z"),
        plan: {
          id: "plan-emp",
          key: "EMPRENDEDOR",
          label: "Plan Emprendedor",
          priceMonthly: 20000,
          defaultDays: 30,
        },
        billingEvents: [],
      },
    });

    const onConvertDemo = vi.fn();
    const onExtend = vi.fn();

    render(
      <AttentionQueue
        tenants={[demoTenant, paidTenant]}
        onConvertDemo={onConvertDemo}
        onExtend={onExtend}
        onEditDates={vi.fn()}
        onOpenDetail={vi.fn()}
      />
    );

    const convertBtn = screen.getByRole("button", { name: /Activar pago/i });
    const renewBtn = screen.getByRole("button", { name: /Renovar/i });

    fireEvent.click(convertBtn);
    expect(onConvertDemo).toHaveBeenCalledWith(demoTenant);

    fireEvent.click(renewBtn);
    expect(onExtend).toHaveBeenCalledWith(paidTenant);
  });

  it("ActivatePaidPlanModal converts DEMO client to Plan Emprendedor for X days", async () => {
    mockConvertDemoToPaid.mockResolvedValueOnce({
      success: true,
      message: "Plan activado",
    });

    const demoTenant = makeTenant();
    const onSuccess = vi.fn();
    const onClose = vi.fn();

    render(
      <ActivatePaidPlanModal
        tenant={demoTenant}
        paidPlanPriceMonthly={20000}
        isOpen
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "60 días" }));
    fireEvent.click(screen.getByRole("button", { name: /Activar Plan Emprendedor/i }));

    await waitFor(() => {
      expect(mockConvertDemoToPaid).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: "tenant-1",
          days: 60,
          amountCop: 40000,
        })
      );
    });
  });

  it("ClientDetailDrawer closes only with its X, not by clicking the backdrop", () => {
    const onClose = vi.fn();
    const { container } = render(
      <ClientDetailDrawer
        tenant={makeTenant()}
        isOpen
        onClose={onClose}
        onConvertDemo={vi.fn()}
        onExtend={vi.fn()}
        onEditDates={vi.fn()}
        onViewHistory={vi.fn()}
        onRefresh={vi.fn()}
      />
    );
    fireEvent.click(container.querySelector('[class*="drawerOverlay"]')!);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cerrar ficha" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("ClientDetailDrawer requires typing exact store slug before deleting tenant", async () => {
    mockDeleteTenant.mockResolvedValueOnce({
      success: true,
      message: "Tienda eliminada",
    });

    const demoTenant = makeTenant();

    render(
      <ClientDetailDrawer
        tenant={demoTenant}
        isOpen
        onClose={vi.fn()}
        onConvertDemo={vi.fn()}
        onExtend={vi.fn()}
        onEditDates={vi.fn()}
        onViewHistory={vi.fn()}
        onRefresh={vi.fn()}
      />
    );

    expect(screen.getByRole("button", { name: /Activar Plan Emprendedor/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Eliminar$/i }));

    const confirmBtn = screen.getByRole("button", { name: /Eliminar permanentemente/i });
    expect(confirmBtn).toBeDisabled();

    const input = screen.getByPlaceholderText("casa-botanica");
    fireEvent.change(input, { target: { value: "wrong-slug" } });
    expect(confirmBtn).toBeDisabled();

    fireEvent.change(input, { target: { value: "casa-botanica" } });
    expect(confirmBtn).not.toBeDisabled();

    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(mockDeleteTenant).toHaveBeenCalledWith({
        tenantId: "tenant-1",
        confirmationSlug: "casa-botanica",
      });
    });
  });

  it("AccountsTable removes Mesero/Cocina roles, supports user blocking, and enforces typed email to delete", async () => {
    mockToggleUserBlocked.mockResolvedValueOnce({
      success: true,
      message: "Usuario bloqueado",
    });
    mockDeleteUser.mockResolvedValueOnce({
      success: true,
      message: "Usuario eliminado",
    });

    const { container } = render(
      <AccountsTable
        accounts={SAMPLE_ACCOUNTS}
        tenants={[{ id: "tenant-1", name: "Casa Botánica", slug: "casa-botanica" }]}
      />
    );

    expect(container.textContent).not.toMatch(/Mesero|Cocina|Gerente/i);

    // Block user flow
    fireEvent.click(screen.getAllByRole("button", { name: /Bloquear laura@botanica\.co/i })[0]);
    const blockConfirmButtons = screen.getAllByRole("button", { name: /^Bloquear$/i });
    fireEvent.click(blockConfirmButtons[blockConfirmButtons.length - 1]);

    await waitFor(() => {
      expect(mockToggleUserBlocked).toHaveBeenCalledWith({
        userId: "user-owner",
        block: true,
      });
    });

    // Typed-email delete flow
    fireEvent.click(screen.getAllByRole("button", { name: /Eliminar laura@botanica\.co/i })[0]);

    const deleteConfirmBtn = screen.getByRole("button", { name: /Eliminar usuario y tienda/i });
    expect(deleteConfirmBtn).toBeDisabled();

    const emailInput = screen.getByPlaceholderText("laura@botanica.co");
    fireEvent.change(emailInput, { target: { value: "laura@botanica.co" } });
    expect(deleteConfirmBtn).not.toBeDisabled();

    fireEvent.click(deleteConfirmBtn);

    await waitFor(() => {
      expect(mockDeleteUser).toHaveBeenCalledWith({
        userId: "user-owner",
        confirmationEmail: "laura@botanica.co",
        deleteTenantIfSoleUser: true,
      });
    });
  });

  it("MasterControlHub renders simplified 6-section Luma Admin without Restro terminology", () => {
    const { container } = render(
      <MasterControlHub
        tenants={[makeTenant()]}
        accounts={SAMPLE_ACCOUNTS}
        metrics={SAMPLE_METRICS}
        adminEmail="superadmin@luma.co"
        plans={[
          {
            id: "plan-demo",
            key: "DEMO",
            label: "Demo",
            description: "Prueba por X días",
            priceMonthly: 0,
            defaultDays: 7,
            sortOrder: 1,
            isActive: true,
            subscriptionsCount: 1,
          },
          {
            id: "plan-emp",
            key: "EMPRENDEDOR",
            label: "Plan Emprendedor",
            description: "Suscripción paga",
            priceMonthly: 20000,
            defaultDays: 30,
            sortOrder: 2,
            isActive: true,
            subscriptionsCount: 1,
          },
        ]}
      />
    );

    expect(screen.getAllByText("Lumbral Admin").length).toBeGreaterThanOrEqual(1);
    const nav = within(screen.getByRole("navigation", { name: /Navegación administrativa/i }));
    expect(nav.getByRole("button", { name: /Resumen/i })).toBeInTheDocument();
    expect(nav.getByRole("button", { name: /Clientes/i })).toBeInTheDocument();
    expect(nav.getByRole("button", { name: /Usuarios/i })).toBeInTheDocument();
    expect(nav.getByRole("button", { name: /Prospectos/i })).toBeInTheDocument();
    expect(nav.getByRole("button", { name: /Soporte/i })).toBeInTheDocument();
    expect(nav.getByRole("button", { name: /Plataforma/i })).toBeInTheDocument();

    expect(container.textContent).not.toMatch(/Mesas|Comandas|Mesero|Cocina|Inteligencia Comercial/i);
  });
});
