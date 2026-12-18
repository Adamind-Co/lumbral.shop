/**
 * Clean Database Reset for Luma
 *
 * Deletes all tenant, catalog, product, inventory, user, session, ticket, prospect,
 * template/payment asset, and billing data while preserving/ensuring the 2 canonical Plans
 * (`DEMO`, `EMPRENDEDOR`).
 *
 * Usage:
 *   npm run db:clean
 *   npm run db:clean -- --from-env
 *   npm run db:clean -- --with-admin admin@luma.co MiClave123 "Admin Luma"
 *   NODE_ENV=production npm run db:clean -- --confirm-production-wipe --from-env
 */

import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config({ path: ".env" });

import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "../generated/prisma/client";
import { hashPassword } from "better-auth/crypto";
import { randomUUID } from "crypto";
import { getEnv } from "../lib/config/env";

const args = process.argv.slice(2);

if (process.env.NODE_ENV === "production" && !args.includes("--confirm-production-wipe")) {
  console.error(
    "ABORTED: NODE_ENV=production requiere el flag explícito `--confirm-production-wipe` para limpiar la base de datos."
  );
  process.exit(1);
}

const env = getEnv();
let connectionString = process.env.DIRECT_URL?.trim() || env.database.url;
try {
  const parsed = new URL(connectionString);
  parsed.searchParams.delete("pgbouncer");
  connectionString = parsed.toString();
} catch {
  // leave raw string if unparseable
}

function formatSanitizedTarget(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const port = parsed.port || "5432";
    const db = parsed.pathname.replace(/^\//, "") || "(default)";
    return `${parsed.hostname}:${port}/${db}`;
  } catch {
    return "(target desconocido)";
  }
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

interface AdminSeedInput {
  email: string;
  passwordHash: string;
  name: string;
}

async function resolveAdminSeed(): Promise<AdminSeedInput | null> {
  const withAdminIdx = args.indexOf("--with-admin");
  const fromEnv = args.includes("--from-env");

  if (withAdminIdx !== -1 && fromEnv) {
    throw new Error("Usa `--with-admin` o `--from-env`, no ambos al mismo tiempo.");
  }

  let email = "";
  let password = "";
  let name = "Super Admin Luma";

  if (withAdminIdx !== -1) {
    email = args[withAdminIdx + 1]?.toLowerCase().trim() || "";
    password = args[withAdminIdx + 2] || "";
    name = args[withAdminIdx + 3]?.trim() || name;

    if (!email || password.length < 8) {
      throw new Error("Uso: --with-admin <email> <password(min 8)> [nombre]");
    }
  } else if (fromEnv) {
    email = (
      process.env.BOOTSTRAP_ADMIN_EMAIL ||
      env.auth.superadminEmails[0] ||
      ""
    )
      .toLowerCase()
      .trim();
    password = process.env.BOOTSTRAP_ADMIN_PASSWORD || "";
    name = process.env.BOOTSTRAP_ADMIN_NAME?.trim() || name;

    if (!email || password.length < 8) {
      throw new Error(
        "Con `--from-env` debes definir BOOTSTRAP_ADMIN_EMAIL (o SUPERADMIN_EMAILS) y BOOTSTRAP_ADMIN_PASSWORD (min 8 caracteres)."
      );
    }
  } else {
    return null;
  }

  const passwordHash = await hashPassword(password);
  return { email, passwordHash, name };
}

async function setPlatformAdminRlsContext(tx: Prisma.TransactionClient): Promise<void> {
  await tx.$executeRaw`
    SELECT
      set_config('app.tenant_id', '', true),
      set_config('app.is_platform_admin', 'true', true),
      set_config('app.public_storefront', 'false', true)
  `;
}

async function main() {
  const targetLabel = formatSanitizedTarget(connectionString);
  const adminSeed = await resolveAdminSeed();

  console.log(`Limpiando base de datos en ${targetLabel}...`);

  await prisma.$transaction(
    async (tx) => {
      await setPlatformAdminRlsContext(tx);

      // 1. Inventory & Outbox
      await tx.outboxEvent.deleteMany();
      await tx.inventoryAlertRule.deleteMany();
      await tx.inventoryCountLine.deleteMany();
      await tx.inventoryCountSession.deleteMany();
      await tx.stockMovement.deleteMany();
      await tx.stockBalance.deleteMany();
      await tx.inventoryLot.deleteMany();
      await tx.storageLocation.deleteMany();
      await tx.warehouse.deleteMany();

      // 2. Products & Catalog Items
      await tx.productOption.deleteMany();
      await tx.productOptionGroup.deleteMany();
      await tx.catalogItem.deleteMany();
      await tx.productVariant.deleteMany();
      await tx.product.deleteMany();

      // 3. Shared Options & Categories
      await tx.sharedOption.deleteMany();
      await tx.sharedOptionGroup.deleteMany();
      await tx.category.updateMany({
        where: { parentId: { not: null } },
        data: { parentId: null },
      });
      await tx.category.deleteMany();

      // 4. Tenant Operational & Billing Data
      await tx.catalog.deleteMany();
      await tx.landingConfig.deleteMany();
      await tx.businessHour.deleteMany();
      await tx.supportTicket.deleteMany();
      await tx.mediaAsset.deleteMany();
      await tx.billingEvent.deleteMany();
      await tx.subscription.deleteMany();

      // 5. Auth & Users
      await tx.session.deleteMany();
      await tx.account.deleteMany();
      await tx.verification.deleteMany();
      await tx.user.deleteMany();

      // 6. Prospects (before Tenant to satisfy FK on convertedTenantId)
      await tx.prospect.deleteMany();

      // 7. Tenants
      await tx.tenant.deleteMany();

      // 8. Platform Assets
      await tx.templateAsset.deleteMany();
      await tx.paymentMethodAsset.deleteMany();

      // 9. Canonical Plans (DEMO, EMPRENDEDOR)
      await tx.plan.deleteMany({
        where: { key: { notIn: ["DEMO", "EMPRENDEDOR"] } },
      });
      for (const plan of BASE_PLANS) {
        await tx.plan.upsert({
          where: { key: plan.key },
          update: plan,
          create: plan,
        });
      }

      // 10. Optional tenantless SUPERADMIN creation
      if (adminSeed) {
        const userId = randomUUID();
        await tx.user.create({
          data: {
            id: userId,
            email: adminSeed.email,
            name: adminSeed.name,
            emailVerified: true,
            tenantId: null,
            role: "SUPERADMIN",
          },
        });
        await tx.account.create({
          data: {
            accountId: userId,
            providerId: "credential",
            userId,
            password: adminSeed.passwordHash,
          },
        });
      }
    },
    { maxWait: 10_000, timeout: 60_000 }
  );

  console.log("Tablas de negocio limpiadas y planes base (DEMO y EMPRENDEDOR) asegurados.");
  if (adminSeed) {
    console.log(`SuperAdmin creado sin tienda: ${adminSeed.email}`);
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
