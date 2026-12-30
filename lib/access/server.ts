import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { redirect } from "next/navigation";
import { accessRepository, type AccessRows } from "@/lib/repositories/access.repository";
import { CACHE_TAGS } from "@/lib/cache";
import { getSession } from "@/lib/session";
import { isSuperAdmin } from "@/lib/admin-auth";
import { requireActiveTenantSession, type DashboardTenantMeta } from "@/lib/tenant-guard";
import type { SessionPayload } from "@/lib/types";
import {
  buildAccessContext,
  can,
  firstAccessiblePath,
  isModuleEnabled,
  type AccessContext,
} from "./policy";
import type { ModuleKey, Permission } from "./registry";

/** Route with no permission rule, shown when a member can open nothing else. */
const NO_ACCESS_PATH = "/dashboard/sin-acceso";

const fetchAccessRows = (tenantId: string, tenantRoleId: string | null) =>
  unstable_cache(
    async (): Promise<AccessRows> => accessRepository.findAccessRows(tenantId, tenantRoleId),
    [`tenant-access-${tenantId}-${tenantRoleId ?? "owner"}`],
    { revalidate: 60, tags: [CACHE_TAGS.tenantAccess(tenantId)] }
  )();

/** Access snapshot for the current member, memoized per request. */
export const getAccessContext = cache(async (session: SessionPayload): Promise<AccessContext> => {
  const rows = await fetchAccessRows(session.tenantId, session.tenantRoleId ?? null);
  return buildAccessContext({
    overrides: rows.overrides,
    role: rows.role,
    isPlatformAdmin: isSuperAdmin(session),
  });
});

export const getCurrentAccess = cache(async (): Promise<AccessContext | null> => {
  const session = await getSession();
  if (!session?.tenantId) return null;
  return getAccessContext(session);
});

export type PermissionGuardResult =
  | { ok: true; session: SessionPayload; tenant: DashboardTenantMeta; access: AccessContext }
  | { ok: false; error: string };

/**
 * Server Action guard: active tenant session + module enabled + role permission.
 * Use instead of `requireActiveTenantSession` in actions of permission-aware modules.
 */
export async function requireTenantPermission(permission: Permission): Promise<PermissionGuardResult> {
  const guard = await requireActiveTenantSession();
  if (!guard.ok) return guard;
  const access = await getAccessContext(guard.session);
  if (!can(access, permission)) {
    return { ok: false, error: "No tienes permiso para realizar esta acción." };
  }
  return { ...guard, access };
}

/**
 * Page guard for Server Components: redirects members who cannot open the page
 * to the first section they can access.
 */
export async function requirePagePermission(permission: Permission): Promise<AccessContext> {
  const session = await getSession();
  if (!session?.tenantId) redirect("/login");
  const access = await getAccessContext(session);
  if (!can(access, permission)) {
    const fallback = firstAccessiblePath(access);
    redirect(fallback ? `${fallback}?acceso=denegado` : NO_ACCESS_PATH);
  }
  return access;
}

export async function requirePageModule(moduleKey: ModuleKey): Promise<AccessContext> {
  const session = await getSession();
  if (!session?.tenantId) redirect("/login");
  const access = await getAccessContext(session);
  if (!isModuleEnabled(access, moduleKey)) {
    const fallback = firstAccessiblePath(access);
    redirect(fallback ? `${fallback}?acceso=denegado` : NO_ACCESS_PATH);
  }
  return access;
}
