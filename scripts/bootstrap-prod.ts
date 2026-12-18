/**
 * Production Bootstrap — Idempotent Initial Setup for Fresh Deployments
 *
 * Safe to run automatically on every build/deploy (`npm run ops:bootstrap`):
 * - Ensures the 2 canonical plans (`DEMO`, `EMPRENDEDOR`) exist without overwriting custom edits.
 * - Creates the first tenantless `SUPERADMIN` user (`tenantId: null`) when none exists,
 *   reading `BOOTSTRAP_ADMIN_EMAIL` (or first entry in `SUPERADMIN_EMAILS`),
 *   `BOOTSTRAP_ADMIN_PASSWORD` (min 8 chars), and optional `BOOTSTRAP_ADMIN_NAME`.
 * - Never deletes or overwrites existing business data.
 */

import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();

import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "../generated/prisma/client";
import { hashPassword } from "better-auth/crypto";
import { randomUUID } from "crypto";
import { getEnv } from "../lib/config/env";

const BASE_PLANS = [
  {
    key: "DEMO",
    label: "Demo",
    description: "Prueba gratuita por días configurables con acceso completo a Luma.",
    priceMonthly: 0,
    defaultDays: 7,
    sortOrder: 0,
    isActive: true,
  },
  {
    key: "EMPRENDEDOR",
    label: "Plan Emprendedor",
    description: "Plan completo con catálogo ilimitado, diseño de tienda y pedidos por WhatsApp.",
    priceMonthly: 20000,
    defaultDays: 30,
    sortOrder: 1,
    isActive: true,
  },
];

function getDirectConnectionString(): string {
  const env = getEnv();
  const raw = process.env.DIRECT_URL?.trim() || env.database.url;
  try {
    const parsed = new URL(raw);
    parsed.searchParams.delete("pgbouncer");
    return parsed.toString();
  } catch {
    return raw;
  }
}

async function runAsPlatformAdmin<T>(
  prisma: PrismaClient,
  fn: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`
        SELECT
          set_config('app.tenant_id', '', true),
          set_config('app.is_platform_admin', 'true', true),
          set_config('app.public_storefront', 'false', true)
      `;
      return fn(tx);
    },
    { maxWait: 10_000, timeout: 30_000 }
  );
}

async function main() {
  const env = getEnv();
  const connectionString = getDirectConnectionString();
  if (!connectionString) {
    console.warn("[bootstrap] DATABASE_URL no definida; omitiendo bootstrap.");
    return;
  }

  const pool = new Pool({
    connectionString,
    ssl: env.database.ssl ? { rejectUnauthorized: env.database.sslRejectUnauthorized } : undefined,
  });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  try {
    const force = process.argv.includes("--force");

    // 1. Ensure canonical plans exist & check whether a SuperAdmin already exists under admin RLS
    const existingSuperAdmins = await runAsPlatformAdmin(prisma, async (tx) => {
      for (const plan of BASE_PLANS) {
        await tx.plan.upsert({
          where: { key: plan.key },
          update: {},
          create: plan,
        });
      }

      return tx.user.count({
        where: { role: "SUPERADMIN" },
      });
    });

    if (existingSuperAdmins > 0 && !force) {
      console.log(`[bootstrap] SuperAdmin ya existe (${existingSuperAdmins}); planes verificados.`);
      return;
    }

    const bootstrapEmail = (
      process.env.BOOTSTRAP_ADMIN_EMAIL ||
      env.auth.superadminEmails[0] ||
      ""
    )
      .toLowerCase()
      .trim();
    const bootstrapPassword = process.env.BOOTSTRAP_ADMIN_PASSWORD || "";
    const bootstrapName = process.env.BOOTSTRAP_ADMIN_NAME?.trim() || "Super Admin Luma";

    if (!bootstrapEmail || bootstrapPassword.length < 8) {
      console.log(
        "[bootstrap] No hay SuperAdmin en BD. Define BOOTSTRAP_ADMIN_EMAIL + BOOTSTRAP_ADMIN_PASSWORD (min 8 chars) o ejecuta `npm run admin:manage -- create <email> <password> <nombre>`."
      );
      return;
    }

    const passwordHash = await hashPassword(bootstrapPassword);

    await runAsPlatformAdmin(prisma, async (tx) => {
      const existingUser = await tx.user.findUnique({
        where: { email: bootstrapEmail },
        select: { id: true },
      });
      const userId = existingUser?.id || randomUUID();

      await tx.user.upsert({
        where: { email: bootstrapEmail },
        update: {
          role: "SUPERADMIN",
          name: bootstrapName,
          emailVerified: true,
          tenantId: null,
          isBlocked: false,
        },
        create: {
          id: userId,
          email: bootstrapEmail,
          name: bootstrapName,
          emailVerified: true,
          tenantId: null,
          role: "SUPERADMIN",
        },
      });

      const credentialAccount = await tx.account.findFirst({
        where: { userId, providerId: "credential" },
        select: { id: true },
      });

      if (credentialAccount) {
        await tx.account.update({
          where: { id: credentialAccount.id },
          data: { password: passwordHash },
        });
      } else {
        await tx.account.create({
          data: {
            accountId: userId,
            providerId: "credential",
            userId,
            password: passwordHash,
          },
        });
      }
    });

    console.log(`[bootstrap] SuperAdmin inicial listo sin tienda: ${bootstrapEmail}`);
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((err) => {
  console.error("[bootstrap] Error en bootstrap inicial:", err);
  process.exit(1);
});
