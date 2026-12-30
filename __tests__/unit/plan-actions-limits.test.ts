import { describe, it, expect, vi, beforeEach } from "vitest";
import { PLAN_LIMITS, type PlanRecord } from "@/lib/types";

vi.mock("@/lib/repositories/access.repository", () => ({
  accessRepository: {
    findAccessRows: vi.fn().mockResolvedValue({ overrides: [], role: null }),
  },
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache: (fn: unknown) => fn,
}));

vi.mock("@/lib/session", () => ({
  getSession: vi.fn(),
}));

vi.mock("@/lib/repositories/plan.repository", () => ({
  planRepository: {
    getPlanForTenant: vi.fn(),
  },
}));

vi.mock("@/lib/repositories/menu.repository", () => ({
  menuRepository: {
    countMenuItemsByTenant: vi.fn(),
    createMenuItem: vi.fn(),
  },
}));

vi.mock("@/lib/repositories/tenant.repository", () => ({
  tenantRepository: {
    findById: vi.fn(),
  },
}));

import { getSession } from "@/lib/session";
import { planRepository } from "@/lib/repositories/plan.repository";
import { menuRepository } from "@/lib/repositories/menu.repository";
import { tenantRepository } from "@/lib/repositories/tenant.repository";
import { addItemAction } from "@/app/actions/menu";

const FUTURE_DATE = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

describe("Server Action Plan Limits & Subscription Lockout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(tenantRepository.findById).mockResolvedValue({
      id: "tenant-1",
      slug: "demo",
      isActive: true,
      subscription: {
        status: "ACTIVE",
        currentPeriodStart: new Date(),
        currentPeriodEnd: FUTURE_DATE,
        plan: { key: "EMPRENDEDOR" },
      },
    } as never);
  });

  describe("addItemAction (unlimited in Luma Full)", () => {
    it("allows creating item #31+ regardless of legacy EMPRENDEDOR plan key", async () => {
      vi.mocked(getSession).mockResolvedValue({
        userId: "user-1",
        tenantId: "tenant-starter",
        role: "OWNER",
        plan: "EMPRENDEDOR",
        planId: "plan-starter",
        expiresAt: FUTURE_DATE,
      });

      vi.mocked(planRepository.getPlanForTenant).mockResolvedValue({
        plan: { key: "EMPRENDEDOR", label: "Emprendedor" } as PlanRecord,
        limits: { ...PLAN_LIMITS.EMPRENDEDOR },
      });

      vi.mocked(menuRepository.countMenuItemsByTenant).mockResolvedValue(30);
      vi.mocked(menuRepository.createMenuItem).mockResolvedValue({ id: "item-31" } as never);

      const result = await addItemAction({
        categoryId: "cat-1",
        name: "Artículo 31",
        price: 25000,
      });

      expect(result.success).toBe(true);
      expect(menuRepository.createMenuItem).toHaveBeenCalledTimes(1);
    });

    it("allows creating product #30 when tenant is on EMPRENDEDOR plan (current count = 29)", async () => {
      vi.mocked(getSession).mockResolvedValue({
        userId: "user-1",
        tenantId: "tenant-starter",
        role: "OWNER",
        plan: "EMPRENDEDOR",
        planId: "plan-starter",
        expiresAt: FUTURE_DATE,
      });

      vi.mocked(planRepository.getPlanForTenant).mockResolvedValue({
        plan: { key: "EMPRENDEDOR", label: "Emprendedor" } as PlanRecord,
        limits: { ...PLAN_LIMITS.EMPRENDEDOR },
      });

      vi.mocked(menuRepository.countMenuItemsByTenant).mockResolvedValue(29);
      vi.mocked(menuRepository.createMenuItem).mockResolvedValue({ id: "item-30" } as never);

      const result = await addItemAction({
        categoryId: "cat-1",
        name: "Producto 30",
        price: 25000,
      });

      expect(result.success).toBe(true);
      expect(menuRepository.createMenuItem).toHaveBeenCalledTimes(1);
    });

    it("allows creating unlimited products when tenant is on EMPRENDEDOR plan", async () => {
      vi.mocked(getSession).mockResolvedValue({
        userId: "user-2",
        email: "growth@shop.com",
        tenantId: "tenant-carta",
        role: "OWNER",
        plan: "EMPRENDEDOR",
        planId: "plan-emprendedor",
        expiresAt: FUTURE_DATE,
      });

      vi.mocked(planRepository.getPlanForTenant).mockResolvedValue({
        plan: {
          id: "plan-emprendedor",
          key: "EMPRENDEDOR",
          label: "Plan Emprendedor",
          description: "Catálogo completo",
          priceMonthly: 20000,
          defaultDays: 30,
          sortOrder: 2,
          isActive: true,
        },
        limits: { ...PLAN_LIMITS.EMPRENDEDOR },
      });

      vi.mocked(menuRepository.createMenuItem).mockResolvedValue({ id: "item-55" } as never);

      const result = await addItemAction({
        categoryId: "cat-1",
        name: "Producto Ilimitado 55",
        price: 18000,
      });

      expect(result.success).toBe(true);
      expect(menuRepository.countMenuItemsByTenant).not.toHaveBeenCalled();
      expect(menuRepository.createMenuItem).toHaveBeenCalledTimes(1);
    });

    it("blocks locked-out or expired tenants from mutating catalog items", async () => {
      vi.mocked(getSession).mockResolvedValue({
        userId: "user-expired",
        tenantId: "tenant-expired",
        role: "OWNER",
        plan: "DEMO",
        planId: "plan-demo",
        expiresAt: FUTURE_DATE,
      });

      vi.mocked(tenantRepository.findById).mockResolvedValue({
        id: "tenant-expired",
        slug: "expired-shop",
        isActive: true,
        subscription: {
          status: "EXPIRED",
          currentPeriodStart: new Date(Date.now() - 10 * 86400_000),
          currentPeriodEnd: new Date(Date.now() - 2 * 86400_000),
          plan: { key: "DEMO" },
        },
      } as never);

      const result = await addItemAction({
        categoryId: "cat-1",
        name: "Blocked Item",
        price: 15000,
      });

      expect(result.success).toBe(false);
      expect(result.message).toMatch(/suscripción está vencida o suspendida/i);
      expect(menuRepository.createMenuItem).not.toHaveBeenCalled();
    });
  });
});
