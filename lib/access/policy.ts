import {
  MODULES,
  MODULE_DEPENDENCIES,
  PERMISSIONS,
  ROUTE_PERMISSIONS,
  SYSTEM_ROLE_PRESETS,
  isPermission,
  type ModuleKey,
  type Permission,
} from "./registry";

/**
 * Serializable access snapshot for one member of one store.
 * Safe to pass from server to client components (no secrets).
 */
export interface AccessContext {
  /** Modules enabled for the store, after defaults, overrides and dependencies. */
  modules: ModuleKey[];
  /** Permissions granted by the member's role (before module filtering). */
  permissions: Permission[];
  roleName: string;
  isOwner: boolean;
  isPlatformAdmin: boolean;
}

export interface ModuleOverride {
  moduleKey: string;
  enabled: boolean;
}

/** Applies per-tenant overrides on top of registry defaults, then drops modules whose dependencies are off. */
export function resolveEnabledModules(overrides: ModuleOverride[]): ModuleKey[] {
  const state = new Map<ModuleKey, boolean>();
  for (const key of Object.keys(MODULES) as ModuleKey[]) {
    state.set(key, MODULES[key].defaultEnabled);
  }
  for (const override of overrides) {
    if (override.moduleKey in MODULES) {
      const key = override.moduleKey as ModuleKey;
      // Core modules cannot be switched off
      state.set(key, MODULES[key].core ? true : Boolean(override.enabled));
    }
  }

  const isOn = (key: ModuleKey, seen: Set<ModuleKey> = new Set()): boolean => {
    if (!state.get(key)) return false;
    if (seen.has(key)) return true;
    seen.add(key);
    return (MODULE_DEPENDENCIES[key] ?? []).every((dep) => isOn(dep, seen));
  };

  return (Object.keys(MODULES) as ModuleKey[]).filter((key) => isOn(key));
}

/** Keeps only known permission strings (role rows may contain stale keys). */
export function sanitizePermissions(values: readonly unknown[]): Permission[] {
  return Array.from(new Set(values.filter(isPermission)));
}

export function buildAccessContext(input: {
  overrides: ModuleOverride[];
  role: { name: string; permissions: readonly unknown[] } | null;
  isPlatformAdmin?: boolean;
}): AccessContext {
  const isOwner = input.role === null;
  return {
    modules: resolveEnabledModules(input.overrides),
    permissions: isOwner
      ? [...SYSTEM_ROLE_PRESETS.OWNER.permissions]
      : sanitizePermissions(input.role!.permissions),
    roleName: isOwner ? SYSTEM_ROLE_PRESETS.OWNER.name : input.role!.name,
    isOwner,
    isPlatformAdmin: Boolean(input.isPlatformAdmin),
  };
}

export function isModuleEnabled(access: AccessContext, moduleKey: ModuleKey): boolean {
  return access.modules.includes(moduleKey);
}

/** True when the store has the permission's module AND the member's role grants it. */
export function can(access: AccessContext, permission: Permission): boolean {
  const moduleKey = PERMISSIONS[permission].module as ModuleKey;
  if (!isModuleEnabled(access, moduleKey)) return false;
  if (access.isPlatformAdmin || access.isOwner) return true;
  return access.permissions.includes(permission);
}

export function permissionForPath(pathname: string): Permission | null {
  let match: { prefix: string; permission: Permission } | null = null;
  for (const rule of ROUTE_PERMISSIONS) {
    const hit = pathname === rule.prefix || pathname.startsWith(`${rule.prefix}/`);
    if (hit && (!match || rule.prefix.length > match.prefix.length)) match = rule;
  }
  return match?.permission ?? null;
}

/** Routes without a registered rule stay accessible to any member. */
export function canAccessPath(access: AccessContext, pathname: string): boolean {
  const permission = permissionForPath(pathname);
  return permission === null || can(access, permission);
}

/** First dashboard route the member can open, used as a safe redirect target; null when none. */
export function firstAccessiblePath(access: AccessContext): string | null {
  const candidates = [
    "/dashboard/inicio",
    "/dashboard/agenda",
    "/dashboard/clientes",
    "/dashboard/productos",
    "/dashboard/catalogo",
    "/dashboard/inventario",
    "/dashboard/soporte",
  ];
  return candidates.find((path) => canAccessPath(access, path)) ?? null;
}
