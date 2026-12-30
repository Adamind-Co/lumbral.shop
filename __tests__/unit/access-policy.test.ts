import { describe, it, expect } from "vitest";
import {
  buildAccessContext,
  can,
  canAccessPath,
  firstAccessiblePath,
  permissionForPath,
  resolveEnabledModules,
  sanitizePermissions,
} from "@/lib/access/policy";
import { SYSTEM_ROLE_PRESETS } from "@/lib/access/registry";

const staffRole = { name: "Equipo", permissions: [...SYSTEM_ROLE_PRESETS.STAFF.permissions] };

describe("module resolution", () => {
  it("uses registry defaults when a store has no overrides", () => {
    const modules = resolveEnabledModules([]);
    expect(modules).toContain("products");
    expect(modules).toContain("inventory");
    expect(modules).not.toContain("scheduling");
    expect(modules).not.toContain("customers");
  });

  it("applies overrides and drops modules whose dependencies are off", () => {
    expect(resolveEnabledModules([{ moduleKey: "scheduling", enabled: true }])).not.toContain("scheduling");
    const both = resolveEnabledModules([
      { moduleKey: "scheduling", enabled: true },
      { moduleKey: "customers", enabled: true },
    ]);
    expect(both).toEqual(expect.arrayContaining(["scheduling", "customers"]));
  });

  it("never disables core modules and ignores unknown keys", () => {
    const modules = resolveEnabledModules([
      { moduleKey: "products", enabled: false },
      { moduleKey: "made-up", enabled: true },
    ]);
    expect(modules).toContain("products");
    expect(modules).not.toContain("made-up");
  });
});

describe("permissions", () => {
  it("gives owners (no store role) every permission of enabled modules", () => {
    const access = buildAccessContext({ overrides: [], role: null });
    expect(access.isOwner).toBe(true);
    expect(can(access, "store.design")).toBe(true);
    expect(can(access, "team.manage")).toBe(true);
    // Module off -> even the owner cannot use it
    expect(can(access, "scheduling.view")).toBe(false);
  });

  it("limits staff to their role's permissions", () => {
    const access = buildAccessContext({
      overrides: [
        { moduleKey: "customers", enabled: true },
        { moduleKey: "scheduling", enabled: true },
      ],
      role: staffRole,
    });
    expect(can(access, "scheduling.manage")).toBe(true);
    expect(can(access, "scheduling.settings")).toBe(false);
    expect(can(access, "products.view")).toBe(true);
    expect(can(access, "products.manage")).toBe(false);
    expect(can(access, "store.design")).toBe(false);
  });

  it("drops stale permission strings from stored roles", () => {
    expect(sanitizePermissions(["products.view", "nope", 3, "products.view"])).toEqual(["products.view"]);
  });

  it("treats platform admins like owners but still respects disabled modules", () => {
    const access = buildAccessContext({ overrides: [], role: { name: "x", permissions: [] }, isPlatformAdmin: true });
    expect(can(access, "store.design")).toBe(true);
    expect(can(access, "scheduling.view")).toBe(false);
  });
});

describe("route access", () => {
  it("matches the longest route prefix", () => {
    expect(permissionForPath("/dashboard/agenda")).toBe("scheduling.view");
    expect(permissionForPath("/dashboard/agenda/configuracion/bloqueos")).toBe("scheduling.settings");
    expect(permissionForPath("/dashboard/catalogo/abc")).toBe("catalog.manage");
    expect(permissionForPath("/dashboard/sin-acceso")).toBeNull();
  });

  it("filters routes and picks a safe landing page", () => {
    const staff = buildAccessContext({
      overrides: [
        { moduleKey: "customers", enabled: true },
        { moduleKey: "scheduling", enabled: true },
      ],
      role: staffRole,
    });
    expect(canAccessPath(staff, "/dashboard/tienda/diseno")).toBe(false);
    expect(canAccessPath(staff, "/dashboard/agenda")).toBe(true);
    expect(firstAccessiblePath(staff)).toBe("/dashboard/inicio");

    const nothing = buildAccessContext({ overrides: [], role: { name: "Vacío", permissions: [] } });
    expect(firstAccessiblePath(nothing)).toBeNull();
  });
});
