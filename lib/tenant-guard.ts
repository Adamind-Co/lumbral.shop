import "server-only";
import { getSession } from "@/lib/session";
import { isSuperAdmin } from "@/lib/admin-auth";
import { tenantRepository } from "@/lib/repositories/tenant.repository";
import { isTenantSubscriptionLockedOut } from "@/lib/storefront/storefront-data";
import type { SessionPayload } from "@/lib/types";

type ActiveTenantRecord = NonNullable<Awaited<ReturnType<typeof tenantRepository.findById>>>;

export type ActiveTenantResult =
  | { ok: true; session: SessionPayload; tenant: ActiveTenantRecord }
  | { ok: false; error: string };

/**
 * Enforces an authenticated tenant session and verifies server-side that the store
 * is active and its subscription is not locked out (expired/suspended).
 */
export async function requireActiveTenantSession(): Promise<ActiveTenantResult> {
  const session = await getSession();
  if (!session?.tenantId) {
    return { ok: false, error: "Sesión expirada" };
  }

  const tenant = await tenantRepository.findById(session.tenantId);
  if (!tenant) {
    return { ok: false, error: "Tienda no encontrada" };
  }

  if (!isSuperAdmin(session) && (!tenant.isActive || isTenantSubscriptionLockedOut(tenant))) {
    return {
      ok: false,
      error: "Tu suscripción está vencida o suspendida. Renueva tu plan para continuar editando tu tienda.",
    };
  }

  return { ok: true, session, tenant };
}
