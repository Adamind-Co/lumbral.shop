import { prisma } from "@/lib/prisma";
import type { PlanKey, PlanRecord, PlanLimits } from "@/lib/types";
import { getPlanLimits } from "@/lib/types";
import {
  normalizePlanKey,
  validatePlanInput,
  type AdminPlanSummary,
  type UpsertPlanInput,
} from "@/lib/plans/plan-validation";

export {
  normalizePlanKey,
  validatePlanInput,
  type AdminPlanSummary,
  type UpsertPlanInput,
};

type PrismaPlanRow = {
  id: string;
  key: string;
  label: string;
  tag: string;
  description: string | null;
  priceMonthly: number;
  priceYearly: number | null;
  maxProducts: number;
  maxStaff: number;
  maxCatalogs: number;
  analyticsDays: number;
  hasAI: boolean;
  hasInventory: boolean;
  hasMultiLanguage: boolean;
  hasExportPDF: boolean;
  hasExportExcel: boolean;
  hasCustomBranding: boolean;
  hasWhatsApp: boolean;
  hasPrioritySupport: boolean;
  sortOrder: number;
  isActive: boolean;
};

function mapPlanToRecord(plan: PrismaPlanRow): PlanRecord {
  return {
    ...plan,
    maxTables: 0,
    maxMenuItems: plan.maxProducts,
    maxMenus: plan.maxCatalogs,
  } as unknown as PlanRecord;
}

function mapPlanToAdminSummary(
  plan: PrismaPlanRow & { _count?: { subscriptions: number } }
): AdminPlanSummary {
  return {
    ...mapPlanToRecord(plan),
    maxProducts: plan.maxProducts,
    maxCatalogs: plan.maxCatalogs,
    subscriptionsCount: plan._count?.subscriptions ?? 0,
  };
}

export const planRepository = {
  /** List all active plans (for pricing page) */
  async findAllActive(): Promise<PlanRecord[]> {
    const plans = await prisma.plan.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
    return plans.map(mapPlanToRecord);
  },

  /** List all plans in DB (active + inactive) with linked subscription counts for SuperAdmin */
  async findAllAdmin(): Promise<AdminPlanSummary[]> {
    const plans = await prisma.plan.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      include: {
        _count: {
          select: { subscriptions: true },
        },
      },
    });
    return plans.map(mapPlanToAdminSummary);
  },

  /** Find a plan by its unique key */
  async findByKey(key: PlanKey): Promise<PlanRecord | null> {
    const plan = await prisma.plan.findUnique({
      where: { key },
    });
    return plan ? mapPlanToRecord(plan) : null;
  },

  /** Find a plan by its ID */
  async findById(id: string): Promise<PlanRecord | null> {
    const plan = await prisma.plan.findUnique({
      where: { id },
    });
    return plan ? mapPlanToRecord(plan) : null;
  },

  /** Create a new SaaS plan in DB */
  async createPlan(input: UpsertPlanInput): Promise<AdminPlanSummary> {
    const data = validatePlanInput(input);

    const existing = await prisma.plan.findUnique({
      where: { key: data.key },
      select: { id: true },
    });
    if (existing) {
      throw new Error(`Ya existe un plan con el código "${data.key}"`);
    }

    const created = await prisma.plan.create({
      data,
      include: {
        _count: { select: { subscriptions: true } },
      },
    });

    return mapPlanToAdminSummary(created);
  },

  /** Update an existing SaaS plan in DB */
  async updatePlan(id: string, input: UpsertPlanInput): Promise<AdminPlanSummary> {
    const current = await prisma.plan.findUnique({
      where: { id },
      include: { _count: { select: { subscriptions: true } } },
    });
    if (!current) {
      throw new Error("Plan no encontrado");
    }

    const data = validatePlanInput(input);

    if (data.key !== current.key) {
      if (current._count.subscriptions > 0) {
        throw new Error(
          "No se puede modificar el código único de un plan que ya tiene clientes suscritos"
        );
      }

      const duplicate = await prisma.plan.findUnique({
        where: { key: data.key },
        select: { id: true },
      });
      if (duplicate && duplicate.id !== id) {
        throw new Error(`Ya existe un plan con el código "${data.key}"`);
      }
    }

    const updated = await prisma.plan.update({
      where: { id },
      data,
      include: {
        _count: { select: { subscriptions: true } },
      },
    });

    return mapPlanToAdminSummary(updated);
  },

  /** Enable or disable a plan in DB */
  async togglePlanActive(id: string, isActive: boolean): Promise<AdminPlanSummary> {
    const existing = await prisma.plan.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      throw new Error("Plan no encontrado");
    }

    const updated = await prisma.plan.update({
      where: { id },
      data: { isActive },
      include: {
        _count: { select: { subscriptions: true } },
      },
    });

    return mapPlanToAdminSummary(updated);
  },

  /** Delete an unused plan (0 linked subscriptions) */
  async deletePlan(id: string): Promise<void> {
    const plan = await prisma.plan.findUnique({
      where: { id },
      include: {
        _count: { select: { subscriptions: true } },
      },
    });
    if (!plan) {
      throw new Error("Plan no encontrado");
    }

    if (plan._count.subscriptions > 0) {
      throw new Error(
        `No puedes eliminar "${plan.label}" porque tiene ${plan._count.subscriptions} cliente(s) suscrito(s). Desactívalo o cambia primero el plan de esos clientes.`
      );
    }

    await prisma.plan.delete({ where: { id } });
  },

  /**
   * Get the effective plan + limits for a tenant, applying any feature overrides.
   * Returns both the raw plan and the resolved limits (with overrides applied).
   */
  async getPlanForTenant(tenantId: string): Promise<{
    plan: PlanRecord;
    limits: PlanLimits;
  } | null> {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      include: {
        subscription: {
          include: { plan: true },
        },
        featureOverrides: true,
      },
    });

    if (!tenant?.subscription?.plan) return null;

    const plan = mapPlanToRecord(tenant.subscription.plan);
    const limits = getPlanLimits(plan);

    // If tenant explicitly has ordering enabled in capabilities (!isMenuOnly), enable hasOrders by default
    if (tenant.isMenuOnly === false) {
      limits.hasOrders = true;
    }

    // Apply feature overrides (non-expired only)
    const now = new Date();
    for (const override of tenant.featureOverrides) {
      if (override.expiresAt && override.expiresAt < now) continue;

      const feature = override.feature as keyof PlanLimits;
      if (feature in limits) {
        const currentValue = limits[feature];
        if (typeof currentValue === "boolean") {
          (limits as unknown as Record<string, unknown>)[feature] = override.value === "true";
        } else if (typeof currentValue === "number") {
          const parsed = parseInt(override.value, 10);
          if (!isNaN(parsed)) {
            (limits as unknown as Record<string, unknown>)[feature] = parsed === -1 ? Infinity : parsed;
          }
        } else if (typeof currentValue === "string") {
          (limits as unknown as Record<string, unknown>)[feature] = override.value;
        }
      }
    }

    return { plan, limits };
  },
};
