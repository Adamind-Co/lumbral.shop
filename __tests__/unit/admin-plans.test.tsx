import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const {
  mockRefresh,
  mockPrismaPlan,
  mockUpdatePlanAction,
  mockCreateTenantWithOwnerAction,
} = vi.hoisted(() => ({
  mockRefresh: vi.fn(),
  mockPrismaPlan: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  mockUpdatePlanAction: vi.fn(),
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
    $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
      cb({
        plan: mockPrismaPlan,
        $executeRaw: vi.fn().mockResolvedValue(1),
      })
    ),
  },
}));

vi.mock("@/app/actions/admin-plans", () => ({
  updatePlanAdminAction: (...args: unknown[]) => mockUpdatePlanAction(...args),
}));

vi.mock("@/app/actions/platform-admin-accounts", () => ({
  createTenantWithOwnerAction: (...args: unknown[]) =>
    mockCreateTenantWithOwnerAction(...args),
}));

import {
  validatePlanUpdateInput,
  type AdminPlanSummary,
} from "@/lib/plans/plan-validation";
import { planRepository } from "@/lib/repositories/plan.repository";
import { PlansManager } from "@/components/admin/plans/PlansManager";
import { CreateClientModal } from "@/components/admin/clients/CreateClientModal";

function makeCanonicalPlans(): AdminPlanSummary[] {
  return [
    {
      id: "plan-demo",
      key: "DEMO",
      label: "Demo",
      description: "Prueba gratis por X días",
      priceMonthly: 0,
      defaultDays: 7,
      sortOrder: 1,
      isActive: true,
      subscriptionsCount: 4,
    },
    {
      id: "plan-emp",
      key: "EMPRENDEDOR",
      label: "Plan Emprendedor",
      description: "Suscripción paga según los días contratados",
      priceMonthly: 20000,
      defaultDays: 30,
      sortOrder: 2,
      isActive: true,
      subscriptionsCount: 12,
    },
  ];
}

describe("Two-Plan Validation, Repository & UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("validatePlanUpdateInput locks DEMO price to 0 and validates defaultDays bounds", () => {
    const demoNormalized = validatePlanUpdateInput("DEMO", {
      label: "  Demo Oficial  ",
      description: "Acceso completo por 14 días",
      priceMonthly: 99999,
      defaultDays: 14,
      isActive: true,
    });

    expect(demoNormalized.label).toBe("Demo Oficial");
    expect(demoNormalized.priceMonthly).toBe(0);
    expect(demoNormalized.defaultDays).toBe(14);

    const paidNormalized = validatePlanUpdateInput("EMPRENDEDOR", {
      label: "Plan Emprendedor",
      description: "Catalogo completo",
      priceMonthly: 25000,
      defaultDays: 30,
    });
    expect(paidNormalized.priceMonthly).toBe(25000);

    expect(() =>
      validatePlanUpdateInput("EMPRENDEDOR", {
        label: "X",
        priceMonthly: 20000,
        defaultDays: 30,
      })
    ).toThrow();
    expect(() =>
      validatePlanUpdateInput("EMPRENDEDOR", {
        label: "Plan Emprendedor",
        priceMonthly: -100,
        defaultDays: 30,
      })
    ).toThrow();
    expect(() =>
      validatePlanUpdateInput("DEMO", {
        label: "Demo",
        priceMonthly: 0,
        defaultDays: 0,
      })
    ).toThrow();
  });

  it("planRepository.updatePlan updates a canonical plan cleanly", async () => {
    mockPrismaPlan.findUnique.mockResolvedValueOnce({
      id: "plan-emp",
      key: "EMPRENDEDOR",
      label: "Plan Emprendedor",
      description: null,
      priceMonthly: 20000,
      defaultDays: 30,
      sortOrder: 2,
      isActive: true,
      _count: { subscriptions: 5 },
    });

    mockPrismaPlan.update.mockResolvedValueOnce({
      id: "plan-emp",
      key: "EMPRENDEDOR",
      label: "Plan Emprendedor",
      description: "Actualizado",
      priceMonthly: 24000,
      defaultDays: 30,
      sortOrder: 2,
      isActive: true,
      _count: { subscriptions: 5 },
    });

    const updated = await planRepository.updatePlan("plan-emp", {
      label: "Plan Emprendedor",
      description: "Actualizado",
      priceMonthly: 24000,
      defaultDays: 30,
    });

    expect(updated.priceMonthly).toBe(24000);
    expect(updated.subscriptionsCount).toBe(5);
    expect(mockPrismaPlan.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "plan-emp" },
        data: expect.objectContaining({
          label: "Plan Emprendedor",
          priceMonthly: 24000,
          defaultDays: 30,
        }),
      })
    );
  });

  it("PlansManager renders only DEMO & EMPRENDEDOR and allows editing config", async () => {
    mockUpdatePlanAction.mockResolvedValueOnce({
      success: true,
      message: "Plan actualizado",
    });

    const plans = makeCanonicalPlans();
    render(<PlansManager plans={plans} />);

    expect(screen.getByText("DEMO")).toBeInTheDocument();
    expect(screen.getByText("EMPRENDEDOR")).toBeInTheDocument();
    expect(screen.getByText("7 días")).toBeInTheDocument();
    expect(screen.getByText("30 días")).toBeInTheDocument();

    const editBtns = screen.getAllByRole("button", { name: /Editar configuración/i });
    expect(editBtns).toHaveLength(2);

    fireEvent.click(editBtns[1]); // Open Plan Emprendedor modal

    fireEvent.change(screen.getByLabelText(/Precio referencia mensual \(COP\)/i), {
      target: { value: "25000" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Guardar cambios/i }));

    await waitFor(() => {
      expect(mockUpdatePlanAction).toHaveBeenCalledWith(
        "plan-emp",
        expect.objectContaining({
          label: "Plan Emprendedor",
          priceMonthly: 25000,
          defaultDays: 30,
        })
      );
    });
  });

  it("CreateClientModal renders Demo and Plan Emprendedor and submits custom duration", async () => {
    mockCreateTenantWithOwnerAction.mockResolvedValueOnce({
      success: true,
      message: "Cliente creado",
      data: { userId: "u-1", tenantId: "t-1", slug: "floreria-ana" },
    });

    const plans = makeCanonicalPlans();
    const onSuccess = vi.fn();

    render(
      <CreateClientModal
        isOpen
        onClose={vi.fn()}
        onSuccess={onSuccess}
        plans={plans}
      />
    );

    expect(screen.getByText("Gratis por X días")).toBeInTheDocument();
    expect(screen.getByText("Plan Emprendedor")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Nombre del negocio/i), {
      target: { value: "Florería Ana" },
    });
    fireEvent.change(screen.getByLabelText(/Nombre completo/i), {
      target: { value: "Ana Gómez" },
    });
    fireEvent.change(screen.getByLabelText(/Correo de acceso/i), {
      target: { value: "ana@flores.co" },
    });
    fireEvent.change(screen.getByLabelText(/Contraseña inicial/i), {
      target: { value: "ClaveSegura123" },
    });
    fireEvent.change(screen.getByLabelText(/Días de demo/i), {
      target: { value: "10" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Crear cliente/i }));

    await waitFor(() => {
      expect(mockCreateTenantWithOwnerAction).toHaveBeenCalledWith(
        expect.objectContaining({
          businessName: "Florería Ana",
          ownerName: "Ana Gómez",
          ownerEmail: "ana@flores.co",
          planKey: "DEMO",
          durationDays: 10,
        })
      );
    });
  });

  it("CreateClientModal submits negotiated customPriceCop for Plan Emprendedor", async () => {
    mockCreateTenantWithOwnerAction.mockResolvedValueOnce({
      success: true,
      message: "Cliente creado",
      data: { userId: "u-2", tenantId: "t-2", slug: "cafe-norte" },
    });

    const plans = makeCanonicalPlans();
    render(
      <CreateClientModal
        isOpen
        onClose={vi.fn()}
        onSuccess={vi.fn()}
        plans={plans}
      />
    );

    fireEvent.change(screen.getByLabelText(/Nombre del negocio/i), {
      target: { value: "Café Norte" },
    });
    fireEvent.change(screen.getByLabelText(/Nombre completo/i), {
      target: { value: "Luis Ruiz" },
    });
    fireEvent.change(screen.getByLabelText(/Correo de acceso/i), {
      target: { value: "luis@cafenorte.co" },
    });
    fireEvent.change(screen.getByLabelText(/Contraseña inicial/i), {
      target: { value: "ClaveSegura123" },
    });

    fireEvent.click(screen.getByText("Plan Emprendedor"));

    const priceInput = screen.getByLabelText(/Tarifa mensual personalizada/i);
    fireEvent.change(priceInput, { target: { value: "15000" } });

    fireEvent.click(screen.getByRole("button", { name: /Crear cliente/i }));

    await waitFor(() => {
      expect(mockCreateTenantWithOwnerAction).toHaveBeenCalledWith(
        expect.objectContaining({
          businessName: "Café Norte",
          planKey: "EMPRENDEDOR",
          customPriceCop: 15000,
        })
      );
    });
  });
});
