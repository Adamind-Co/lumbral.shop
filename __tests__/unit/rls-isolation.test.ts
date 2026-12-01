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

  it("scopes transaction locally to tenantId and disables platform admin flag", async () => {
    const result = await withTenant("tenant-alpha", async () => "isolated-result");

    expect(result).toBe("isolated-result");
    expect(transactionMock).toHaveBeenCalledTimes(1);
    expect(executeRawMock).toHaveBeenCalledTimes(2);

    const firstCall = executeRawMock.mock.calls[0];
    const secondCall = executeRawMock.mock.calls[1];
    expect(firstCall[1]).toBe("tenant-alpha");
    expect(secondCall[0].join("")).toContain("app.is_platform_admin");
  });

  it("isolates sequential tenant transactions without leaking tenant context", async () => {
    await withTenant("tenant-1", async () => "t1");
    await withTenant("tenant-2", async () => "t2");

    expect(transactionMock).toHaveBeenCalledTimes(2);
    expect(executeRawMock.mock.calls[0][1]).toBe("tenant-1");
    expect(executeRawMock.mock.calls[2][1]).toBe("tenant-2");
  });

  it("enables platform admin flag only inside withPlatformAdmin", async () => {
    const res = await withPlatformAdmin(async () => "admin-ok");
    expect(res).toBe("admin-ok");
    expect(executeRawMock).toHaveBeenCalledTimes(1);
    expect(executeRawMock.mock.calls[0][0].join("")).toContain("app.is_platform_admin");
  });

  it("enables public storefront flag in withPublicStorefront", async () => {
    const res = await withPublicStorefront("tenant-public", async () => "public-ok");
    expect(res).toBe("public-ok");
    expect(executeRawMock).toHaveBeenCalledTimes(2);
    expect(executeRawMock.mock.calls[0][0].join("")).toContain("app.public_storefront");
    expect(executeRawMock.mock.calls[1][1]).toBe("tenant-public");
  });

  it("RLS migration covers all tenant-scoped tables with ENABLE + FORCE ROW LEVEL SECURITY", () => {
    const sqlPath = path.join(
      process.cwd(),
      "prisma",
      "migrations",
      "20261130000000_init_luma",
      "migration.sql"
    );
    const sql = fs.readFileSync(sqlPath, "utf8");

    const requiredTables = [
      "Tenant",
      "User",
      "LandingConfig",
      "BusinessHour",
      "Catalog",
      "Subscription",
      "TenantFeatureOverride",
      "SupportTicket",
      "Order",
      "Category",
      "Product",
      "ProductOptionGroup",
      "ProductOption",
      "SharedOptionGroup",
      "SharedOption",
      "OrderItem",
      "BillingEvent",
    ];

    for (const table of requiredTables) {
      expect(sql).toContain(table);
    }
    expect(sql).toContain("ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("FORCE ROW LEVEL SECURITY");
    expect(sql).toContain("app_current_tenant_id()");
    expect(sql).toContain("CREATE ROLE app_user");
  });
});
