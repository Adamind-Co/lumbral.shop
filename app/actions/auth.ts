"use server";

import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { withPlatformAdmin } from "@/lib/db/rls";
import { revalidateUserSession } from "@/lib/session";
import { isDatabaseUnavailableError } from "@/lib/db-errors";
import { consumeAdminPasswordResetTokenAndUpdatePassword } from "@/lib/password-reset";
import { checkRateLimit, extractClientIpFromHeaders } from "@/lib/rate-limit";
import { resolveSafeRedirectPath } from "@/lib/auth-redirect";

const DB_UNAVAILABLE_MESSAGE =
  "No pudimos conectarnos con nuestros servidores. Por favor intenta de nuevo en unos minutos.";

export type AuthActionResult =
  | {
      errors?: Record<string, string[]>;
      message?: string;
      success?: boolean;
      redirectUrl?: string;
    }
  | undefined;

export async function loginAction(
  _prev: AuthActionResult,
  formData: FormData
): Promise<AuthActionResult> {
  const email = (formData.get("email") as string)?.trim().toLowerCase();
  const password = formData.get("password") as string;
  const redirectTarget = resolveSafeRedirectPath(formData.get("redirect") as string | null);

  if (!email || !password) {
    return { errors: { email: ["Email y contraseña requeridos"] } };
  }

  const reqHeaders = await headers();
  const ip = extractClientIpFromHeaders(reqHeaders);
  const rl = checkRateLimit({
    namespace: "auth-login",
    key: `${ip}:${email}`,
    limit: 10,
    windowMs: 5 * 60 * 1000,
  });
  if (!rl.allowed) {
    return {
      errors: {
        email: [
          `Demasiados intentos. Intenta nuevamente en ${rl.retryAfterSeconds} segundos.`,
        ],
      },
    };
  }

  try {
    const result = await auth.api.signInEmail({
      body: { email, password },
      headers: reqHeaders,
    });

    if (!result?.user) {
      return { errors: { email: ["Credenciales incorrectas. Verifica tu email y contraseña."] } };
    }

    const dbUser = await withPlatformAdmin((tx) =>
      tx.user.findUnique({
        where: { id: result.user.id },
        select: { isBlocked: true, role: true, tenantId: true },
      })
    );

    if (dbUser?.isBlocked) {
      return {
        errors: {
          email: ["Tu cuenta está bloqueada. Contacta al equipo de soporte."],
        },
      };
    }

    await withPlatformAdmin((tx) =>
      tx.user.update({
        where: { id: result.user.id },
        data: { lastLoginAt: new Date() },
      })
    );

    revalidateUserSession(result.user.id);
    const finalRedirect =
      dbUser?.role === "SUPERADMIN" &&
      !dbUser.tenantId &&
      redirectTarget.startsWith("/dashboard")
        ? "/a/g/s"
        : redirectTarget;
    return { success: true, redirectUrl: finalRedirect };
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return { message: DB_UNAVAILABLE_MESSAGE };
    }
    return { errors: { email: ["Credenciales incorrectas. Verifica tu email y contraseña."] } };
  }
}

export async function completePasswordResetAction(
  _prev: AuthActionResult,
  formData: FormData
): Promise<AuthActionResult> {
  const token = (formData.get("token") as string)?.trim() || "";
  const password = (formData.get("password") as string) || "";
  const confirmPassword = (formData.get("confirmPassword") as string) || "";

  if (!token) {
    return { message: "El enlace de restablecimiento es inválido o ha expirado." };
  }

  const reqHeaders = await headers();
  const ip = extractClientIpFromHeaders(reqHeaders);
  const rl = checkRateLimit({
    namespace: "auth-reset",
    key: ip,
    limit: 5,
    windowMs: 15 * 60 * 1000,
  });
  if (!rl.allowed) {
    return {
      message: `Demasiados intentos. Intenta nuevamente en ${rl.retryAfterSeconds} segundos.`,
    };
  }

  const errors: Record<string, string[]> = {};
  if (password.length < 8) {
    errors.password = ["La contraseña debe tener al menos 8 caracteres"];
  }
  if (password !== confirmPassword) {
    errors.confirmPassword = ["Las contraseñas no coinciden"];
  }
  if (Object.keys(errors).length > 0) {
    return { errors };
  }

  try {
    const result = await consumeAdminPasswordResetTokenAndUpdatePassword({
      rawToken: token,
      newPassword: password,
    });

    revalidateUserSession(result.userId);
    return {
      success: true,
      message: "Tu contraseña ha sido actualizada correctamente. Ya puedes iniciar sesión.",
    };
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return { message: DB_UNAVAILABLE_MESSAGE };
    }
    return {
      message:
        error instanceof Error
          ? error.message
          : "El enlace de restablecimiento es inválido o ha expirado.",
    };
  }
}
