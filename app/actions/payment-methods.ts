"use server";

import { getSession } from "@/lib/session";
import { isSuperAdmin } from "@/lib/admin-auth";
import { paymentMethodRepository } from "@/lib/repositories/payment-method.repository";
import { revalidatePaymentMethodsCache } from "@/lib/cache";
import { sanitizeSafeUrl } from "@/lib/storefront/core/landing-schema";
import type { PaymentMethodDefinition } from "@/lib/types/landing";

async function requireSuperAdmin() {
  const session = await getSession();
  if (!session || !isSuperAdmin(session)) {
    return null;
  }
  return session;
}

export async function createPaymentMethodAction(input: {
  id?: string;
  label: string;
  logoUrl?: string | null;
}): Promise<{
  success: boolean;
  message: string;
  method?: PaymentMethodDefinition;
}> {
  const admin = await requireSuperAdmin();
  if (!admin) {
    return { success: false, message: "No autorizado." };
  }

  try {
    const safeLogo = input.logoUrl ? sanitizeSafeUrl(input.logoUrl) : null;
    const result = await paymentMethodRepository.create({
      id: input.id,
      label: input.label,
      logoUrl: safeLogo,
    });

    if (result.success) {
      revalidatePaymentMethodsCache();
    }
    return result;
  } catch (error) {
    console.error("Error creating payment method:", error);
    return { success: false, message: "No se pudo crear el medio de pago." };
  }
}

export async function updatePaymentMethodAction(
  id: string,
  patch: {
    label?: string;
    logoUrl?: string | null;
    isActive?: boolean;
    sortOrder?: number;
  }
): Promise<{
  success: boolean;
  message: string;
  method?: PaymentMethodDefinition;
}> {
  const admin = await requireSuperAdmin();
  if (!admin) {
    return { success: false, message: "No autorizado." };
  }

  try {
    const sanitizedPatch = {
      ...patch,
      ...(patch.logoUrl !== undefined
        ? { logoUrl: patch.logoUrl ? sanitizeSafeUrl(patch.logoUrl) : null }
        : {}),
    };

    const result = await paymentMethodRepository.update(id, sanitizedPatch);
    if (result.success) {
      revalidatePaymentMethodsCache();
    }
    return result;
  } catch (error) {
    console.error("Error updating payment method:", error);
    return { success: false, message: "No se pudo actualizar el medio de pago." };
  }
}

export async function deletePaymentMethodAction(id: string): Promise<{
  success: boolean;
  message: string;
}> {
  const admin = await requireSuperAdmin();
  if (!admin) {
    return { success: false, message: "No autorizado." };
  }

  try {
    const result = await paymentMethodRepository.delete(id);
    if (result.success) {
      revalidatePaymentMethodsCache();
    }
    return result;
  } catch (error) {
    console.error("Error deleting payment method:", error);
    return { success: false, message: "No se pudo eliminar el medio de pago." };
  }
}
