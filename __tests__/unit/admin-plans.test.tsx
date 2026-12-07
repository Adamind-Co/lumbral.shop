import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const {
  mockRefresh,
  mockPrismaPlan,
  mockCreatePlanAction,
  mockUpdatePlanAction,
  mockTogglePlanActiveAction,
  mockDeletePlanAction,
  mockCreateTenantWithOwnerAction,
} = vi.hoisted(() => ({
  mockRefresh: vi.fn(),
  mockPrismaPlan: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  mockCreatePlanAction: vi.fn(),
  mockUpdatePlanAction: vi.fn(),
  mockTogglePlanActiveAction: vi.fn(),
  mockDeletePlanAction: vi.fn(),
  mockCreateTenantWithOwnerAction: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: mockRefresh,
    push: vi.fn(),
  }),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    plan: mockPrismaPlan,
  },
}));

vi.mock("@/app/actions/admin-plans", () => ({
  createPlanAdminAction: (...args: unknown[]) => mockCreatePlanAction(...args),
  updatePlanAdminAction: (...args: unknown[]) => mockUpdatePlanAction(...args),
  togglePlanActiveAdminAction: (...args: unknown[]) => mockTogglePlanActiveAction(...args),
  deletePlanAdminAction: (...args: unknown[]) => mockDeletePlanAction(...args),
}));

vi.mock("@/app/actions/platform-admin-accounts", () => ({
  createTenantWithOwnerAction: (...args: unknown[]) =>
    mockCreateTenantWithOwnerAction(...args),
}));

import {
  normalizePlanKey,
  validatePlanInput,
  type AdminPlanSummary,
  type UpsertPlanInput,
} from "@/lib/plans/plan-validation";
import { planRepository } from "@/lib/repositories/plan.repository";
import { PlansManager } from "@/components/admin/plans/PlansManager";
import { CreateClientModal } from "@/components/admin/clients/CreateClientModal";

function makePlanInput(overrides: Partial<UpsertPlanInput> = {}): UpsertPlanInput {
  return {
    key: "PLAN_MENSUAL",
    label: "Plan Mensual",
    tag: "MENSUAL",
    description: "Catálogo con pedidos por WhatsApp",
    priceMonthly: 25000,
    priceYearly: null,
    maxProducts: -1,
    maxStaff: 2,
    maxCatalogs: 1,
    analyticsDays: 30,
    hasAI: false,
    hasInventory: false,
    hasMultiLanguage: false,
    hasExportPDF: false,
    hasExportExcel: false,
    hasCustomBranding: true,
    hasWhatsApp: true,
    hasPrioritySupport: false,
    sortOrder: 0,
    isActive: true,
    ...overrides,
  };
}

function makeDbPlanRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "plan-1",
    key: "CATALOGO_MENSUAL",
    label: "Catálogo Mensual",
    tag: "MENSUAL",
    description: "Plan completo mensual",
    priceMonthly: 25000,
    priceYearly: null,
    maxProducts: -1,
    maxStaff: 2,
    maxCatalogs: 1,
    analyticsDays: 30,
    hasAI: false,
    hasInventory: false,
    hasMultiLanguage: false,
    hasExportPDF: false,
    hasExportExcel: false,
    hasCustomBranding: true,
    hasWhatsApp: true,
    hasPrioritySupport: false,
    sortOrder: 0,
    isActive: true,
    _count: { subscriptions: 0 },
    ...overrides,
  };
}

function makeAdminPlan(overrides: Partial<AdminPlanSummary> = {}): AdminPlanSummary {
  return {
    id: "plan-1",
    key: "CATALOGO_MENSUAL",
    label: "Catálogo Mensual",
    tag: "MENSUAL",
    description: "Plan mensual real de BD",
    priceMonthly: 25000,
    priceYearly: null,
    maxTables: 0,
    maxMenuItems: -1,
    maxProducts: -1,
    maxStaff: 2,
    maxMenus: 1,
    maxCatalogs: 1,
    analyticsDays: 30,
    hasAI: false,
    hasInventory: false,
    hasMultiLanguage: false,
    hasExportPDF: false,
    hasExportExcel: false,
    hasCustomBranding: true,
    hasWhatsApp: true,
    hasPrioritySupport: false,
    sortOrder: 0,
    isActive: true,
    subscriptionsCount: 0,
    ...overrides,
  };
}

describe("plan-validation helpers", () => {
  it("normalizes diacritics, spaces, and punctuation into uppercase key", () => {
    expect(normalizePlanKey("Catálogo Básico 2026!")).toBe("CATALOGO_BASICO_2026");
    expect(normalizePlanKey("  ___plan   pro  ")).toBe("PLAN_PRO");
  });

  it("validates price, key, and -1 vs positive integer resource limits", () => {
    const valid = validatePlanInput(
      makePlanInput({
        key: "plan_piloto",
        tag: "",
        maxProducts: -1,
        maxCatalogs: 3,
      })
    );
    expect(valid.key).toBe("PLAN_PILOTO");
    expect(valid.tag).toBe("ESTÁNDAR");
    expect(valid.maxProducts).toBe(-1);
    expect(valid.maxCatalogs).toBe(3);

    expect(() => validatePlanInput(makePlanInput({ priceMonthly: -100 }))).toThrow();
    expect(() => validatePlanInput(makePlanInput({ key: "A" }))).toThrow();
    expect(() => validatePlanInput(makePlanInput({ maxProducts: 0 }))).toThrow();
    expect(() => validatePlanInput(makePlanInput({ maxStaff: -2 }))).toThrow();
  });
});

describe("planRepository CRUD rules", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates a plan and rejects duplicate keys", async () => {
    mockPrismaPlan.findUnique.mockResolvedValueOnce(null);
    mockPrismaPlan.create.mockResolvedValueOnce(makeDbPlanRow({ key: "PLAN_MENSUAL" }));

    const created = await planRepository.createPlan(makePlanInput());
    expect(created.key).toBe("PLAN_MENSUAL");
    expect(mockPrismaPlan.create).toHaveBeenCalledTimes(1);

    mockPrismaPlan.findUnique.mockResolvedValueOnce({ id: "existing-id" });
    await expect(planRepository.createPlan(makePlanInput())).rejects.toThrow(
      /Ya existe un plan con el código/
    );
  });

  it("blocks changing key when plan already has subscribers, and updates when valid", async () => {
    mockPrismaPlan.findUnique.mockResolvedValueOnce(
      makeDbPlanRow({ key: "PLAN_VIEJO", _count: { subscriptions: 2 } })
    );

    await expect(
      planRepository.updatePlan("plan-1", makePlanInput({ key: "PLAN_NUEVO" }))
    ).rejects.toThrow(/No se puede modificar el código único/);

    mockPrismaPlan.findUnique.mockResolvedValueOnce(
      makeDbPlanRow({ key: "PLAN_MENSUAL", _count: { subscriptions: 2 } })
    );
    mockPrismaPlan.update.mockResolvedValueOnce(
      makeDbPlanRow({ key: "PLAN_MENSUAL", label: "Mensual Editado", _count: { subscriptions: 2 } })
    );

    const updated = await planRepository.updatePlan(
      "plan-1",
      makePlanInput({ key: "PLAN_MENSUAL", label: "Mensual Editado" })
    );
    expect(updated.label).toBe("Mensual Editado");
  });

  it("blocks deleting a plan with active subscribers and deletes when unused", async () => {
    mockPrismaPlan.findUnique.mockResolvedValueOnce(
      makeDbPlanRow({ label: "Plan Ocupado", _count: { subscriptions: 3 } })
    );

    await expect(planRepository.deletePlan("plan-1")).rejects.toThrow(/3 cliente/);
    expect(mockPrismaPlan.delete).not.toHaveBeenCalled();

    mockPrismaPlan.findUnique.mockResolvedValueOnce(
      makeDbPlanRow({ _count: { subscriptions: 0 } })
    );
    mockPrismaPlan.delete.mockResolvedValueOnce(makeDbPlanRow());

    await planRepository.deletePlan("plan-1");
    expect(mockPrismaPlan.delete).toHaveBeenCalledWith({ where: { id: "plan-1" } });
  });
});

describe("PlansManager component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows honest empty state without invented plans when DB has 0 plans", () => {
    render(<PlansManager plans={[]} />);

    expect(
      screen.getByText("No hay planes registrados en la base de datos")
    ).toBeInTheDocument();
    expect(screen.queryByText("Lumbral Emprendedor")).not.toBeInTheDocument();
    expect(screen.queryByText("Negocio Pro")).not.toBeInTheDocument();
  });

  it("renders DB plans and creates a new plan with auto-generated key", async () => {
    mockCreatePlanAction.mockResolvedValueOnce({
      success: true,
      message: 'Plan "Boutique Floristería" (BOUTIQUE_FLORISTERIA) creado correctamente',
    });

    render(<PlansManager plans={[makeAdminPlan()]} />);
    expect(screen.getByText("Catálogo Mensual")).toBeInTheDocument();
    expect(screen.getByText("CATALOGO_MENSUAL")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Nuevo Plan/i }));

    const labelInput = screen.getByLabelText("Nombre visible *");
    fireEvent.change(labelInput, { target: { value: "Boutique Floristería" } });

    const keyInput = screen.getByLabelText("Código único (BD) *") as HTMLInputElement;
    expect(keyInput.value).toBe("BOUTIQUE_FLORISTERIA");

    const priceInput = screen.getByLabelText("Tarifa mensual (COP) *");
    fireEvent.change(priceInput, { target: { value: "35000" } });

    fireEvent.click(screen.getByRole("button", { name: "Crear Plan" }));

    await waitFor(() => {
      expect(mockCreatePlanAction).toHaveBeenCalledWith(
        expect.objectContaining({
          label: "Boutique Floristería",
          key: "BOUTIQUE_FLORISTERIA",
          priceMonthly: 35000,
        })
      );
    });
  });
});

describe("CreateClientModal driven exclusively by DB plans", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows warning, invents zero plans, and disables submit when there are no active plans", () => {
    const inactiveOnly = makeAdminPlan({ id: "p-off", key: "INACTIVO", label: "Plan Viejo", isActive: false });
    const onGoToPlans = vi.fn();

    render(
      <CreateClientModal
        isOpen={true}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
        plans={[inactiveOnly]}
        onGoToPlans={onGoToPlans}
      />
    );

    expect(screen.getByText(/No hay planes activos en la base de datos/i)).toBeInTheDocument();
    expect(screen.queryByText(/Lumbral Emprendedor/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Negocio Pro/i)).not.toBeInTheDocument();

    const submitBtn = screen.getByRole("button", { name: /Crear Cliente y Activar/i });
    expect(submitBtn).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: /Ir al Gestor de Planes/i }));
    expect(onGoToPlans).toHaveBeenCalledTimes(1);
  });

  it("lists only active DB plans, syncs payment on plan change, and submits real planKey & cycleDays", async () => {
    mockCreateTenantWithOwnerAction.mockResolvedValueOnce({
      success: true,
      message: "Cliente creado",
      data: { tenantId: "t-1", slug: "florerias-ana", email: "ana@flores.co" },
    });

    const planA = makeAdminPlan({
      id: "p-a",
      key: "PLAN_FLORES_BASICO",
      label: "Flores Básico",
      priceMonthly: 22000,
      isActive: true,
    });
    const planB = makeAdminPlan({
      id: "p-b",
      key: "PLAN_ANUAL_VIP",
      label: "Plan Anual VIP",
      priceMonthly: 45000,
      isActive: true,
    });
    const planInactive = makeAdminPlan({
      id: "p-c",
      key: "PLAN_OCULTO",
      label: "Plan Oculto",
      priceMonthly: 99000,
      isActive: false,
    });

    render(
      <CreateClientModal
        isOpen={true}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
        plans={[planA, planB, planInactive]}
      />
    );

    const planSelect = screen.getByLabelText("Plan de suscripción") as HTMLSelectElement;
    const optionTexts = Array.from(planSelect.options).map((o) => o.text);
    expect(optionTexts).toHaveLength(2);
    expect(optionTexts.some((t) => t.includes("Flores Básico"))).toBe(true);
    expect(optionTexts.some((t) => t.includes("Plan Anual VIP"))).toBe(true);
    expect(optionTexts.some((t) => t.includes("Plan Oculto"))).toBe(false);

    const paymentInput = screen.getByLabelText(
      "Precio / Pago recibido (COP — editable)"
    ) as HTMLInputElement;
    expect(paymentInput.value).toBe("22000");

    // Switch to Plan B -> payment auto-updates to 45000
    fireEvent.change(planSelect, { target: { value: "PLAN_ANUAL_VIP" } });
    expect(paymentInput.value).toBe("45000");

    // Fill required business & owner fields
    fireEvent.change(screen.getByLabelText("Nombre del negocio *"), {
      target: { value: "Florería Ana" },
    });
    fireEvent.change(screen.getByLabelText("Nombre completo *"), {
      target: { value: "Ana María" },
    });
    fireEvent.change(screen.getByLabelText("Correo de acceso *"), {
      target: { value: "ana@flores.co" },
    });
    fireEvent.change(screen.getByLabelText("Contraseña inicial *"), {
      target: { value: "clave123" },
    });

    const termSelect = screen.getByLabelText("Estado y vigencia inicial");
    fireEvent.change(termSelect, { target: { value: "ACTIVE_UNLIMITED" } });

    fireEvent.click(screen.getByRole("button", { name: /Crear Cliente y Activar/i }));

    await waitFor(() => {
      expect(mockCreateTenantWithOwnerAction).toHaveBeenCalledWith(
        expect.objectContaining({
          businessName: "Florería Ana",
          planKey: "PLAN_ANUAL_VIP",
          subscriptionStatus: "ACTIVE",
          cycleDays: 0,
          initialPaymentCop: 45000,
        })
      );
    });
  });
});
