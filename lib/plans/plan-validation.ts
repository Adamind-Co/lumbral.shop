import type { PlanKey, PlanRecord } from "@/lib/types";

export interface AdminPlanSummary extends PlanRecord {
  subscriptionsCount: number;
}

export interface UpdatePlanInput {
  label: string;
  description?: string | null;
  priceMonthly: number;
  defaultDays: number;
  isActive?: boolean;
}

export interface NormalizedPlanUpdateData {
  label: string;
  description: string | null;
  priceMonthly: number;
  defaultDays: number;
  isActive: boolean;
}

/**
 * Validates and normalizes admin input before updating a canonical Plan (DEMO or EMPRENDEDOR).
 */
export function validatePlanUpdateInput(
  planKey: PlanKey,
  input: UpdatePlanInput
): NormalizedPlanUpdateData {
  const label = input.label.trim();
  if (label.length < 2 || label.length > 80) {
    throw new Error("El nombre del plan debe tener entre 2 y 80 caracteres");
  }

  const rawDesc = input.description?.trim() ?? "";
  if (rawDesc.length > 280) {
    throw new Error("La descripción no puede superar 280 caracteres");
  }
  const description = rawDesc || null;

  const priceMonthly = planKey === "DEMO" ? 0 : input.priceMonthly;
  if (!Number.isInteger(priceMonthly) || priceMonthly < 0) {
    throw new Error("El precio mensual debe ser un número entero mayor o igual a 0");
  }

  if (!Number.isInteger(input.defaultDays) || input.defaultDays < 1 || input.defaultDays > 3650) {
    throw new Error("Los días por defecto deben estar entre 1 y 3650");
  }

  return {
    label,
    description,
    priceMonthly,
    defaultDays: input.defaultDays,
    isActive: input.isActive !== undefined ? Boolean(input.isActive) : true,
  };
}
