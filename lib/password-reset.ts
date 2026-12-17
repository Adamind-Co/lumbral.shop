import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { withPlatformAdmin } from "@/lib/db/rls";
import { getEnv } from "@/lib/config/env";

export const ADMIN_RESET_IDENTIFIER_PREFIX = "admin-password-reset:";

export function hashResetToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

/**
 * Generates a single-use SHA-256 hashed password reset token in `Verification`.
 * Must ONLY be invoked after verifying `SUPERADMIN` authorization.
 */
export async function createAdminPasswordResetToken(params: {
  userId: string;
}): Promise<{
  verificationId: string;
  rawToken: string;
  expiresAt: Date;
  expiresMinutes: number;
  user: { id: string; email: string; name: string };
  subscriptionId: string | null;
}> {
  const rawToken = randomBytes(32).toString("base64url");
  const tokenHash = hashResetToken(rawToken);
  const expiresMinutes = getEnv().email.passwordResetTtlMinutes;
  const expiresAt = new Date(Date.now() + expiresMinutes * 60 * 1000);

  return withPlatformAdmin(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: params.userId },
      include: { tenant: { include: { subscription: true } } },
    });

    if (!user) {
      throw new Error("Usuario no encontrado");
    }

    const identifier = `${ADMIN_RESET_IDENTIFIER_PREFIX}${user.id}`;
    await tx.verification.deleteMany({
      where: { identifier },
    });

    const verification = await tx.verification.create({
      data: {
        identifier,
        value: tokenHash,
        expiresAt,
      },
    });

    return {
      verificationId: verification.id,
      rawToken,
      expiresAt,
      expiresMinutes,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
      },
      subscriptionId: user.tenant?.subscription?.id ?? null,
    };
  });
}

/**
 * Deletes a pending reset token (e.g. if Resend delivery fails).
 */
export async function revokePasswordResetToken(verificationId: string): Promise<void> {
  if (!verificationId) return;
  await withPlatformAdmin((tx) =>
    tx.verification.deleteMany({
      where: { id: verificationId },
    })
  ).catch(() => {});
}

/**
 * Checks whether a raw admin-issued reset token currently exists and is unexpired.
 */
export async function validateAdminPasswordResetToken(
  rawToken: string
): Promise<{ valid: true } | { valid: false }> {
  const normalized = rawToken?.trim();
  if (!normalized || normalized.length < 20) {
    return { valid: false };
  }

  const record = await withPlatformAdmin((tx) =>
    tx.verification.findFirst({
      where: {
        value: hashResetToken(normalized),
        identifier: { startsWith: ADMIN_RESET_IDENTIFIER_PREFIX },
        expiresAt: { gt: new Date() },
      },
      select: { id: true },
    })
  );

  return record ? { valid: true } : { valid: false };
}

/**
 * Atomically consumes a valid admin-issued reset token, updates the user's Better Auth
 * credential password (`scrypt` + random per-password salt), and revokes active sessions.
 */
export async function consumeAdminPasswordResetTokenAndUpdatePassword(params: {
  rawToken: string;
  newPassword: string;
}): Promise<{ userId: string; email: string }> {
  const normalizedToken = params.rawToken?.trim();
  if (!normalizedToken || normalizedToken.length < 20) {
    throw new Error("El enlace de restablecimiento es inválido o ha expirado.");
  }

  if (!params.newPassword || params.newPassword.length < 8) {
    throw new Error("La contraseña debe tener al menos 8 caracteres");
  }

  const tokenHash = hashResetToken(normalizedToken);
  const passwordHash = await hashPassword(params.newPassword);

  return withPlatformAdmin(async (tx) => {
    const record = await tx.verification.findFirst({
      where: {
        value: tokenHash,
        identifier: { startsWith: ADMIN_RESET_IDENTIFIER_PREFIX },
        expiresAt: { gt: new Date() },
      },
    });

    if (!record) {
      throw new Error("El enlace de restablecimiento es inválido o ha expirado.");
    }

    const deleted = await tx.verification.deleteMany({
      where: { id: record.id },
    });

    if (deleted.count !== 1) {
      throw new Error("El enlace de restablecimiento ya fue utilizado.");
    }

    const userId = record.identifier.slice(ADMIN_RESET_IDENTIFIER_PREFIX.length);
    const user = await tx.user.findUnique({
      where: { id: userId },
      include: { tenant: { include: { subscription: true } } },
    });

    if (!user) {
      throw new Error("Usuario no encontrado");
    }

    const credentialAccount = await tx.account.findFirst({
      where: { userId: user.id, providerId: "credential" },
    });

    if (credentialAccount) {
      await tx.account.update({
        where: { id: credentialAccount.id },
        data: { password: passwordHash },
      });
    } else {
      await tx.account.create({
        data: {
          accountId: user.id,
          providerId: "credential",
          userId: user.id,
          password: passwordHash,
        },
      });
    }

    await tx.session.deleteMany({
      where: { userId: user.id },
    });

    if (user.tenant?.subscription?.id) {
      await tx.billingEvent.create({
        data: {
          subscriptionId: user.tenant.subscription.id,
          type: "USER_PASSWORD_RESET_COMPLETED",
          note: `Contraseña restablecida mediante enlace enviado por administración para ${user.email}`,
          metadata: JSON.stringify({
            action: "USER_PASSWORD_RESET_COMPLETED",
            userId: user.id,
            userEmail: user.email,
          }),
        },
      });
    }

    return {
      userId: user.id,
      email: user.email,
    };
  });
}
