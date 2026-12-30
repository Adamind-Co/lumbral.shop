"use server";

import { revalidatePath } from "next/cache";
import { requireTenantPermission } from "@/lib/access/server";
import { FOLLOW_UP_KINDS, type FollowUpKind, type FollowUpStatus } from "@/lib/modules/followup/domain/follow-up.rules";
import { FollowUpError, followUpRepository, type FollowUpSettings } from "@/lib/modules/followup/followup.repository";

type Result = { success: true } | { success: false; message: string };

function fail(error: unknown, fallback: string): Result {
  if (error instanceof FollowUpError) return { success: false, message: error.message };
  console.error(`[followup] ${fallback}`, error);
  return { success: false, message: fallback };
}

export async function recordFollowUpAction(input: {
  key: string;
  kind: FollowUpKind;
  status: FollowUpStatus;
  customerId: string;
  subjectName?: string | null;
}): Promise<Result> {
  const guard = await requireTenantPermission("followup.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  const key = String(input.key).slice(0, 200);
  if (
    !FOLLOW_UP_KINDS.includes(input.kind) ||
    !["CONTACTED", "DISMISSED", "SNOOZED"].includes(input.status) ||
    !key.startsWith(`${input.kind}:`)
  ) {
    return { success: false, message: "Acción inválida" };
  }
  try {
    await followUpRepository.recordAction(guard.session.tenantId, {
      key,
      kind: input.kind,
      status: input.status,
      customerId: String(input.customerId),
      subjectName: input.subjectName?.slice(0, 80) ?? null,
      snoozeUntil: input.status === "SNOOZED" ? new Date(Date.now() + 7 * 86_400_000) : null,
      actorUserId: guard.session.userId ?? null,
    });
    revalidatePath("/dashboard/seguimiento");
    return { success: true };
  } catch (error) {
    return fail(error, "No se pudo guardar el seguimiento");
  }
}

function days(value: unknown, min: number, max: number): number | null {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
}

export async function saveFollowUpSettingsAction(input: FollowUpSettings): Promise<Result> {
  const guard = await requireTenantPermission("followup.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  const defaultDays = days(input.defaultDays, 1, 365);
  const inactiveAfterDays = days(input.inactiveAfterDays, 7, 730);
  if (defaultDays === null) return { success: false, message: "La frecuencia general debe estar entre 1 y 365 días" };
  if (inactiveAfterDays === null) return { success: false, message: "El tiempo de inactividad debe estar entre 7 y 730 días" };
  if (inactiveAfterDays <= defaultDays) return { success: false, message: "El tiempo de inactividad debe ser mayor que la frecuencia general" };
  let reviewUrl: string | null = null;
  if (input.reviewUrl?.trim()) {
    try {
      const url = new URL(input.reviewUrl.trim());
      if (url.protocol !== "https:") throw new Error();
      reviewUrl = url.toString().slice(0, 500);
    } catch {
      return { success: false, message: "El enlace de reseñas debe empezar por https://" };
    }
  }
  const services: FollowUpSettings["services"] = [];
  for (const s of (Array.isArray(input.services) ? input.services : []).slice(0, 200)) {
    const value = s.days === null ? null : days(s.days, 1, 365);
    if (s.days !== null && value === null) return { success: false, message: `${s.name}: escribe entre 1 y 365 días` };
    services.push({ productId: String(s.productId), name: "", days: value });
  }
  try {
    await followUpRepository.saveSettings(guard.session.tenantId, { defaultDays, inactiveAfterDays, reviewUrl, services });
    revalidatePath("/dashboard/seguimiento");
    return { success: true };
  } catch (error) {
    return fail(error, "No se pudo guardar la configuración");
  }
}
