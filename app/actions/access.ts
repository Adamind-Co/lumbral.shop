"use server";

import { getSession } from "@/lib/session";
import { isSuperAdmin } from "@/lib/admin-auth";
import { revalidatePath } from "next/cache";
import { revalidateTenantAccessCache } from "@/lib/cache";
import { accessRepository } from "@/lib/repositories/access.repository";
import { resolveEnabledModules } from "@/lib/access/policy";
import { MODULES, MODULE_DEPENDENCIES, isModuleKey, type ModuleKey } from "@/lib/access/registry";

type Result<T = undefined> = { success: true; data: T; message?: string } | { success: false; message: string };

async function assertAdmin(): Promise<boolean> {
  const session = await getSession();
  return Boolean(session && isSuperAdmin(session));
}

/** Superadmin: modules currently enabled for a store (after defaults and dependencies). */
export async function getTenantModulesAction(tenantId: string): Promise<Result<{ enabled: ModuleKey[] }>> {
  try {
    if (!(await assertAdmin())) return { success: false, message: "No autorizado" };
    const overrides = await accessRepository.listModuleOverrides(tenantId);
    return { success: true, data: { enabled: resolveEnabledModules(overrides) } };
  } catch (error) {
    console.error("[getTenantModulesAction]", error);
    return { success: false, message: "No se pudieron cargar los módulos" };
  }
}

/**
 * Superadmin: switch a module for a store. Turning a module on also turns on what
 * it depends on (agenda -> clientes); turning one off also turns off its dependents.
 */
export async function setTenantModuleAction(
  tenantId: string,
  moduleKey: string,
  enabled: boolean
): Promise<Result<{ enabled: ModuleKey[] }>> {
  try {
    if (!(await assertAdmin())) return { success: false, message: "No autorizado" };
    if (!tenantId?.trim() || !isModuleKey(moduleKey)) {
      return { success: false, message: "Módulo inválido" };
    }
    if (MODULES[moduleKey].core) {
      return { success: false, message: "Los módulos básicos siempre están activos" };
    }

    const changes = new Map<ModuleKey, boolean>();
    const cascade = (key: ModuleKey) => {
      if (changes.has(key) || MODULES[key].core) return;
      changes.set(key, enabled);
      if (enabled) {
        (MODULE_DEPENDENCIES[key] ?? []).forEach(cascade);
      } else {
        (Object.keys(MODULE_DEPENDENCIES) as ModuleKey[])
          .filter((dependent) => MODULE_DEPENDENCIES[dependent]?.includes(key))
          .forEach(cascade);
      }
    };
    cascade(moduleKey);

    for (const [key, value] of changes) {
      await accessRepository.setModuleEnabled(tenantId, key, value);
    }
    revalidateTenantAccessCache(tenantId);
    revalidatePath("/[slug]", "layout");

    const overrides = await accessRepository.listModuleOverrides(tenantId);
    return {
      success: true,
      data: { enabled: resolveEnabledModules(overrides) },
      message: `${MODULES[moduleKey].label} ${enabled ? "activado" : "desactivado"}`,
    };
  } catch (error) {
    console.error("[setTenantModuleAction]", error);
    return { success: false, message: "No se pudo actualizar el módulo" };
  }
}
