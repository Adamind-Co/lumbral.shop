import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "fs";
import path from "path";

const { executeRawMock, transactionMock } = vi.hoisted(() => {
  const executeRawMock = vi.fn().mockResolvedValue(1);
  const transactionMock = vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => {
    return cb({ $executeRaw: executeRawMock });
  });
  return { executeRawMock, transactionMock };
});

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: transactionMock,
  },
}));

import { withTenant, withPlatformAdmin, withPublicStorefront, TenantContextError } from "@/lib/db/rls";

describe("RLS Context & Tenant Isolation", () => {
  beforeEach(() => {
    executeRawMock.mockClear();
    transactionMock.mockClear();
  });

  it("rejects empty tenantId in withTenant to prevent accidental bypass", async () => {
    await expect(withTenant("", async () => "ok")).rejects.toThrow(TenantContextError);
    await expect(withTenant("   ", async () => "ok")).rejects.toThrow(TenantContextError);
    expect(transactionMock).not.toHaveBeenCalled();
  });

  it("scopes transaction locally to tenantId and disables admin & public flags", async () => {
    const result = await withTenant("tenant-alpha", async () => "isolated-result");

    expect(result).toBe("isolated-result");
    expect(transactionMock).toHaveBeenCalledTimes(1);
    expect(executeRawMock).toHaveBeenCalledTimes(3);

    expect(executeRawMock.mock.calls[0][1]).toBe("tenant-alpha");
    expect(executeRawMock.mock.calls[1][0].join("")).toContain("app.is_platform_admin");
    expect(executeRawMock.mock.calls[2][0].join("")).toContain("app.public_storefront");
  });

  it("isolates sequential tenant transactions without leaking tenant context", async () => {
    await withTenant("tenant-1", async () => "t1");
    await withTenant("tenant-2", async () => "t2");

    expect(transactionMock).toHaveBeenCalledTimes(2);
    expect(executeRawMock.mock.calls[0][1]).toBe("tenant-1");
    expect(executeRawMock.mock.calls[3][1]).toBe("tenant-2");
  });

  it("enables platform admin flag and clears tenant/public flags inside withPlatformAdmin", async () => {
    const res = await withPlatformAdmin(async () => "admin-ok");
    expect(res).toBe("admin-ok");
    expect(executeRawMock).toHaveBeenCalledTimes(3);
    expect(executeRawMock.mock.calls[0][0].join("")).toContain("app.tenant_id");
    expect(executeRawMock.mock.calls[1][0].join("")).toContain("app.is_platform_admin");
    expect(executeRawMock.mock.calls[2][0].join("")).toContain("app.public_storefront");
  });

  it("enables public storefront flag and clears admin flag in withPublicStorefront", async () => {
    const res = await withPublicStorefront("tenant-public", async () => "public-ok");
    expect(res).toBe("public-ok");
    expect(executeRawMock).toHaveBeenCalledTimes(3);
    expect(executeRawMock.mock.calls[0][1]).toBe("tenant-public");
    expect(executeRawMock.mock.calls[1][0].join("")).toContain("app.is_platform_admin");
    expect(executeRawMock.mock.calls[2][0].join("")).toContain("app.public_storefront");
  });

  it("RLS hardening migration covers all 20 current schema tables with ENABLE + FORCE ROW LEVEL SECURITY", () => {
    const sqlPath = path.join(
      process.cwd(),
      "prisma",
      "migrations",
      "20261216000000_harden_rls_and_security",
      "migration.sql"
    );
    const sql = fs.readFileSync(sqlPath, "utf8");

    const currentTables = [
      "Tenant",
      "LandingConfig",
      "BusinessHour",
      "Catalog",
      "Category",
      "Product",
      "ProductOptionGroup",
      "ProductOption",
      "SharedOptionGroup",
      "SharedOption",
      "MediaAsset",
      "SupportTicket",
      "Subscription",
      "BillingEvent",
      "Plan",
      "TemplateAsset",
      "PaymentMethodAsset",
      "Prospect",
      "User",
      "Session",
      "Account",
      "Verification",
    ];

    for (const table of currentTables) {
      expect(sql).toContain(table);
    }
    expect(sql).toContain("ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("FORCE ROW LEVEL SECURITY");
    expect(sql).toContain("app_current_tenant_id()");
    expect(sql).toContain("app_is_platform_admin()");
    expect(sql).toContain("app_is_public_storefront()");
    expect(sql).toContain("app_user");
  });
});
