/**
 * Prisma Seed — Luma / Lumbral Dev Data
 * Run: npx prisma db seed (or npm run db:seed)
 *
 * Seeds 4 Plans (EMPRENDEDOR, CRECIMIENTO, NEGOCIO_PRO, A_MEDIDA)
 * and 4 Demo Storefronts (1 per plan) with Better Auth credentials.
 */

import { PrismaClient } from "../generated/prisma/client";
import { hashPassword } from "better-auth/crypto";
import { randomUUID } from "crypto";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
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
  tenantId: string;
  role?: string;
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
  const createdProducts: { id: string; name: string; price: number }[] = [];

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
      const product = await prisma.product.create({
        data: {
          categoryId: cat.id,
          name: prodDef.name,
          slug: slugify(prodDef.name),
          description: prodDef.description ?? null,
          price: prodDef.price,
          isHighlighted: prodDef.isHighlighted ?? false,
          sortOrder: pIdx + 1,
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
      createdProducts.push({ id: product.id, name: product.name, price: product.price });
    }
  }

  return createdProducts;
}

const DEMO_SLUGS = ["atelier-norte", "aura-studio", "krono-tech", "casa-botanica"];
const DEMO_EMAILS = [
  "admin@luma.co",
  "emprendedor@luma.co",
  "crecimiento@luma.co",
  "pro@luma.co",
  "medida@luma.co",
];

async function main() {
  console.log("Seeding Luma dev database (4 planes + 4 tiendas de prueba con Better Auth)...");

  const existingDemoTenants = await prisma.tenant.findMany({
    where: { slug: { in: DEMO_SLUGS } },
    select: { id: true },
  });
  const demoTenantIds = existingDemoTenants.map((t) => t.id);

  if (demoTenantIds.length > 0) {
    await prisma.billingEvent.deleteMany({ where: { subscription: { tenantId: { in: demoTenantIds } } } });
    await prisma.tenantFeatureOverride.deleteMany({ where: { tenantId: { in: demoTenantIds } } });
    await prisma.orderItem.deleteMany({ where: { order: { tenantId: { in: demoTenantIds } } } });
    await prisma.order.deleteMany({ where: { tenantId: { in: demoTenantIds } } });
    await prisma.businessHour.deleteMany({ where: { tenantId: { in: demoTenantIds } } });
    await prisma.productOption.deleteMany({
      where: { group: { product: { category: { catalog: { tenantId: { in: demoTenantIds } } } } } },
    });
    await prisma.productOptionGroup.deleteMany({
      where: { product: { category: { catalog: { tenantId: { in: demoTenantIds } } } } },
    });
    await prisma.product.deleteMany({
      where: { category: { catalog: { tenantId: { in: demoTenantIds } } } },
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

  // ─── 1. PLANS ───────────────────────────────────────────────────────────────
  const emprendedorPlan = await prisma.plan.upsert({
    where: { key: "EMPRENDEDOR" },
    update: {
      label: "Emprendedor",
      tag: "INICIAL",
      description: "Tu tienda digital lista en minutos para empezar a vender por WhatsApp.",
      priceMonthly: 0,
      maxProducts: 30,
      maxStaff: 1,
      maxCatalogs: 1,
      analyticsDays: 7,
      hasAI: false,
      hasInventory: false,
      hasMultiLanguage: false,
      hasExportPDF: false,
      hasExportExcel: false,
      hasCustomBranding: false,
      hasWhatsApp: true,
      hasPrioritySupport: false,
      sortOrder: 0,
      isActive: true,
    },
    create: {
      key: "EMPRENDEDOR",
      label: "Emprendedor",
      tag: "INICIAL",
      description: "Tu tienda digital lista en minutos para empezar a vender por WhatsApp.",
      priceMonthly: 0,
      maxProducts: 30,
      maxStaff: 1,
      maxCatalogs: 1,
      analyticsDays: 7,
      hasAI: false,
      hasInventory: false,
      hasMultiLanguage: false,
      hasExportPDF: false,
      hasExportExcel: false,
      hasCustomBranding: false,
      hasWhatsApp: true,
      hasPrioritySupport: false,
      sortOrder: 0,
      isActive: true,
    },
  });

  const crecimientoPlan = await prisma.plan.upsert({
    where: { key: "CRECIMIENTO" },
    update: {
      label: "Crecimiento",
      tag: "ESENCIAL",
      description: "Catálogo ilimitado, variantes avanzadas y personalización de marca.",
      priceMonthly: 39900,
      priceYearly: 399000,
      maxProducts: -1,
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
      sortOrder: 1,
      isActive: true,
    },
    create: {
      key: "CRECIMIENTO",
      label: "Crecimiento",
      tag: "ESENCIAL",
      description: "Catálogo ilimitado, variantes avanzadas y personalización de marca.",
      priceMonthly: 39900,
      priceYearly: 399000,
      maxProducts: -1,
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
      sortOrder: 1,
      isActive: true,
    },
  });

  const negocioProPlan = await prisma.plan.upsert({
    where: { key: "NEGOCIO_PRO" },
    update: {
      label: "Negocio Pro",
      tag: "PRO",
      description: "E-commerce completo con analítica avanzada, inventario y soporte prioritario.",
      priceMonthly: 79900,
      priceYearly: 799000,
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
      sortOrder: 2,
      isActive: true,
    },
    create: {
      key: "NEGOCIO_PRO",
      label: "Negocio Pro",
      tag: "PRO",
      description: "E-commerce completo con analítica avanzada, inventario y soporte prioritario.",
      priceMonthly: 79900,
      priceYearly: 799000,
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
      sortOrder: 2,
      isActive: true,
    },
  });

  const aMedidaPlan = await prisma.plan.upsert({
    where: { key: "A_MEDIDA" },
    update: {
      label: "A Medida",
      tag: "A MEDIDA",
      description: "Infraestructura dedicada, múltiples catálogos y límites personalizados.",
      priceMonthly: 149900,
      priceYearly: 1499000,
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
      sortOrder: 3,
      isActive: true,
    },
    create: {
      key: "A_MEDIDA",
      label: "A Medida",
      tag: "A MEDIDA",
      description: "Infraestructura dedicada, múltiples catálogos y límites personalizados.",
      priceMonthly: 149900,
      priceYearly: 1499000,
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
      sortOrder: 3,
      isActive: true,
    },
  });

  const passwordHash = await hashPassword("luma1234");

  // ─── 2. TENANT 1: EMPRENDEDOR ───────────────────────────────────────────────
  const t1 = await prisma.tenant.create({
    data: {
      name: "Atelier Norte",
      slug: "atelier-norte",
      businessCategory: "FASHION",
      description: "Prendas esenciales de lino y algodón orgánico (Demo Plan Emprendedor)",
      phone: "+57 310 555 0001",
      city: "Bogotá",
      brandColor: "#1E293B",
      isMenuOnly: true,
      allowWhatsAppOrdering: true,
      whatsappNumber: "+573105550001",
      onboarding: true,
    },
  });

  await createSeedUserWithCredential({
    email: "admin@luma.co",
    passwordHash,
    name: "Carlos Gómez (Admin)",
    tenantId: t1.id,
    role: "SUPERADMIN",
  });
  await createSeedUserWithCredential({
    email: "emprendedor@luma.co",
    passwordHash,
    name: "Carlos Gómez (Emprendedor)",
    tenantId: t1.id,
  });

  await prisma.subscription.create({
    data: { tenantId: t1.id, planId: emprendedorPlan.id, status: "ACTIVE" },
  });

  const c1 = await prisma.catalog.create({ data: { tenantId: t1.id, name: "Colección Esencial" } });
  await seedCategoriesAndProducts(c1.id, [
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

  // ─── 3. TENANT 2: CRECIMIENTO ───────────────────────────────────────────────
  const t2 = await prisma.tenant.create({
    data: {
      name: "Aura Studio",
      slug: "aura-studio",
      businessCategory: "HOME_DECOR",
      description: "Cerámica artesanal y objetos de diseño para el hogar (Demo Plan Crecimiento)",
      phone: "+57 310 555 0002",
      city: "Medellín",
      brandColor: "#8B5CF6",
      isMenuOnly: true,
      allowWhatsAppOrdering: true,
      whatsappNumber: "+573105550002",
      onboarding: true,
    },
  });

  await createSeedUserWithCredential({
    email: "crecimiento@luma.co",
    passwordHash,
    name: "Laura Restrepo (Crecimiento)",
    tenantId: t2.id,
  });

  await prisma.subscription.create({
    data: { tenantId: t2.id, planId: crecimientoPlan.id, status: "ACTIVE" },
  });

  const c2 = await prisma.catalog.create({ data: { tenantId: t2.id, name: "Catálogo Hogar" } });
  await seedCategoriesAndProducts(c2.id, [
    {
      name: "Cerámica",
      products: [
        { name: "Vaso Gres Mineral", price: 48000, isHighlighted: true },
        { name: "Jarra Terracota", price: 115000 },
      ],
    },
  ]);

  // ─── 4. TENANT 3: NEGOCIO PRO ───────────────────────────────────────────────
  const t3 = await prisma.tenant.create({
    data: {
      name: "Krono Tech",
      slug: "krono-tech",
      businessCategory: "ELECTRONICS",
      description: "Accesorios minimalistas de escritorio y tecnología (Demo Plan Negocio Pro)",
      phone: "+57 310 555 0003",
      city: "Cali",
      brandColor: "#0F172A",
      isMenuOnly: false,
      allowWhatsAppOrdering: true,
      whatsappNumber: "+573105550003",
      onboarding: true,
    },
  });

  await createSeedUserWithCredential({
    email: "pro@luma.co",
    passwordHash,
    name: "Marco Rossi (Negocio Pro)",
    tenantId: t3.id,
  });

  await prisma.subscription.create({
    data: { tenantId: t3.id, planId: negocioProPlan.id, status: "ACTIVE" },
  });

  const c3 = await prisma.catalog.create({ data: { tenantId: t3.id, name: "Hardware & Setup" } });
  const proProducts = await seedCategoriesAndProducts(c3.id, [
    {
      name: "Periféricos",
      products: [
        { name: "Teclado Mecánico 75%", price: 389000, isHighlighted: true },
        { name: "Desk Mat Cuero Vegano", price: 95000 },
      ],
    },
  ]);

  if (proProducts.length > 0) {
    await prisma.order.create({
      data: {
        tenantId: t3.id,
        type: "DELIVERY",
        status: "PENDING",
        orderNumber: 1,
        customerName: "Sofía Martínez",
        customerPhone: "+57 300 123 4567",
        deliveryAddress: "Cra 43A # 14-20",
        subtotal: proProducts[0].price,
        total: proProducts[0].price,
        items: {
          create: [
            {
              productId: proProducts[0].id,
              productName: proProducts[0].name,
              price: proProducts[0].price,
              quantity: 1,
              subtotal: proProducts[0].price,
            },
          ],
        },
      },
    });
  }

  // ─── 5. TENANT 4: A MEDIDA ──────────────────────────────────────────────────
  const t4 = await prisma.tenant.create({
    data: {
      name: "Casa Botánica",
      slug: "casa-botanica",
      businessCategory: "BEAUTY",
      description: "Cosmética natural y cuidado de piel botánico (Demo Plan A Medida)",
      phone: "+57 310 555 0004",
      city: "Bogotá",
      brandColor: "#059669",
      isMenuOnly: false,
      allowWhatsAppOrdering: true,
      whatsappNumber: "+573105550004",
      onboarding: true,
    },
  });

  await createSeedUserWithCredential({
    email: "medida@luma.co",
    passwordHash,
    name: "Valeria Mendoza (A Medida)",
    tenantId: t4.id,
  });

  await prisma.subscription.create({
    data: { tenantId: t4.id, planId: aMedidaPlan.id, status: "ACTIVE" },
  });

  const c4 = await prisma.catalog.create({ data: { tenantId: t4.id, name: "Línea Botánica" } });
  await seedCategoriesAndProducts(c4.id, [
    {
      name: "Skincare",
      products: [
        { name: "Sérum Vitamina C + Niacinamida", price: 112000, isHighlighted: true },
        { name: "Limpiador Facial Suave", price: 68000 },
      ],
    },
  ]);

  console.log("Seed completado exitosamente (Luma / Lumbral + Better Auth):");
  console.log("  1. [EMPRENDEDOR]  Atelier Norte (/atelier-norte) -> emprendedor@luma.co / admin@luma.co (luma1234)");
  console.log("  2. [CRECIMIENTO]  Aura Studio   (/aura-studio)   -> crecimiento@luma.co (luma1234)");
  console.log("  3. [NEGOCIO_PRO]  Krono Tech    (/krono-tech)    -> pro@luma.co (luma1234)");
  console.log("  4. [A_MEDIDA]     Casa Botánica (/casa-botanica) -> medida@luma.co (luma1234)");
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
