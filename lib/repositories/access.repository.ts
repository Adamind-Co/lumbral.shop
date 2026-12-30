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

  async getWhatsAppSession(tenantId: string): Promise<string | null> {
    const tenant = await withPlatformAdmin((tx) =>
      tx.tenant.findUnique({ where: { id: tenantId }, select: { whatsappSession: true } })
    );
    return tenant?.whatsappSession ?? null;
  },

  /** Superadmin: sets the store's WAHA session; returns the other stores that already use it. */
  async setWhatsAppSession(tenantId: string, session: string | null): Promise<string[]> {
    return withPlatformAdmin(async (tx) => {
      await tx.tenant.update({ where: { id: tenantId }, data: { whatsappSession: session }, select: { id: true } });
      if (!session) return [];
      const others = await tx.tenant.findMany({
        where: { whatsappSession: session, id: { not: tenantId } },
        select: { name: true },
        take: 5,
      });
      return others.map((t) => t.name);
    });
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

  /** Superadmin view: each account of the store and its system role. */
  async listTenantUserRoles(tenantId: string) {
    return withPlatformAdmin(async (tx) => {
      const users = await tx.user.findMany({
        where: { tenantId, role: { not: "SUPERADMIN" } },
        orderBy: { createdAt: "asc" },
        select: { id: true, name: true, email: true, tenantRole: { select: { systemKey: true, name: true } } },
      });
      return users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: (u.tenantRole ? (u.tenantRole.systemKey === "OWNER" ? "OWNER" : "STAFF") : "OWNER") as SystemRoleKey,
      }));
    });
  },

  /**
   * Assigns a system role. OWNER is stored as null (full access, the historical
   * default). The store must keep at least one owner.
   */
  async setUserSystemRole(tenantId: string, userId: string, role: SystemRoleKey): Promise<void> {
    const roleIds = role === "OWNER" ? null : await this.ensureSystemRoles(tenantId);
    await withPlatformAdmin(async (tx) => {
      const user = await tx.user.findFirst({ where: { id: userId, tenantId }, select: { id: true } });
      if (!user) throw new Error("La cuenta no pertenece a esta tienda");
      if (role !== "OWNER") {
        const owners = await tx.user.count({
          where: {
            tenantId,
            role: { not: "SUPERADMIN" },
            id: { not: userId },
            OR: [{ tenantRoleId: null }, { tenantRole: { systemKey: "OWNER" } }],
          },
        });
        if (owners === 0) throw new Error("La tienda debe conservar al menos un dueño");
      }
      await tx.user.update({ where: { id: userId }, data: { tenantRoleId: roleIds ? roleIds[role] : null } });
    });
  },
};
