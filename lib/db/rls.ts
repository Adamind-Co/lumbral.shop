import { prisma } from "@/lib/prisma";
import type { Prisma } from "../../generated/prisma/client";

export class TenantContextError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TenantContextError";
  }
}

export const RLS_TRANSACTION_OPTIONS = {
  maxWait: 10_000,
  timeout: 20_000,
} as const;

/**
 * Executes a callback inside a PostgreSQL transaction with `app.tenant_id` scoped locally.
 * Compatible with PgBouncer / connection pooling because `set_config(..., true)` resets on COMMIT/ROLLBACK.
 */
export async function withTenant<T>(
  tenantId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  const normalized = tenantId?.trim();
  if (!normalized) {
    throw new TenantContextError("Tenant context is required for RLS-protected operations.");
  }

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      SELECT
        set_config('app.tenant_id', ${normalized}, true),
        set_config('app.is_platform_admin', 'false', true),
        set_config('app.public_storefront', 'false', true)
    `;
    return fn(tx);
  }, RLS_TRANSACTION_OPTIONS);
}

/**
 * Executes a callback with explicit platform-admin RLS context.
 * Must only be called after `assertSuperAdmin(session)` (or for trusted auth/system checks).
 */
export async function withPlatformAdmin<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      SELECT
        set_config('app.tenant_id', '', true),
        set_config('app.is_platform_admin', 'true', true),
        set_config('app.public_storefront', 'false', true)
    `;
    return fn(tx);
  }, RLS_TRANSACTION_OPTIONS);
}

/**
 * Executes a callback with public storefront RLS context (read-only storefront browsing).
 */
export async function withPublicStorefront<T>(
  tenantId: string | null,
  fn: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  const normalized = tenantId?.trim() ?? "";
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      SELECT
        set_config('app.tenant_id', ${normalized}, true),
        set_config('app.is_platform_admin', 'false', true),
        set_config('app.public_storefront', 'true', true)
    `;
    return fn(tx);
  }, RLS_TRANSACTION_OPTIONS);
}
