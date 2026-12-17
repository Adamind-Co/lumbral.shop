import { withPlatformAdmin, withPublicStorefront, withTenant } from "@/lib/db/rls";
import type { PlanKey, PlanRecord, PlanLimits } from "@/lib/types";
import { getPlanLimits } from "@/lib/types";
import {
  validatePlanUpdateInput,
  type AdminPlanSummary,
  type UpdatePlanInput,
} from "@/lib/plans/plan-validation";

export {
  validatePlanUpdateInput,
  type AdminPlanSummary,
  type UpdatePlanInput,
};

type PrismaPlanRow = {
  id: string;
  key: string;
  label: string;
  description: string | null;
  priceMonthly: number;
  defaultDays: number;
  sortOrder: number;
  isActive: boolean;
};

function mapPlanToRecord(plan: PrismaPlanRow): PlanRecord {
  return {
    id: plan.id,
    key: (plan.key === "DEMO" ? "DEMO" : "EMPRENDEDOR") as PlanKey,
    label: plan.label,
    description: plan.description,
    priceMonthly: plan.priceMonthly,
    defaultDays: plan.defaultDays,
    sortOrder: plan.sortOrder,
    isActive: plan.isActive,
  };
}

function mapPlanToAdminSummary(
  plan: PrismaPlanRow & { _count?: { subscriptions: number } }
): AdminPlanSummary {
  return {
    ...mapPlanToRecord(plan),
    subscriptionsCount: plan._count?.subscriptions ?? 0,
  };
}

export const planRepository = {
  /** List all active plans */
  async findAllActive(): Promise<PlanRecord[]> {
    const plans = await withPublicStorefront(null, (tx) =>
      tx.plan.findMany({
        where: { isActive: true, key: { in: ["DEMO", "EMPRENDEDOR"] } },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      })
    );
    return plans.map(mapPlanToRecord);
  },

  /** List the canonical plans (DEMO and EMPRENDEDOR) with subscriber counts */
  async findAllAdmin(): Promise<AdminPlanSummary[]> {
    const plans = await withPlatformAdmin((tx) =>
      tx.plan.findMany({
        where: { key: { in: ["DEMO", "EMPRENDEDOR"] } },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        include: {
          _count: {
            select: { subscriptions: true },
          },
        },
      })
    );
    return plans.map(mapPlanToAdminSummary);
  },

  /** Find a plan by its unique key */
  async findByKey(key: PlanKey): Promise<PlanRecord | null> {
    const plan = await withPublicStorefront(null, (tx) =>
      tx.plan.findUnique({
        where: { key },
      })
    );
    return plan ? mapPlanToRecord(plan) : null;
  },

  /** Find a plan by its ID */
  async findById(id: string): Promise<PlanRecord | null> {
    const plan = await withPublicStorefront(null, (tx) =>
      tx.plan.findUnique({
        where: { id },
      })
    );
    return plan ? mapPlanToRecord(plan) : null;
  },

  /** Update an existing canonical plan (DEMO or EMPRENDEDOR) */
  async updatePlan(id: string, input: UpdatePlanInput): Promise<AdminPlanSummary> {
    return withPlatformAdmin(async (tx) => {
      const current = await tx.plan.findUnique({
        where: { id },
        include: { _count: { select: { subscriptions: true } } },
      });
      if (!current) {
        throw new Error("Plan no encontrado");
      }

      const planKey: PlanKey = current.key === "DEMO" ? "DEMO" : "EMPRENDEDOR";
      const data = validatePlanUpdateInput(planKey, input);

      const updated = await tx.plan.update({
        where: { id },
        data,
        include: {
          _count: { select: { subscriptions: true } },
        },
      });

      return mapPlanToAdminSummary(updated);
    });
  },

  /**
   * Get the effective plan + limits for a tenant.
   */
  async getPlanForTenant(tenantId: string): Promise<{
    plan: PlanRecord;
    limits: PlanLimits;
  } | null> {
    const tenant = await withTenant(tenantId, (tx) =>
      tx.tenant.findUnique({
        where: { id: tenantId },
        include: {
          subscription: {
            include: { plan: true },
          },
        },
      })
    );

    if (!tenant?.subscription?.plan) return null;

    const plan = mapPlanToRecord(tenant.subscription.plan);
    const limits = getPlanLimits(plan);
    return { plan, limits };
  },
};
