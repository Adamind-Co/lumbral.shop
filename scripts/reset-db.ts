/**
 * Clean Database Reset for Luma
 *
 * Deletes all tenant, catalog, product, user, session, ticket, and billing data
 * while preserving/ensuring the 2 canonical Plans (DEMO, EMPRENDEDOR).
 *
 * Usage:
 *   npm run db:clean
 *   npm run db:clean -- --with-admin admin@luma.co MiClave123 "Admin Luma"
 */

import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config({ path: ".env" });

import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { hashPassword } from "better-auth/crypto";
import { randomUUID } from "crypto";
import { getEnv } from "../lib/config/env";

if (process.env.NODE_ENV === "production") {
  console.error("ABORTED: scripts/reset-db.ts cannot be executed in NODE_ENV=production.");
  process.exit(1);
}

const env = getEnv();
let connectionString = env.database.url;
try {
  const parsed = new URL(connectionString);
  parsed.searchParams.delete("pgbouncer");
  connectionString = parsed.toString();
} catch {
  // leave raw string if unparseable
}

const pool = new Pool({
  connectionString,
  ssl: env.database.ssl ? { rejectUnauthorized: env.database.sslRejectUnauthorized } : undefined,
});
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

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

async function main() {
  console.log("Limpiando datos de la base de datos...");

  await prisma.$transaction(async (tx) => {
    await tx.productOption.deleteMany();
    await tx.productOptionGroup.deleteMany();
    await tx.product.deleteMany();
    await tx.sharedOption.deleteMany();
    await tx.sharedOptionGroup.deleteMany();
    await tx.category.deleteMany();
    await tx.catalog.deleteMany();
    await tx.landingConfig.deleteMany();
    await tx.businessHour.deleteMany();
    await tx.supportTicket.deleteMany();
    await tx.mediaAsset.deleteMany();
    await tx.billingEvent.deleteMany();
    await tx.subscription.deleteMany();
    await tx.session.deleteMany();
    await tx.account.deleteMany();
    await tx.verification.deleteMany();
    await tx.user.deleteMany();
    await tx.tenant.deleteMany();
    await tx.templateAsset.deleteMany();
    await tx.prospect.deleteMany();
  });

  console.log("Tablas de negocio limpiadas. Asegurando los 2 planes base (DEMO y EMPRENDEDOR)...");
  await prisma.plan.deleteMany({
    where: { key: { notIn: ["DEMO", "EMPRENDEDOR"] } },
  });
  for (const plan of BASE_PLANS) {
    await prisma.plan.upsert({
      where: { key: plan.key },
      update: plan,
      create: plan,
    });
  }

  const args = process.argv.slice(2);
  const flagIdx = args.indexOf("--with-admin");
  if (flagIdx !== -1) {
    const email = args[flagIdx + 1]?.toLowerCase().trim();
    const password = args[flagIdx + 2];
    const name = args[flagIdx + 3] || "Super Admin Luma";

    if (!email || !password || password.length < 6) {
      throw new Error("Uso: --with-admin <email> <password(min 6)> [nombre]");
    }

    const emprendedorPlan = await prisma.plan.findUnique({ where: { key: "EMPRENDEDOR" } });
    const hqTenant = await prisma.tenant.create({
      data: {
        name: "Luma Platform HQ",
        slug: "luma-platform",
        country: env.defaultCountry,
        onboarding: true,
      },
    });

    if (emprendedorPlan) {
      await prisma.subscription.create({
        data: {
          tenantId: hqTenant.id,
          planId: emprendedorPlan.id,
          status: "ACTIVE",
        },
      });
    }

    const userId = randomUUID();
    const passwordHash = await hashPassword(password);
    await prisma.user.create({
      data: {
        id: userId,
        email,
        name,
        emailVerified: true,
        tenantId: hqTenant.id,
        role: "SUPERADMIN",
      },
    });
    await prisma.account.create({
      data: {
        accountId: userId,
        providerId: "credential",
        userId,
        password: passwordHash,
      },
    });

    console.log(`SuperAdmin creado: ${email}`);
  }

  console.log("Base de datos lista desde cero.");
}

main()
  .catch((err) => {
    console.error("Error limpiando la base de datos:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
