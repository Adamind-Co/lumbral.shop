import { describe, it, expect, vi, beforeEach } from "vitest";
import { PLAN_LIMITS, type PlanRecord } from "@/lib/types";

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
    findById: vi.fn().mockResolvedValue({ id: "tenant-1", slug: "demo" }),
  },
}));

import { getSession } from "@/lib/session";
import { planRepository } from "@/lib/repositories/plan.repository";
import { menuRepository } from "@/lib/repositories/menu.repository";
import { addItemAction } from "@/app/actions/menu";

describe("Server Action Plan Limits (maxMenuItems)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("addItemAction (unlimited in Luma Full)", () => {
    it("allows creating item #31+ regardless of legacy EMPRENDEDOR plan key", async () => {
      vi.mocked(getSession).mockResolvedValue({
        userId: "user-1",
        tenantId: "tenant-starter",
        role: "OWNER",
        plan: "EMPRENDEDOR",
        planId: "plan-starter",
        expiresAt: new Date(Date.now() + 3600000),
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
        expiresAt: new Date(Date.now() + 3600000),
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

    it("allows creating unlimited products when tenant is on CRECIMIENTO plan", async () => {
      vi.mocked(getSession).mockResolvedValue({
        userId: "user-2",
        tenantId: "tenant-carta",
        role: "OWNER",
        plan: "CRECIMIENTO",
        planId: "plan-carta",
        expiresAt: new Date(Date.now() + 3600000),
      });

      vi.mocked(planRepository.getPlanForTenant).mockResolvedValue({
        plan: { key: "CRECIMIENTO", label: "Crecimiento" } as PlanRecord,
        limits: { ...PLAN_LIMITS.CRECIMIENTO },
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
  });
});
