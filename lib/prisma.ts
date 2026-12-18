import { PrismaClient } from "../generated/prisma/client";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { getEnv } from "@/lib/config/env";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  pool: Pool | undefined;
};

function getConnectionString(): string {
  const raw = getEnv().database.url;
  if (!raw) return raw;
  try {
    const parsed = new URL(raw);
    parsed.searchParams.delete("pgbouncer");
    return parsed.toString();
  } catch {
    return raw.replace(/[?&]pgbouncer=true(&|$)/, (_m, tail) => (tail ? "?" : ""));
  }
}

function getPoolSslConfig() {
  const { ssl, sslRejectUnauthorized } = getEnv().database;
  if (!ssl) return undefined;
  return { rejectUnauthorized: sslRejectUnauthorized };
}

function getPoolMax(): number {
  const raw = Number(process.env.DATABASE_POOL_MAX);
  return Number.isFinite(raw) && raw > 0 ? Math.min(20, Math.round(raw)) : 10;
}

export const pgPool =
  globalForPrisma.pool ??
  new Pool({
    connectionString: getConnectionString(),
    ssl: getPoolSslConfig(),
    max: getPoolMax(),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 15_000,
  });

globalForPrisma.pool = pgPool;

const adapter = new PrismaPg(pgPool);

const REQUIRED_PRISMA_MODELS = [
  "sharedOptionGroup",
  "templateAsset",
  "productVariant",
  "catalogItem",
  "warehouse",
  "storageLocation",
  "inventoryLot",
  "stockBalance",
  "stockMovement",
  "inventoryCountSession",
  "inventoryAlertRule",
  "outboxEvent",
] as const;

const hasLatestSchemaModels =
  Boolean(globalForPrisma.prisma) &&
  REQUIRED_PRISMA_MODELS.every(
    (model) => model in (globalForPrisma.prisma as unknown as Record<string, unknown>)
  );

export const prisma =
  hasLatestSchemaModels && globalForPrisma.prisma
    ? globalForPrisma.prisma
    : new PrismaClient({
        adapter,
        log: process.env.NODE_ENV === "development" ? ["query", "error", "warn"] : ["error"],
      });

globalForPrisma.prisma = prisma;
