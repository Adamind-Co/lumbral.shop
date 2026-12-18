/**
 * Script de gestión de Super Administradores para Luma SaaS
 *
 * Los Super Administradores no pertenecen a ninguna tienda (`tenantId: null`)
 * y acceden directamente al panel maestro (`/a/g/s`).
 *
 * Uso:
 * 1. Listar superadmins:
 *    npx tsx -r dotenv/config scripts/manage-superadmin.ts list
 *
 * 2. Promover un usuario existente a Super Admin (agrega `--detach` para desvincularlo de su tienda):
 *    npx tsx -r dotenv/config scripts/manage-superadmin.ts promote <email> [--detach]
 *
 * 3. Desvincular de cualquier tienda un Super Admin existente:
 *    npx tsx -r dotenv/config scripts/manage-superadmin.ts detach <email>
 *
 * 4. Crear o actualizar un Super Admin independiente:
 *    npx tsx -r dotenv/config scripts/manage-superadmin.ts create <email> <password> <nombre>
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

const env = getEnv();

let connectionString = process.env.DIRECT_URL?.trim() || env.database.url;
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

async function runAsPlatformAdmin<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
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

async function listSuperAdmins() {
  console.log("\n--- Super Administradores Registrados ---");
  const users = await runAsPlatformAdmin((tx) =>
    tx.user.findMany({
      where: { role: "SUPERADMIN" },
      include: { tenant: true },
    })
  );

  if (users.length === 0) {
    console.log("No hay usuarios con rol SUPERADMIN en la base de datos.");
  } else {
    users.forEach((u) => {
      const tenantLabel = u.tenant
        ? `${u.tenant.name} (${u.tenant.slug})`
        : "Solo panel admin (sin tienda)";
      console.log(`• ${u.name} (${u.email}) — ${tenantLabel}`);
    });
  }

  if (env.auth.superadminEmails.length > 0) {
    console.log(
      `\nEmails configurados en SUPERADMIN_EMAILS (.env): ${env.auth.superadminEmails.join(", ")}`
    );
  }
}

async function promoteToSuperAdmin(email: string, detachStore: boolean) {
  const normalized = email.toLowerCase().trim();
  const updated = await runAsPlatformAdmin(async (tx) => {
    const existing = await tx.user.findUnique({
      where: { email: normalized },
      select: { id: true },
    });
    if (!existing) return false;

    await tx.user.update({
      where: { email: normalized },
      data: {
        role: "SUPERADMIN",
        ...(detachStore ? { tenantId: null } : {}),
      },
    });
    return true;
  });

  if (!updated) {
    console.error(`\n❌ Error: No se encontró ningún usuario con el correo "${normalized}".`);
    console.log("Usa 'create' para crear una cuenta nueva.");
    return;
  }

  console.log(
    `\n✅ ¡Éxito! El usuario "${normalized}" ahora tiene rol SUPERADMIN${
      detachStore ? " y fue desvinculado de su tienda (tenantId: null)" : ""
    }.`
  );
}

async function detachStoreFromSuperAdmin(email: string) {
  const normalized = email.toLowerCase().trim();
  const result = await runAsPlatformAdmin(async (tx) => {
    const existing = await tx.user.findUnique({
      where: { email: normalized },
      include: { tenant: { select: { id: true, slug: true, _count: { select: { users: true } } } } },
    });

    if (!existing) {
      return { status: "not_found" as const };
    }
    if (existing.role !== "SUPERADMIN") {
      return { status: "wrong_role" as const, role: existing.role };
    }

    await tx.user.update({
      where: { id: existing.id },
      data: { tenantId: null },
    });

    return { status: "ok" as const, previousTenant: existing.tenant };
  });

  if (result.status === "not_found") {
    console.error(`\n❌ Error: No se encontró ningún usuario con el correo "${normalized}".`);
    return;
  }

  if (result.status === "wrong_role") {
    console.error(
      `\n❌ Error: El usuario "${normalized}" tiene rol ${result.role}, no SUPERADMIN.`
    );
    return;
  }

  console.log(`\n✅ "${normalized}" ahora tiene acceso exclusivo al panel admin (sin tienda).`);
  if (
    result.previousTenant &&
    result.previousTenant.slug === "luma-platform" &&
    result.previousTenant._count.users <= 1
  ) {
    console.log(
      `ℹ️ La tienda técnica anterior "luma-platform" quedó sin usuarios; puedes eliminarla desde /a/g/s si lo deseas.`
    );
  }
}

async function createSuperAdmin(email: string, password: string, name: string) {
  const normalizedEmail = email.toLowerCase().trim();
  const passwordHash = await hashPassword(password);

  await runAsPlatformAdmin(async (tx) => {
    const existingUser = await tx.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });

    const userId = existingUser?.id || randomUUID();

    await tx.user.upsert({
      where: { email: normalizedEmail },
      update: {
        role: "SUPERADMIN",
        name,
        emailVerified: true,
        tenantId: null,
        isBlocked: false,
      },
      create: {
        id: userId,
        email: normalizedEmail,
        name,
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

  console.log(`\n✅ ¡Super Administrador creado exitosamente!`);
  console.log(`• Email: ${normalizedEmail}`);
  console.log(`• Nombre: ${name}`);
  console.log(`• Rol: SUPERADMIN (sin tienda asignada)`);
  console.log(`• Inicia sesión en /login y accederás directamente a /a/g/s`);
}

async function main() {
  const args = process.argv.slice(2);
  const command = args[0]?.toLowerCase() || "list";

  if (command === "list") {
    await listSuperAdmins();
  } else if (command === "promote") {
    const email = args[1];
    const detachStore = args.includes("--detach");
    if (!email) {
      console.error(
        "Debes especificar el email a promover: npx tsx scripts/manage-superadmin.ts promote <email> [--detach]"
      );
      process.exit(1);
    }
    await promoteToSuperAdmin(email, detachStore);
  } else if (command === "detach") {
    const email = args[1];
    if (!email) {
      console.error(
        "Debes especificar el email: npx tsx scripts/manage-superadmin.ts detach <email>"
      );
      process.exit(1);
    }
    await detachStoreFromSuperAdmin(email);
  } else if (command === "create") {
    const email = args[1];
    const password = args[2];
    const name = args[3] || "Super Administrador";
    if (!email || !password || password.length < 8) {
      console.error(
        "Uso: npx tsx scripts/manage-superadmin.ts create <email> <password(min 8)> [nombre]"
      );
      process.exit(1);
    }
    await createSuperAdmin(email, password, name);
  } else {
    console.log(
      "Comandos disponibles: list | promote <email> [--detach] | detach <email> | create <email> <password> [nombre]"
    );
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
