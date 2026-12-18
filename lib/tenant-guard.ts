import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { getSession } from "@/lib/session";
import { isSuperAdmin } from "@/lib/admin-auth";
import { tenantRepository } from "@/lib/repositories/tenant.repository";
import { CACHE_TAGS } from "@/lib/cache";
import { isTenantSubscriptionLockedOut } from "@/lib/storefront/storefront-data";
import type { SessionPayload } from "@/lib/types";

export interface DashboardTenantMeta {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  isActive: boolean;
  subscription: {
    status: string;
    currentPeriodStart: Date | string;
    currentPeriodEnd: Date | string | null;
    planId: string;
    plan: {
      id: string;
      key: string;
      label: string;
      description: string | null;
      priceMonthly: number;
      defaultDays: number;
      sortOrder: number;
      isActive: boolean;
    };
  } | null;
}

const fetchCachedDashboardTenant = (tenantId: string) =>
  unstable_cache(
    async (): Promise<DashboardTenantMeta | null> => {
      if (typeof tenantRepository.findDashboardMetaById === "function") {
        return tenantRepository.findDashboardMetaById(tenantId);
      }
      return (await tenantRepository.findById(tenantId)) as unknown as DashboardTenantMeta | null;
    },
    [`dashboard-tenant-${tenantId}`],
    {
      revalidate: 60,
      tags: [CACHE_TAGS.tenantMetaById(tenantId)],
    }
  )();

export const getCachedDashboardTenant = cache(async (tenantId: string) => {
  return fetchCachedDashboardTenant(tenantId);
});

export type ActiveTenantResult =
  | { ok: true; session: SessionPayload; tenant: DashboardTenantMeta }
  | { ok: false; error: string };

/**
 * Enforces an authenticated tenant session and verifies server-side that the store
 * is active and its subscription is not locked out (expired/suspended).
 * Uses `getCachedDashboardTenant` so rapid Server Actions hit Next.js Data Cache (60s TTL)
 * with explicit tag invalidation instead of running 11+ SQL queries per click.
 */
export async function requireActiveTenantSession(): Promise<ActiveTenantResult> {
  const session = await getSession();
  if (!session?.tenantId) {
    return { ok: false, error: "Sesión expirada" };
  }

  const tenant = await getCachedDashboardTenant(session.tenantId);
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
