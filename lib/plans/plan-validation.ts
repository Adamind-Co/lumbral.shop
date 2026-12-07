import type { PlanRecord } from "@/lib/types";

export interface AdminPlanSummary extends PlanRecord {
  maxProducts: number;
  maxCatalogs: number;
  subscriptionsCount: number;
}

export interface UpsertPlanInput {
  key: string;
  label: string;
  tag: string;
  description?: string | null;
  priceMonthly: number;
  priceYearly?: number | null;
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
}

export type NormalizedPlanData = Omit<UpsertPlanInput, "description" | "priceYearly"> & {
  description: string | null;
  priceYearly: number | null;
};

const PLAN_KEY_REGEX = /^[A-Z0-9][A-Z0-9_]{1,49}$/;

/**
 * Normalizes a human-entered plan name or code into a clean uppercase Plan.key
 * (strips diacritics, replaces non-alphanumeric chars with underscores, clamps to 50 chars).
 */
export function normalizePlanKey(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/_+/g, "_")
    .slice(0, 50);
}

function assertPositiveOrUnlimited(value: number, fieldLabel: string): number {
  if (!Number.isInteger(value) || (value !== -1 && value < 1)) {
    throw new Error(`${fieldLabel} debe ser -1 (ilimitado) o un entero mayor o igual a 1`);
  }
  return value;
}

/**
 * Validates and normalizes admin input before creating or updating a Plan in PostgreSQL.
 */
export function validatePlanInput(input: UpsertPlanInput): NormalizedPlanData {
  const label = input.label.trim();
  if (label.length < 2 || label.length > 80) {
    throw new Error("El nombre del plan debe tener entre 2 y 80 caracteres");
  }

  const key = normalizePlanKey(input.key);
  if (!PLAN_KEY_REGEX.test(key)) {
    throw new Error(
      "El código del plan debe tener entre 2 y 50 caracteres (solo letras, números y guion bajo)"
    );
  }

  const rawTag = input.tag.trim();
  if (rawTag.length > 30) {
    throw new Error("La etiqueta (tag) no puede superar 30 caracteres");
  }
  const tag = (rawTag || "ESTÁNDAR").toUpperCase();

  const rawDesc = input.description?.trim() ?? "";
  if (rawDesc.length > 280) {
    throw new Error("La descripción no puede superar 280 caracteres");
  }
  const description = rawDesc || null;

  if (!Number.isInteger(input.priceMonthly) || input.priceMonthly < 0) {
    throw new Error("El precio mensual debe ser un número entero mayor o igual a 0");
  }

  let priceYearly: number | null = null;
  if (input.priceYearly !== null && input.priceYearly !== undefined) {
    if (!Number.isInteger(input.priceYearly) || input.priceYearly < 0) {
      throw new Error("El precio anual debe ser vacío o un número entero mayor o igual a 0");
    }
    priceYearly = input.priceYearly;
  }

  const maxProducts = assertPositiveOrUnlimited(input.maxProducts, "Límite de productos");
  const maxCatalogs = assertPositiveOrUnlimited(input.maxCatalogs, "Límite de catálogos");
  const maxStaff = assertPositiveOrUnlimited(input.maxStaff, "Límite de equipo");

  if (!Number.isInteger(input.analyticsDays) || input.analyticsDays < 0) {
    throw new Error("Los días de analítica deben ser un entero mayor o igual a 0");
  }

  if (!Number.isInteger(input.sortOrder)) {
    throw new Error("El orden debe ser un número entero");
  }

  return {
    key,
    label,
    tag,
    description,
    priceMonthly: input.priceMonthly,
    priceYearly,
    maxProducts,
    maxStaff,
    maxCatalogs,
    analyticsDays: input.analyticsDays,
    hasAI: Boolean(input.hasAI),
    hasInventory: Boolean(input.hasInventory),
    hasMultiLanguage: Boolean(input.hasMultiLanguage),
    hasExportPDF: Boolean(input.hasExportPDF),
    hasExportExcel: Boolean(input.hasExportExcel),
    hasCustomBranding: Boolean(input.hasCustomBranding),
    hasWhatsApp: Boolean(input.hasWhatsApp),
    hasPrioritySupport: Boolean(input.hasPrioritySupport),
    sortOrder: input.sortOrder,
    isActive: Boolean(input.isActive),
  };
}
