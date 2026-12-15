"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/session";
import { assertSuperAdmin } from "@/lib/admin-auth";
import {
  planRepository,
  type AdminPlanSummary,
  type UpsertPlanInput,
} from "@/lib/repositories/plan.repository";

export type AdminPlanActionResult<T = unknown> = {
  success: boolean;
  message: string;
  data?: T;
};

async function verifySuperAdmin() {
  const session = await getSession();
  assertSuperAdmin(session);
  return session!;
}

function revalidateAdminAndStorefront() {
  revalidatePath("/a/g/s");
  revalidatePath("/", "layout");
}

export async function createPlanAdminAction(
  input: UpsertPlanInput
): Promise<AdminPlanActionResult<AdminPlanSummary>> {
  try {
    await verifySuperAdmin();
    const created = await planRepository.createPlan(input);
    revalidateAdminAndStorefront();
    return {
      success: true,
      message: `Plan "${created.label}" (${created.key}) creado correctamente`,
      data: created,
    };
  } catch (err) {
    console.error("createPlanAdminAction error:", err);
    return {
      success: false,
      message: err instanceof Error ? err.message : "Error al crear el plan",
    };
  }
}

export async function updatePlanAdminAction(
  id: string,
  input: UpsertPlanInput
): Promise<AdminPlanActionResult<AdminPlanSummary>> {
  try {
    await verifySuperAdmin();
    const updated = await planRepository.updatePlan(id, input);
    revalidateAdminAndStorefront();
    return {
      success: true,
      message: `Plan "${updated.label}" actualizado correctamente`,
      data: updated,
    };
  } catch (err) {
    console.error("updatePlanAdminAction error:", err);
    return {
      success: false,
      message: err instanceof Error ? err.message : "Error al actualizar el plan",
    };
  }
}

export async function togglePlanActiveAdminAction(
  id: string,
  isActive: boolean
): Promise<AdminPlanActionResult<AdminPlanSummary>> {
  try {
    await verifySuperAdmin();
    const updated = await planRepository.togglePlanActive(id, isActive);
    revalidateAdminAndStorefront();
    return {
      success: true,
      message: `Plan "${updated.label}" ${isActive ? "activado" : "desactivado"} correctamente`,
      data: updated,
    };
  } catch (err) {
    console.error("togglePlanActiveAdminAction error:", err);
    return {
      success: false,
      message: err instanceof Error ? err.message : "Error al cambiar estado del plan",
    };
  }
}

export async function deletePlanAdminAction(
  id: string
): Promise<AdminPlanActionResult> {
  try {
    await verifySuperAdmin();
    await planRepository.deletePlan(id);
    revalidateAdminAndStorefront();
    return {
      success: true,
      message: "Plan eliminado correctamente",
    };
  } catch (err) {
    console.error("deletePlanAdminAction error:", err);
    return {
      success: false,
      message: err instanceof Error ? err.message : "Error al eliminar el plan",
    };
  }
}
