"use server";

import { getSession, revalidateUserSession } from "@/lib/session";
import { assertSuperAdmin } from "@/lib/admin-auth";
import { platformAdminRepository } from "@/lib/repositories/platform-admin.repository";
import { getEnv } from "@/lib/config/env";
import { sendAdminPasswordResetEmail, sendWelcomeEmail } from "@/lib/email";
import { createAdminPasswordResetToken, revokePasswordResetToken } from "@/lib/password-reset";
import { revalidateMenuCache, revalidateTenantCache } from "@/lib/cache";
import { withPlatformAdmin } from "@/lib/db/rls";
import { revalidatePath } from "next/cache";
import type { PlanKey, StaffRole } from "@/lib/types";
import type { TemplateId } from "@/lib/types/landing";

export type AdminActionResult<T = unknown> = {
  success: boolean;
  message: string;
  data?: T;
};

async function verifySuperAdmin() {
  const session = await getSession();
  assertSuperAdmin(session);
  return session!;
}

export async function updateUserRoleAction(params: {
  userId: string;
  newRole: StaffRole;
}): Promise<AdminActionResult> {
  try {
    const session = await verifySuperAdmin();

    await platformAdminRepository.updateUserRole({
      userId: params.userId,
      newRole: params.newRole,
      currentAdminId: session.userId,
      actor: session.email || session.userId,
    });

    revalidateUserSession(params.userId);
    revalidatePath("/a/g/s");
    return { success: true, message: `Rol actualizado a ${params.newRole}` };
  } catch (err) {
    console.error("updateUserRoleAction error:", err);
    return {
      success: false,
      message: err instanceof Error ? err.message : "Error al actualizar rol",
    };
  }
}

export async function updateUserDetailsAction(params: {
  userId: string;
  name: string;
  email: string;
  role?: StaffRole;
}): Promise<AdminActionResult> {
  try {
    const session = await verifySuperAdmin();

    await platformAdminRepository.updateUserDetails({
      userId: params.userId,
      name: params.name,
      email: params.email,
      role: params.role,
      currentAdminId: session.userId,
      actor: session.email || session.userId,
    });

    revalidateUserSession(params.userId);
    revalidatePath("/a/g/s");
    return { success: true, message: "Datos de usuario actualizados" };
  } catch (err) {
    console.error("updateUserDetailsAction error:", err);
    return {
      success: false,
      message: err instanceof Error ? err.message : "Error al actualizar datos",
    };
  }
}

export async function toggleUserBlockedAction(params: {
  userId: string;
  block: boolean;
  reason?: string;
}): Promise<AdminActionResult> {
  try {
    const session = await verifySuperAdmin();

    await platformAdminRepository.toggleUserBlocked({
      userId: params.userId,
      block: params.block,
      reason: params.reason,
      currentAdminId: session.userId,
      actor: session.email || session.userId,
    });

    revalidateUserSession(params.userId);
    revalidatePath("/a/g/s");
    return {
      success: true,
      message: params.block
        ? "Usuario bloqueado y sesiones cerradas"
        : "Usuario desbloqueado",
    };
  } catch (err) {
    console.error("toggleUserBlockedAction error:", err);
    return {
      success: false,
      message: err instanceof Error ? err.message : "Error al cambiar estado del usuario",
    };
  }
}

export async function changeUserPasswordAction(params: {
  userId: string;
  newPassword: string;
}): Promise<AdminActionResult> {
  try {
    const session = await verifySuperAdmin();

    await platformAdminRepository.changeUserPassword({
      userId: params.userId,
      newPassword: params.newPassword,
      actor: session.email || session.userId,
    });

    revalidateUserSession(params.userId);
    revalidatePath("/a/g/s");
    return { success: true, message: "Contraseña actualizada" };
  } catch (err) {
    console.error("changeUserPasswordAction error:", err);
    return {
      success: false,
      message: err instanceof Error ? err.message : "Error al cambiar contraseña",
    };
  }
}

export async function sendPasswordResetEmailAction(params: {
  userId: string;
}): Promise<AdminActionResult> {
  try {
    const session = await verifySuperAdmin();

    const tokenData = await createAdminPasswordResetToken({
      userId: params.userId,
    });

    const baseUrl = getEnv().appUrl.replace(/\/$/, "");
    const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(tokenData.rawToken)}`;

    const emailResult = await sendAdminPasswordResetEmail({
      to: tokenData.user.email,
      name: tokenData.user.name,
      resetUrl,
      expiresMinutes: tokenData.expiresMinutes,
    });

    if (!emailResult.ok) {
      await revokePasswordResetToken(tokenData.verificationId);
      return {
        success: false,
        message: `No se pudo enviar el correo de restablecimiento: ${emailResult.error}`,
      };
    }

    if (tokenData.subscriptionId) {
      await withPlatformAdmin((tx) =>
        tx.billingEvent.create({
          data: {
            subscriptionId: tokenData.subscriptionId!,
            type: "USER_PASSWORD_RESET_EMAIL_SENT",
            note: `Enlace de restablecimiento enviado a ${tokenData.user.email}`,
            metadata: JSON.stringify({
              action: "USER_PASSWORD_RESET_EMAIL_SENT",
              userId: tokenData.user.id,
              userEmail: tokenData.user.email,
              actor: session.email || session.userId,
            }),
          },
        })
      );
    }

    revalidatePath("/a/g/s");
    return {
      success: true,
      message: `Enlace de restablecimiento enviado a ${tokenData.user.email}`,
    };
  } catch (err) {
    console.error("sendPasswordResetEmailAction error:", err);
    return {
      success: false,
      message: err instanceof Error ? err.message : "Error al enviar correo",
    };
  }
}

async function sendWelcomeEmailSafe(params: {
  to: string;
  name: string;
  businessName: string;
  storefrontSlug: string;
  context: string;
}): Promise<boolean> {
  try {
    const emailResult = await sendWelcomeEmail({
      to: params.to,
      name: params.name,
      businessName: params.businessName,
      storefrontSlug: params.storefrontSlug,
    });
    if (!emailResult.ok) {
      console.warn(`${params.context}: welcome email not delivered:`, emailResult.error);
      return false;
    }
    return true;
  } catch (emailErr) {
    console.warn(`${params.context}: welcome email exception:`, emailErr);
    return false;
  }
}

export async function createAccountForTenantAction(params: {
  tenantId?: string | null;
  email: string;
  password: string;
  name: string;
  role: StaffRole;
}): Promise<AdminActionResult> {
  try {
    const session = await verifySuperAdmin();

    const created = await platformAdminRepository.createAccountForTenant({
      tenantId: params.tenantId || null,
      email: params.email,
      password: params.password,
      name: params.name,
      role: params.role,
      actor: session.email || session.userId,
    });

    if (!created.tenantSlug) {
      revalidatePath("/a/g/s");
      return {
        success: true,
        message: "Cuenta de Super Admin creada (acceso directo al panel)",
      };
    }

    const delivered = await sendWelcomeEmailSafe({
      to: created.email,
      name: created.name,
      businessName: created.tenantName,
      storefrontSlug: created.tenantSlug,
      context: "createAccountForTenantAction",
    });

    revalidatePath("/a/g/s");
    return {
      success: true,
      message: delivered
        ? "Cuenta creada y correo de bienvenida enviado"
        : "Cuenta creada (no se pudo enviar el correo de bienvenida)",
    };
  } catch (err) {
    console.error("createAccountForTenantAction error:", err);
    return {
      success: false,
      message: err instanceof Error ? err.message : "Error al crear cuenta",
    };
  }
}

export async function deleteUserAction(params: {
  userId: string;
  confirmationEmail: string;
  deleteTenantIfSoleUser?: boolean;
}): Promise<AdminActionResult> {
  try {
    const session = await verifySuperAdmin();

    const res = await platformAdminRepository.deleteUser({
      userId: params.userId,
      confirmationEmail: params.confirmationEmail,
      deleteTenantIfSoleUser: params.deleteTenantIfSoleUser,
      currentAdminId: session.userId,
      actor: session.email || session.userId,
    });

    revalidateUserSession(params.userId);
    if (res.deletedTenantId && res.deletedTenantSlug) {
      revalidateTenantCache(res.deletedTenantSlug);
      revalidateMenuCache(res.deletedTenantId, res.deletedTenantSlug);
    }
    revalidatePath("/a/g/s");
    return {
      success: true,
      message: res.deletedTenantId
        ? "Usuario y tienda eliminados permanentemente"
        : "Cuenta de usuario eliminada",
    };
  } catch (err) {
    console.error("deleteUserAction error:", err);
    return {
      success: false,
      message: err instanceof Error ? err.message : "Error al eliminar usuario",
    };
  }
}

export async function createTenantWithOwnerAction(params: {
  businessName: string;
  slug?: string;
  businessCategory?: string;
  city?: string;
  whatsappNumber?: string;
  ownerName: string;
  ownerEmail: string;
  ownerPassword: string;
  planKey: PlanKey;
  durationDays: number;
  templateId?: TemplateId;
  customPriceCop?: number | null;
  initialPaymentCop?: number;
  paymentNote?: string;
}): Promise<AdminActionResult<{ tenantId: string; slug: string; email: string }>> {
  try {
    const session = await verifySuperAdmin();

    const result = await platformAdminRepository.createTenantWithOwner({
      ...params,
      actor: session.email || session.userId,
    });

    const delivered = await sendWelcomeEmailSafe({
      to: result.owner.email,
      name: result.owner.name,
      businessName: result.tenant.name,
      storefrontSlug: result.tenant.slug,
      context: "createTenantWithOwnerAction",
    });

    revalidatePath("/a/g/s");
    return {
      success: true,
      message: delivered
        ? `Cliente "${result.tenant.name}" (/${result.tenant.slug}) creado y bienvenida enviada`
        : `Cliente "${result.tenant.name}" (/${result.tenant.slug}) creado`,
      data: {
        tenantId: result.tenant.id,
        slug: result.tenant.slug,
        email: result.owner.email,
      },
    };
  } catch (err) {
    console.error("createTenantWithOwnerAction error:", err);
    return {
      success: false,
      message: err instanceof Error ? err.message : "Error al crear cliente",
    };
  }
}
