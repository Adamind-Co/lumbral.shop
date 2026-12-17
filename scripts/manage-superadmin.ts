/**
 * Script de gestión de Super Administradores para Luma SaaS
 *
 * Uso:
 * 1. Listar superadmins:
 *    npx tsx -r dotenv/config scripts/manage-superadmin.ts list
 *
 * 2. Promover un usuario existente a Super Admin:
 *    npx tsx -r dotenv/config scripts/manage-superadmin.ts promote <email>
 *
 * 3. Crear un nuevo Super Admin:
 *    npx tsx -r dotenv/config scripts/manage-superadmin.ts create <email> <password> <nombre>
 */

import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { hashPassword } from "better-auth/crypto";
import { randomUUID } from "crypto";
import { getEnv } from "../lib/config/env";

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

async function listSuperAdmins() {
  console.log("\n--- Super Administradores Registrados ---");
  const users = await prisma.user.findMany({
    where: { role: "SUPERADMIN" },
    include: { tenant: true },
  });

  if (users.length === 0) {
    console.log("No hay usuarios con rol SUPERADMIN en la base de datos.");
  } else {
    users.forEach((u) => {
      const tenantLabel = u.tenant ? `${u.tenant.name} (${u.tenant.slug})` : "Sin tenant";
      console.log(`• ${u.name} (${u.email}) — Tenant asignado: ${tenantLabel}`);
    });
  }

  if (env.auth.superadminEmails.length > 0) {
    console.log(`\nEmails configurados en SUPERADMIN_EMAILS (.env): ${env.auth.superadminEmails.join(", ")}`);
  }
}

async function promoteToSuperAdmin(email: string) {
  const normalized = email.toLowerCase().trim();
  const existing = await prisma.user.findUnique({
    where: { email: normalized },
  });

  if (!existing) {
    console.error(`\n❌ Error: No se encontró ningún usuario con el correo "${normalized}".`);
    console.log("Usa 'create' para crear una cuenta nueva.");
    return;
  }

  await prisma.user.update({
    where: { email: normalized },
    data: { role: "SUPERADMIN" },
  });

  console.log(`\n✅ ¡Éxito! El usuario "${normalized}" ahora tiene rol SUPERADMIN.`);
}

async function createSuperAdmin(email: string, password: string, name: string) {
  const normalizedEmail = email.toLowerCase().trim();

  // 1. Ensure or find platform system tenant
  let systemTenant = await prisma.tenant.findFirst({
    where: { slug: "luma-platform" },
  });

  if (!systemTenant) {
    const starterPlan =
      (await prisma.plan.findUnique({ where: { key: "EMPRENDEDOR" } })) ??
      (await prisma.plan.findFirst());
    systemTenant = await prisma.tenant.create({
      data: {
        name: "Luma Platform HQ",
        slug: "luma-platform",
        country: env.defaultCountry,
        onboarding: true,
      },
    });

    if (starterPlan) {
      await prisma.subscription.create({
        data: {
          tenantId: systemTenant.id,
          planId: starterPlan.id,
          status: "ACTIVE",
        },
      });
    }
  }

  const passwordHash = await hashPassword(password);
  const existingUser = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });

  const userId = existingUser?.id || randomUUID();

  await prisma.$transaction(async (tx) => {
    await tx.user.upsert({
      where: { email: normalizedEmail },
      update: {
        role: "SUPERADMIN",
        name,
        emailVerified: true,
      },
      create: {
        id: userId,
        email: normalizedEmail,
        name,
        emailVerified: true,
        tenantId: systemTenant.id,
        role: "SUPERADMIN",
      },
    });

    const credentialAccount = await tx.account.findFirst({
      where: { userId, providerId: "credential" },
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

  console.log(`\n✅ ¡Super Administrador creado exitosamente!`);
  console.log(`• Email: ${normalizedEmail}`);
  console.log(`• Nombre: ${name}`);
  console.log(`• Rol: SUPERADMIN`);
  console.log(`• Inicia sesión en /login y accede a la ruta ofuscada: /a/g/s`);
}

async function main() {
  const args = process.argv.slice(2);
  const command = args[0]?.toLowerCase() || "list";

  if (command === "list") {
    await listSuperAdmins();
  } else if (command === "promote") {
    const email = args[1];
    if (!email) {
      console.error("Debes especificar el email a promover: npx tsx scripts/manage-superadmin.ts promote <email>");
      process.exit(1);
    }
    await promoteToSuperAdmin(email);
  } else if (command === "create") {
    const email = args[1];
    const password = args[2];
    const name = args[3] || "Super Administrador";
    if (!email || !password || password.length < 8) {
      console.error("Uso: npx tsx scripts/manage-superadmin.ts create <email> <password(min 8)> [nombre]");
      process.exit(1);
    }
    await createSuperAdmin(email, password, name);
  } else {
    console.log("Comandos disponibles: list | promote <email> | create <email> <password> [nombre]");
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
