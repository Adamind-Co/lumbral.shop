"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/session";
import { assertSuperAdmin } from "@/lib/admin-auth";
import { revalidatePlansCache } from "@/lib/cache";
import {
  planRepository,
  type AdminPlanSummary,
  type UpdatePlanInput,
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

export async function updatePlanAdminAction(
  id: string,
  input: UpdatePlanInput
): Promise<AdminPlanActionResult<AdminPlanSummary>> {
  try {
    await verifySuperAdmin();
    const updated = await planRepository.updatePlan(id, input);
    revalidatePlansCache();
    revalidatePath("/a/g/s");
    revalidatePath("/dashboard/plan");
    return {
      success: true,
      message: `Plan "${updated.label}" actualizado`,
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
