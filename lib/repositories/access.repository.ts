import { withPlatformAdmin, withTenant } from "@/lib/db/rls";
import { MODULES, SYSTEM_ROLE_PRESETS, type ModuleKey, type SystemRoleKey } from "@/lib/access/registry";
import { sanitizePermissions } from "@/lib/access/policy";

export interface AccessRows {
  overrides: { moduleKey: string; enabled: boolean }[];
  /** null = owner (no store role assigned) */
  role: { name: string; permissions: string[] } | null;
}

export const accessRepository = {
  /** Module overrides of the store plus the member's role, if any. */
  async findAccessRows(tenantId: string, tenantRoleId: string | null): Promise<AccessRows> {
    return withTenant(tenantId, async (tx) => {
      const [overrides, role] = await Promise.all([
        tx.tenantModule.findMany({
          where: { tenantId },
          select: { moduleKey: true, enabled: true },
        }),
        tenantRoleId
          ? tx.tenantRole.findFirst({
              where: { id: tenantRoleId, tenantId },
              select: { name: true, permissions: true },
            })
          : Promise.resolve(null),
      ]);
      // A dangling role id (role deleted) means no permissions, never owner access.
      const resolvedRole = tenantRoleId ? role ?? { name: "Sin rol", permissions: [] } : null;
      return { overrides, role: resolvedRole };
    });
  },

  /** Superadmin: switch a module on or off for a store. */
  async setModuleEnabled(tenantId: string, moduleKey: ModuleKey, enabled: boolean): Promise<void> {
    if (MODULES[moduleKey].core && !enabled) {
      throw new Error(`El módulo ${MODULES[moduleKey].label} es básico y no se puede desactivar.`);
    }
    await withPlatformAdmin((tx) =>
      tx.tenantModule.upsert({
        where: { tenantId_moduleKey: { tenantId, moduleKey } },
        create: { tenantId, moduleKey, enabled },
        update: { enabled },
      })
    );
  },

  async listModuleOverrides(tenantId: string) {
    return withPlatformAdmin((tx) =>
      tx.tenantModule.findMany({
        where: { tenantId },
        select: { moduleKey: true, enabled: true },
      })
    );
  },

  /** Creates the built-in role presets for a store if missing; returns their ids by key. */
  async ensureSystemRoles(tenantId: string): Promise<Record<SystemRoleKey, string>> {
    return withTenant(tenantId, async (tx) => {
      const ids = {} as Record<SystemRoleKey, string>;
      for (const key of Object.keys(SYSTEM_ROLE_PRESETS) as SystemRoleKey[]) {
        const preset = SYSTEM_ROLE_PRESETS[key];
        const existing = await tx.tenantRole.findFirst({
          where: { tenantId, systemKey: key },
          select: { id: true },
        });
        if (existing) {
          ids[key] = existing.id;
          continue;
        }
        const created = await tx.tenantRole.create({
          data: {
            tenantId,
            systemKey: key,
            name: preset.name,
            description: preset.description,
            permissions: sanitizePermissions(preset.permissions),
          },
          select: { id: true },
        });
        ids[key] = created.id;
      }
      return ids;
    });
  },
};
