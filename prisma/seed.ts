/**
 * Prisma Seed — Luma Dev Data
 * Run: npx prisma db seed (or npm run db:seed)
 *
 * Seeds the 2 canonical plans (DEMO, EMPRENDEDOR)
 * and 2 demo storefronts (1 Demo, 1 Plan Emprendedor) + SuperAdmin.
 */

import { PrismaClient } from "../generated/prisma/client";
import { hashPassword } from "better-auth/crypto";
import { randomUUID } from "crypto";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { getEnv } from "../lib/config/env";

if (process.env.NODE_ENV === "production") {
  console.error("ABORTED: prisma/seed.ts cannot be executed in NODE_ENV=production.");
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

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

async function createSeedUserWithCredential(params: {
  email: string;
  passwordHash: string;
  name: string;
  tenantId: string | null;
  role?: "OWNER" | "SUPERADMIN";
}): Promise<string> {
  const userId = randomUUID();
  await prisma.user.create({
    data: {
      id: userId,
      email: params.email.toLowerCase().trim(),
      name: params.name,
      emailVerified: true,
      tenantId: params.tenantId,
      role: params.role || "OWNER",
    },
  });

  await prisma.account.create({
    data: {
      accountId: userId,
      providerId: "credential",
      userId,
      password: params.passwordHash,
    },
  });

  return userId;
}

async function seedCategoriesAndProducts(
  tenantId: string,
  catalogId: string,
  categoriesData: {
    name: string;
    products: {
      name: string;
      price: number;
      description?: string;
      isHighlighted?: boolean;
      optionGroups?: {
        name: string;
        isRequired?: boolean;
        minSelections?: number;
        maxSelections?: number;
        options: { name: string; priceExtra?: number }[];
      }[];
    }[];
  }[]
) {
  let codeCounter = 1;
  for (let cIdx = 0; cIdx < categoriesData.length; cIdx++) {
    const catDef = categoriesData[cIdx];
    const cat = await prisma.category.create({
      data: {
        catalogId,
        name: catDef.name,
        sortOrder: cIdx + 1,
      },
    });

    for (let pIdx = 0; pIdx < catDef.products.length; pIdx++) {
      const prodDef = catDef.products[pIdx];
      const internalCode = `PRD-${String(codeCounter).padStart(4, "0")}`;
      codeCounter += 1;
      const slug = slugify(prodDef.name);

      await prisma.product.create({
        data: {
          tenantId,
          internalCode,
          name: prodDef.name,
          description: prodDef.description ?? null,
          basePrice: prodDef.price,
          variants: {
            create: {
              tenantId,
              sku: internalCode,
              title: "Estándar",
              unitCost: 0,
              price: prodDef.price,
              isDefault: true,
              isActive: true,
            },
          },
          catalogItems: {
            create: {
              tenantId,
              catalogId,
              categoryId: cat.id,
              slug,
              displayPrice: prodDef.price,
              isPublished: true,
              isAvailable: true,
              isHighlighted: prodDef.isHighlighted ?? false,
              sortOrder: pIdx + 1,
            },
          },
          ...(prodDef.optionGroups && prodDef.optionGroups.length > 0
            ? {
                optionGroups: {
                  create: prodDef.optionGroups.map((group, gIdx) => ({
                    name: group.name,
                    isRequired: group.isRequired ?? false,
                    minSelections: group.minSelections ?? 0,
                    maxSelections: group.maxSelections ?? 1,
                    sortOrder: gIdx + 1,
                    options: {
                      create: group.options.map((opt, oIdx) => ({
                        name: opt.name,
                        priceExtra: opt.priceExtra ?? 0,
                        sortOrder: oIdx + 1,
                      })),
                    },
                  })),
                },
              }
            : {}),
        },
      });
    }
  }
}

const DEMO_SLUGS = ["atelier-norte", "casa-botanica"];
const DEMO_EMAILS = ["admin@luma.co", "demo@luma.co", "emprendedor@luma.co"];

async function main() {
  console.log("Seeding Luma database (2 planes: DEMO + EMPRENDEDOR)...");

  const existingDemoTenants = await prisma.tenant.findMany({
    where: { slug: { in: DEMO_SLUGS } },
    select: { id: true },
  });
  const demoTenantIds = existingDemoTenants.map((t) => t.id);

  if (demoTenantIds.length > 0) {
    await prisma.billingEvent.deleteMany({
      where: { subscription: { tenantId: { in: demoTenantIds } } },
    });
    await prisma.businessHour.deleteMany({ where: { tenantId: { in: demoTenantIds } } });
    await prisma.productOption.deleteMany({
      where: { group: { product: { tenantId: { in: demoTenantIds } } } },
    });
    await prisma.productOptionGroup.deleteMany({
      where: { product: { tenantId: { in: demoTenantIds } } },
    });
    await prisma.catalogItem.deleteMany({
      where: { tenantId: { in: demoTenantIds } },
    });
    await prisma.productVariant.deleteMany({
      where: { tenantId: { in: demoTenantIds } },
    });
    await prisma.product.deleteMany({
      where: { tenantId: { in: demoTenantIds } },
    });
    await prisma.category.deleteMany({
      where: { catalog: { tenantId: { in: demoTenantIds } } },
    });
    await prisma.catalog.deleteMany({ where: { tenantId: { in: demoTenantIds } } });
    await prisma.landingConfig.deleteMany({ where: { tenantId: { in: demoTenantIds } } });
    await prisma.subscription.deleteMany({ where: { tenantId: { in: demoTenantIds } } });
    await prisma.user.deleteMany({
      where: { OR: [{ tenantId: { in: demoTenantIds } }, { email: { in: DEMO_EMAILS } }] },
    });
    await prisma.tenant.deleteMany({ where: { id: { in: demoTenantIds } } });
  } else {
    await prisma.user.deleteMany({ where: { email: { in: DEMO_EMAILS } } });
  }

  // 1. Canonical Plans
  const demoPlan = await prisma.plan.upsert({
    where: { key: "DEMO" },
    update: {
      label: "Demo",
      description: "Prueba gratuita por días configurables con acceso completo a Luma.",
      priceMonthly: 0,
      defaultDays: 7,
      sortOrder: 0,
      isActive: true,
    },
    create: {
      key: "DEMO",
      label: "Demo",
      description: "Prueba gratuita por días configurables con acceso completo a Luma.",
      priceMonthly: 0,
      defaultDays: 7,
      sortOrder: 0,
      isActive: true,
    },
  });

  const emprendedorPlan = await prisma.plan.upsert({
    where: { key: "EMPRENDEDOR" },
    update: {
      label: "Plan Emprendedor",
      description: "Plan completo con catálogo ilimitado, diseño de tienda y pedidos por WhatsApp.",
      priceMonthly: 20000,
      defaultDays: 30,
      sortOrder: 1,
      isActive: true,
    },
    create: {
      key: "EMPRENDEDOR",
      label: "Plan Emprendedor",
      description: "Plan completo con catálogo ilimitado, diseño de tienda y pedidos por WhatsApp.",
      priceMonthly: 20000,
      defaultDays: 30,
      sortOrder: 1,
      isActive: true,
    },
  });

  const passwordHash = await hashPassword("luma1234");
  const now = new Date();
  const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  // 2. Demo Store (DEMO / TRIAL 7 days)
  const tDemo = await prisma.tenant.create({
    data: {
      name: "Atelier Norte",
      slug: "atelier-norte",
      businessCategory: "FASHION",
      description: "Prendas esenciales de lino y algodón orgánico",
      phone: "+573105550001",
      whatsappNumber: "+573105550001",
      city: "Bogotá",
      allowWhatsAppOrdering: true,
      onboarding: true,
    },
  });

  await createSeedUserWithCredential({
    email: "admin@luma.co",
    passwordHash,
    name: "Carlos Gómez (Admin)",
    tenantId: null,
    role: "SUPERADMIN",
  });
  await createSeedUserWithCredential({
    email: "demo@luma.co",
    passwordHash,
    name: "Laura Restrepo",
    tenantId: tDemo.id,
    role: "OWNER",
  });

  await prisma.subscription.create({
    data: {
      tenantId: tDemo.id,
      planId: demoPlan.id,
      status: "TRIAL",
      currentPeriodStart: now,
      currentPeriodEnd: in7Days,
    },
  });

  const c1 = await prisma.catalog.create({ data: { tenantId: tDemo.id, name: "Colección Esencial" } });
  await seedCategoriesAndProducts(tDemo.id, c1.id, [
    {
      name: "Camisas",
      products: [
        {
          name: "Camisa Lino Relaxed",
          price: 129000,
          isHighlighted: true,
          description: "Lino 100% transpirable de corte contemporáneo.",
          optionGroups: [
            {
              name: "Talla",
              isRequired: true,
              minSelections: 1,
              maxSelections: 1,
              options: [{ name: "S" }, { name: "M" }, { name: "L" }, { name: "XL" }],
            },
          ],
        },
        {
          name: "Camiseta Pima Básica",
          price: 69000,
          description: "Algodón peruano suave de 200gr.",
        },
      ],
    },
  ]);

  // 3. Paid Store (EMPRENDEDOR / ACTIVE 30 days)
  const tPaid = await prisma.tenant.create({
    data: {
      name: "Casa Botánica",
      slug: "casa-botanica",
      businessCategory: "COSMETICS",
      description: "Cosmética natural y cuidado de piel botánico",
      phone: "+573105550004",
      whatsappNumber: "+573105550004",
      city: "Medellín",
      allowWhatsAppOrdering: true,
      onboarding: true,
    },
  });

  await createSeedUserWithCredential({
    email: "emprendedor@luma.co",
    passwordHash,
    name: "Valeria Mendoza",
    tenantId: tPaid.id,
    role: "OWNER",
  });

  await prisma.subscription.create({
    data: {
      tenantId: tPaid.id,
      planId: emprendedorPlan.id,
      status: "ACTIVE",
      currentPeriodStart: now,
      currentPeriodEnd: in30Days,
    },
  });

  const c2 = await prisma.catalog.create({ data: { tenantId: tPaid.id, name: "Línea Botánica" } });
  await seedCategoriesAndProducts(tPaid.id, c2.id, [
    {
      name: "Skincare",
      products: [
        { name: "Sérum Vitamina C + Niacinamida", price: 112000, isHighlighted: true },
        { name: "Limpiador Facial Suave", price: 68000 },
      ],
    },
  ]);

  console.log("Seed completado:");
  console.log("  - SuperAdmin: admin@luma.co (luma1234)");
  console.log("  - Demo:       demo@luma.co /atelier-norte (luma1234)");
  console.log("  - Pago:       emprendedor@luma.co /casa-botanica (luma1234)");
}

main()
  .catch((e) => {
    console.error("Error en seed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
