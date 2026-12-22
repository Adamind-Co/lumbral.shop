// ─── PLAN & SUBSCRIPTION TYPES ────────────────────────────────────────────────

/** Only two canonical plans exist in Luma: DEMO (trial) and EMPRENDEDOR (paid) */
export type PlanKey = "DEMO" | "EMPRENDEDOR";

export type SubscriptionStatus = "TRIAL" | "ACTIVE" | "EXPIRED" | "SUSPENDED";

/** Shape of a Plan record from the database */
export interface PlanRecord {
  id: string;
  key: PlanKey;
  label: string;
  description: string | null;
  priceMonthly: number;
  defaultDays: number;
  sortOrder: number;
  isActive: boolean;
}

/** Runtime-friendly limits (Luma Full — all storefront/catalog features unlocked) */
export interface PlanLimits {
  maxMenuItems: number;
  maxStaff: number;
  maxMenus: number;
  analyticsDays: number;
  hasOrders: boolean;
  hasAI: boolean;
  hasInventory: boolean;
  hasMultiLanguage: boolean;
  hasExportPDF: boolean;
  hasExportExcel: boolean;
  hasCustomBranding: boolean;
  hasWhatsApp: boolean;
  hasPrioritySupport: boolean;
  priceMonthly: number;
  label: string;
}

/** Convert a DB Plan record to runtime limits (Luma Full: all catalog capabilities enabled) */
export function getPlanLimits(plan: Pick<PlanRecord, "label" | "priceMonthly">): PlanLimits {
  return {
    maxMenuItems: Infinity,
    maxStaff: Infinity,
    maxMenus: Infinity,
    analyticsDays: 365,
    hasOrders: true,
    hasAI: true,
    hasInventory: false,
    hasMultiLanguage: true,
    hasExportPDF: true,
    hasExportExcel: true,
    hasCustomBranding: true,
    hasWhatsApp: true,
    hasPrioritySupport: true,
    priceMonthly: plan.priceMonthly,
    label: plan.label || "Luma",
  };
}

export const PLAN_LIMITS: Record<PlanKey, PlanLimits> = {
  DEMO: {
    maxMenuItems: Infinity,
    maxStaff: Infinity,
    maxMenus: Infinity,
    analyticsDays: 365,
    hasOrders: true,
    hasAI: true,
    hasInventory: false,
    hasMultiLanguage: true,
    hasExportPDF: true,
    hasExportExcel: true,
    hasCustomBranding: true,
    hasWhatsApp: true,
    hasPrioritySupport: true,
    priceMonthly: 0,
    label: "Demo",
  },
  EMPRENDEDOR: {
    maxMenuItems: Infinity,
    maxStaff: Infinity,
    maxMenus: Infinity,
    analyticsDays: 365,
    hasOrders: true,
    hasAI: true,
    hasInventory: false,
    hasMultiLanguage: true,
    hasExportPDF: true,
    hasExportExcel: true,
    hasCustomBranding: true,
    hasWhatsApp: true,
    hasPrioritySupport: true,
    priceMonthly: 20000,
    label: "Plan Emprendedor",
  },
};

export function getFallbackPlanLimits(planKey?: string | null): PlanLimits {
  if (planKey === "DEMO") return PLAN_LIMITS.DEMO;
  return PLAN_LIMITS.EMPRENDEDOR;
}

/**
 * Luma opera sin bloqueos por módulo durante la vigencia del Demo o Plan Emprendedor.
 */
export function isDashboardModuleLocked(
  _plan: PlanKey | string,
  _moduleHref: string,
  _limits?: Partial<PlanLimits>
): boolean {
  return false;
}

// ─── STAFF ROLES ──────────────────────────────────────────────────────────────

export const STAFF_ROLES = {
  SUPERADMIN: { label: "Super Admin", permissions: ["all", "platform_admin"] },
  OWNER: { label: "Propietario", permissions: ["all"] },
} as const;

export type StaffRole = keyof typeof STAFF_ROLES;

// ─── DOMAIN TYPES ─────────────────────────────────────────────────────────────

export interface SessionPayload {
  userId: string;
  email?: string;
  emailVerified?: boolean;
  tenantId: string;
  /** Store role with granular permissions; null/undefined = full owner access */
  tenantRoleId?: string | null;
  role: StaffRole;
  plan: PlanKey;
  planId: string;
  expiresAt: Date;
}

export interface TenantContext {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  brandColor: string;
  plan: PlanKey;
  planId: string;
  planLimits: PlanLimits;
}

export type FormState<T = Record<string, string[]>> =
  | {
      errors?: T;
      message?: string;
      success?: boolean;
    }
  | undefined;
