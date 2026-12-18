import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { isSuperAdminEmail, isSuperAdmin, assertSuperAdmin } from "@/lib/admin-auth";
import type { SessionPayload } from "@/lib/types";

describe("Admin Auth & Super Admin Guard", () => {
  const originalSuperadmins = process.env.SUPERADMIN_EMAILS;

  beforeEach(() => {
    process.env.SUPERADMIN_EMAILS = "admin@restro.dev, ops@luma.co";
  });

  afterEach(() => {
    if (originalSuperadmins === undefined) {
      delete process.env.SUPERADMIN_EMAILS;
    } else {
      process.env.SUPERADMIN_EMAILS = originalSuperadmins;
    }
  });

  it("should recognize configured SUPERADMIN_EMAILS as super admin", () => {
    expect(isSuperAdminEmail("admin@restro.dev")).toBe(true);
    expect(isSuperAdminEmail("ADMIN@RESTRO.DEV")).toBe(true);
    expect(isSuperAdminEmail("ops@luma.co")).toBe(true);
  });

  it("should not grant super admin implicitly when SUPERADMIN_EMAILS is empty", () => {
    delete process.env.SUPERADMIN_EMAILS;
    expect(isSuperAdminEmail("admin@restro.dev")).toBe(false);
  });

  it("should reject normal restaurant emails", () => {
    expect(isSuperAdminEmail("carlos@restaurant.com")).toBe(false);
    expect(isSuperAdminEmail("starter@restro.dev")).toBe(false);
    expect(isSuperAdminEmail(null)).toBe(false);
    expect(isSuperAdminEmail(undefined)).toBe(false);
  });

  it("should recognize session with SUPERADMIN role", () => {
    const session: SessionPayload = {
      userId: "user-123",
      email: "custom-admin@gmail.com",
      tenantId: "tenant-1",
      role: "SUPERADMIN",
      plan: "EMPRENDEDOR",
      planId: "plan-1",
      expiresAt: new Date(),
    };

    expect(isSuperAdmin(session)).toBe(true);
    expect(() => assertSuperAdmin(session)).not.toThrow();
  });

  it("should recognize session with verified superadmin email even if role is OWNER", () => {
    const session: SessionPayload = {
      userId: "user-123",
      email: "admin@restro.dev",
      emailVerified: true,
      tenantId: "tenant-1",
      role: "OWNER",
      plan: "EMPRENDEDOR",
      planId: "plan-1",
      expiresAt: new Date(),
    };

    expect(isSuperAdmin(session)).toBe(true);
    expect(() => assertSuperAdmin(session)).not.toThrow();
  });

  it("should reject unverified session with superadmin email when role is OWNER", () => {
    const session: SessionPayload = {
      userId: "user-123",
      email: "admin@restro.dev",
      emailVerified: false,
      tenantId: "tenant-1",
      role: "OWNER",
      plan: "EMPRENDEDOR",
      planId: "plan-1",
      expiresAt: new Date(),
    };

    expect(isSuperAdmin(session)).toBe(false);
    expect(() => assertSuperAdmin(session)).toThrow(/Acceso denegado/);
  });

  it("should reject and throw for normal tenant sessions", () => {
    const tenantSession: SessionPayload = {
      userId: "user-tenant",
      email: "pizzas@mimenu.com",
      tenantId: "tenant-pizza",
      role: "OWNER",
      plan: "EMPRENDEDOR",
      planId: "plan-cd",
      expiresAt: new Date(),
    };

    expect(isSuperAdmin(tenantSession)).toBe(false);
    expect(() => assertSuperAdmin(tenantSession)).toThrow(/Acceso denegado/);
  });

  it("should throw for unauthenticated sessions", () => {
    expect(isSuperAdmin(null)).toBe(false);
    expect(() => assertSuperAdmin(null)).toThrow(/No autenticado/);
  });

  it("should accept tenantless SUPERADMIN session without a store assigned", () => {
    const adminSession: SessionPayload = {
      userId: "admin-only-1",
      email: "owner@luma.co",
      emailVerified: true,
      tenantId: "",
      role: "SUPERADMIN",
      plan: "EMPRENDEDOR",
      planId: "",
      expiresAt: new Date(),
    };

    expect(isSuperAdmin(adminSession)).toBe(true);
    expect(() => assertSuperAdmin(adminSession)).not.toThrow();
  });
});
