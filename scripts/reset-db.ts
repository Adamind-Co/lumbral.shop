/**
 * Clean Database Reset for Luma / Lumbral
 *
 * Deletes all tenant, catalog, product, order, user, session, ticket, and billing data
 * while preserving/ensuring the 4 base SaaS Plans so you can start from zero.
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

const env = getEnv();
let connectionString = env.database.url;
if (connectionString.includes("?pgbouncer=true")) {
  connectionString = connectionString.replace("?pgbouncer=true", "");
}

const pool = new Pool({
  connectionString,
  ssl: env.database.ssl ? { rejectUnauthorized: env.database.sslRejectUnauthorized } : undefined,
});
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const BASE_PLANS = [
  {
    key: "EMPRENDEDOR",
    label: "Lumbral Emprendedor",
    tag: "ÚNICO",
    description: "Plan principal Lumbral Emprendedor: catálogo ilimitado, plantillas y pedidos por WhatsApp.",
    priceMonthly: 20000,
    priceYearly: 200000,
    maxProducts: -1,
    maxStaff: 5,
    maxCatalogs: 3,
    analyticsDays: 30,
    hasAI: true,
    hasInventory: true,
    hasMultiLanguage: true,
    hasExportPDF: true,
    hasExportExcel: true,
    hasCustomBranding: true,
    hasWhatsApp: true,
    hasPrioritySupport: true,
    sortOrder: 1,
    isActive: true,
  },
  {
    key: "CRECIMIENTO",
    label: "Crecimiento",
    tag: "ESENCIAL",
    description: "Para negocios en expansión con catálogo amplio y personalización.",
    priceMonthly: 29900,
    priceYearly: 299000,
    maxProducts: 100,
    maxStaff: 3,
    maxCatalogs: 2,
    analyticsDays: 30,
    hasAI: false,
    hasInventory: true,
    hasMultiLanguage: false,
    hasExportPDF: true,
    hasExportExcel: false,
    hasCustomBranding: true,
    hasWhatsApp: true,
    hasPrioritySupport: false,
    sortOrder: 2,
    isActive: true,
  },
  {
    key: "NEGOCIO_PRO",
    label: "Negocio Pro",
    tag: "PRO",
    description: "Catálogo ilimitado, analítica avanzada y soporte prioritario.",
    priceMonthly: 49900,
    priceYearly: 499000,
    maxProducts: -1,
    maxStaff: 10,
    maxCatalogs: 5,
    analyticsDays: 90,
    hasAI: true,
    hasInventory: true,
    hasMultiLanguage: true,
    hasExportPDF: true,
    hasExportExcel: true,
    hasCustomBranding: true,
    hasWhatsApp: true,
    hasPrioritySupport: true,
    sortOrder: 3,
    isActive: true,
  },
  {
    key: "A_MEDIDA",
    label: "A Medida",
    tag: "A MEDIDA",
    description: "Solución personalizada para marcas con múltiples sedes o requerimientos especiales.",
    priceMonthly: 99900,
    priceYearly: 999000,
    maxProducts: -1,
    maxStaff: -1,
    maxCatalogs: -1,
    analyticsDays: 365,
    hasAI: true,
    hasInventory: true,
    hasMultiLanguage: true,
    hasExportPDF: true,
    hasExportExcel: true,
    hasCustomBranding: true,
    hasWhatsApp: true,
    hasPrioritySupport: true,
    sortOrder: 4,
    isActive: true,
  },
];

async function main() {
  console.log("Limpiando datos de la base de datos...");

  await prisma.$transaction(async (tx) => {
    await tx.orderItem.deleteMany();
    await tx.order.deleteMany();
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
    await tx.tenantFeatureOverride.deleteMany();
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

  console.log("Tablas de negocio limpiadas. Asegurando planes base...");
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

    const starterPlan = await prisma.plan.findUnique({ where: { key: "EMPRENDEDOR" } });
    const hqTenant = await prisma.tenant.create({
      data: {
        name: "Luma Platform HQ",
        slug: "luma-platform",
        country: env.defaultCountry,
        isMenuOnly: true,
        onboarding: true,
      },
    });

    if (starterPlan) {
      await prisma.subscription.create({
        data: {
          tenantId: hqTenant.id,
          planId: starterPlan.id,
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
