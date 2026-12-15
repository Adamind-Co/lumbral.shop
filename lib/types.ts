// ─── PLAN TYPES ───────────────────────────────────────────────────────────────

/** Keys used in the Plan.key column (supports admin-defined plans in DB) */
export type PlanKey =
  | "EMPRENDEDOR"
  | "CRECIMIENTO"
  | "NEGOCIO_PRO"
  | "A_MEDIDA"
  | (string & {});

/** Shape of a Plan record from the database */
export interface PlanRecord {
  id: string;
  key: PlanKey;
  label: string;
  tag: string;
  description: string | null;
  priceMonthly: number;
  priceYearly: number | null;
  maxTables: number;     // -1 = unlimited
  maxMenuItems: number;  // -1 = unlimited
  maxStaff: number;      // -1 = unlimited
  maxMenus: number;      // -1 = unlimited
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
}

/** Runtime-friendly limits (converts -1 → Infinity for easy comparisons) */
export interface PlanLimits {
  maxTables: number;
  maxMenuItems: number;
  maxStaff: number;
  maxMenus: number;
  analyticsDays: number;
  hasOrders: boolean;
  hasReservations: boolean;
  hasAI: boolean;
  hasInventory: boolean;
  hasMultiLanguage: boolean;
  hasExportPDF: boolean;
  hasExportExcel: boolean;
  hasCustomBranding: boolean;
  hasWhatsApp: boolean;
  hasPrioritySupport: boolean;
  priceMonthly: number;
  priceYearly: number | null;
  label: string;
  tag: string;
}

/** Convert a DB Plan record to runtime limits (Luma: plan único con acceso total) */
export function getPlanLimits(plan: PlanRecord): PlanLimits {
  return {
    maxTables: Infinity,
    maxMenuItems: Infinity,
    maxStaff: Infinity,
    maxMenus: Infinity,
    analyticsDays: 365,
    hasOrders: true,
    hasReservations: false,
    hasAI: true,
    hasInventory: false,
    hasMultiLanguage: true,
    hasExportPDF: true,
    hasExportExcel: true,
    hasCustomBranding: true,
    hasWhatsApp: true,
    hasPrioritySupport: true,
    priceMonthly: plan.priceMonthly,
    priceYearly: plan.priceYearly,
    label: "Luma Full",
    tag: "ACCESO TOTAL",
  };
}

/**
 * @deprecated Static fallback — Luma opera con plan único desbloqueado.
 */
export const PLAN_LIMITS = {
  EMPRENDEDOR: {
    maxTables: Infinity,
    maxMenuItems: Infinity,
    maxStaff: Infinity,
    maxMenus: Infinity,
    analyticsDays: 365,
    hasImages: true,
    hasOrders: true,
    hasReservations: false,
    hasAI: true,
    hasInventory: false,
    hasMultiLanguage: true,
    hasExportPDF: true,
    hasExportExcel: true,
    hasCustomBranding: true,
    hasWhatsApp: true,
    hasPrioritySupport: true,
    priceMonthly: 0,
    priceYearly: null,
    label: "Luma Full",
    tag: "ACCESO TOTAL",
  },
  CRECIMIENTO: {
    maxTables: Infinity,
    maxMenuItems: Infinity,
    maxStaff: Infinity,
    maxMenus: Infinity,
    analyticsDays: 365,
    hasImages: true,
    hasOrders: true,
    hasReservations: false,
    hasAI: true,
    hasInventory: false,
    hasMultiLanguage: true,
    hasExportPDF: true,
    hasExportExcel: true,
    hasCustomBranding: true,
    hasWhatsApp: true,
    hasPrioritySupport: true,
    priceMonthly: 0,
    priceYearly: null,
    label: "Luma Full",
    tag: "ACCESO TOTAL",
  },
  NEGOCIO_PRO: {
    maxTables: Infinity,
    maxMenuItems: Infinity,
    maxStaff: Infinity,
    maxMenus: Infinity,
    analyticsDays: 365,
    hasImages: true,
    hasOrders: true,
    hasReservations: false,
    hasAI: true,
    hasInventory: false,
    hasMultiLanguage: true,
    hasExportPDF: true,
    hasExportExcel: true,
    hasCustomBranding: true,
    hasWhatsApp: true,
    hasPrioritySupport: true,
    priceMonthly: 0,
    priceYearly: null,
    label: "Luma Full",
    tag: "ACCESO TOTAL",
  },
  A_MEDIDA: {
    maxTables: Infinity,
    maxMenuItems: Infinity,
    maxStaff: Infinity,
    maxMenus: Infinity,
    analyticsDays: 365,
    hasImages: true,
    hasOrders: true,
    hasReservations: false,
    hasAI: true,
    hasInventory: false,
    hasMultiLanguage: true,
    hasExportPDF: true,
    hasExportExcel: true,
    hasCustomBranding: true,
    hasWhatsApp: true,
    hasPrioritySupport: true,
    priceMonthly: 0,
    priceYearly: null,
    label: "Luma Full",
    tag: "ACCESO TOTAL",
  },
} as const;

export function getFallbackPlanLimits(planKey?: string | null): PlanLimits {
  if (planKey && planKey in PLAN_LIMITS) {
    return PLAN_LIMITS[planKey as keyof typeof PLAN_LIMITS];
  }
  return PLAN_LIMITS.EMPRENDEDOR;
}

/**
 * Luma opera con plan único de acceso total: ningún módulo del dashboard está bloqueado.
 */
export function isDashboardModuleLocked(
  _plan: PlanKey | string,
  _moduleHref: string,
  _limits?: Partial<PlanLimits>
): boolean {
  return false;
}


// ─── ORDER TYPES ──────────────────────────────────────────────────────────────

export const ORDER_TYPES = {
  DINE_IN: { label: "En el local", description: "Pedido en mesa" },
  TAKEOUT: { label: "Para recoger", description: "Retirar en el local" },
  DELIVERY: { label: "Domicilio", description: "Entrega a domicilio" },
} as const;

export type OrderType = keyof typeof ORDER_TYPES;

// ─── ORDER STATUSES ───────────────────────────────────────────────────────────

export const ORDER_STATUSES = {
  PENDING: { label: "Nuevo", color: "#F97316" },
  PREPARING: { label: "Preparando", color: "#F59E0B" },
  READY: { label: "Listo", color: "#10B981" },
  DELIVERED: { label: "Entregado", color: "#64748B" },
  CANCELLED: { label: "Cancelado", color: "#EF4444" },
} as const;

export type OrderStatus = keyof typeof ORDER_STATUSES;

// ─── STAFF ROLES ──────────────────────────────────────────────────────────────

export const STAFF_ROLES = {
  SUPERADMIN: { label: "Super Administrador", permissions: ["all", "platform_admin"] },
  OWNER: { label: "Propietario", permissions: ["all"] },
  MANAGER: { label: "Gerente", permissions: ["orders", "menu", "tables", "analytics"] },
  WAITER: { label: "Mesero", permissions: ["orders", "tables"] },
  KITCHEN: { label: "Cocina", permissions: ["orders"] },
} as const;

export type StaffRole = keyof typeof STAFF_ROLES;

// ─── TABLE STATUSES ───────────────────────────────────────────────────────────

export type TableStatus = "FREE" | "ACTIVE" | "BILL_REQUESTED" | "DISABLED";

export const TABLE_STATUS_CONFIG = {
  FREE: { label: "Libre", color: "#10B981" },
  ACTIVE: { label: "Con pedido", color: "#F59E0B" },
  BILL_REQUESTED: { label: "Cuenta pedida", color: "#EF4444" },
  DISABLED: { label: "Deshabilitada", color: "#64748B" },
} as const;

// ─── DOMAIN TYPES ─────────────────────────────────────────────────────────────

export interface SessionPayload {
  userId: string;
  email?: string;
  tenantId: string;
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

export interface CreateOrderDto {
  tenantId: string;
  type: OrderType;
  tableId?: string;
  customerName?: string;
  customerPhone?: string;
  deliveryAddress?: string;
  deliveryNotes?: string;
  notes?: string;
  items: {
    menuItemId: string;
    quantity: number;
    notes?: string;
    modifiers?: { optionId: string; name: string; priceExtra: number; groupId: string; groupName: string }[];
  }[];
}

export interface TableSession {
  tableId: string;
  tableName: string;
  status: TableStatus;
  activeOrders: OrderWithItems[];
  totalAccumulated: number;
  sessionOpenedAt: Date | null;
}

export interface OrderWithItems {
  id: string;
  orderNumber: number;
  type: OrderType;
  status: OrderStatus;
  createdAt: Date;
  customerName: string | null;
  customerPhone?: string | null;
  deliveryAddress?: string | null;
  deliveryNotes?: string | null;
  tableId: string | null;
  tableName?: string | null;
  isPriority?: boolean;
  targetPrepTimeMinutes?: number;
  incidentNote?: string | null;
  
  // Lifecycle Milestones & Operational Timestamps
  preparingAt?: Date | null;
  readyAt?: Date | null;
  deliveredAt?: Date | null;
  cancelledAt?: Date | null;
  actualPrepTimeSeconds?: number | null;
  actualTotalTimeSeconds?: number | null;
  wasSlaBreached?: boolean;
  cancellationReason?: string | null;

  items: {
    id: string;
    name: string;
    price: number;
    quantity: number;
    notes: string | null;
    status?: string;
    station?: string | null;
    preparingAt?: Date | null;
    readyAt?: Date | null;
    prepTimeSeconds?: number | null;
    modifiersJson: string | null;
    subtotal: number;
  }[];
  statusHistory?: Array<{
    id: string;
    fromStatus: string | null;
    toStatus: string;
    createdAt: Date;
    changedById?: string | null;
    note?: string | null;
  }>;
  total: number;
  notes: string | null;
}

export type FormState<T = Record<string, string[]>> =
  | {
      errors?: T;
      message?: string;
      success?: boolean;
    }
  | undefined;
