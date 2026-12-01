import { PrismaClient } from "../generated/prisma/client";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { getEnv } from "@/lib/config/env";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  pool: Pool | undefined;
};

function getConnectionString(): string {
  let connectionString = getEnv().database.url;
  if (connectionString.includes("?pgbouncer=true")) {
    connectionString = connectionString.replace("?pgbouncer=true", "");
  }
  return connectionString;
}

function getPoolSslConfig() {
  const { ssl, sslRejectUnauthorized } = getEnv().database;
  if (!ssl) return undefined;
  return { rejectUnauthorized: sslRejectUnauthorized };
}

export const pgPool =
  globalForPrisma.pool ??
  new Pool({
    connectionString: getConnectionString(),
    ssl: getPoolSslConfig(),
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.pool = pgPool;

const adapter = new PrismaPg(pgPool);

const hasLatestSchemaModels =
  globalForPrisma.prisma &&
  "sharedOptionGroup" in (globalForPrisma.prisma as unknown as Record<string, unknown>) &&
  "templateAsset" in (globalForPrisma.prisma as unknown as Record<string, unknown>);

export const prisma =
  hasLatestSchemaModels && globalForPrisma.prisma
    ? globalForPrisma.prisma
    : new PrismaClient({
        adapter,
        log: process.env.NODE_ENV === "development" ? ["query", "error", "warn"] : ["error"],
      });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
