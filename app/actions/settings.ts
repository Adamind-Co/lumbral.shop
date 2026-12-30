"use server";

import { getSession, deleteSession } from "@/lib/session";
import { requireTenantPermission } from "@/lib/access/server";
import { tenantRepository } from "@/lib/repositories/tenant.repository";
import { type PlanKey } from "@/lib/types";
import { revalidateTenantCache, revalidateTenantMetaCache, revalidateMenuCache } from "@/lib/cache";
import { sanitizeSafeUrl } from "@/lib/storefront/core/landing-schema";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getEnv } from "@/lib/config/env";

export type SettingsActionResult = {
  success: boolean;
  message: string;
};

const TIME_HH_MM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function sanitizeOptionalExternalUrl(
  raw: string | null | undefined,
  label: string
): { ok: true; value: string | null } | { ok: false; error: string } {
  const trimmed = raw?.trim() || "";
  if (!trimmed) return { ok: true, value: null };
  const safe = sanitizeSafeUrl(trimmed);
  if (!safe || (!safe.startsWith("https://") && !safe.startsWith("http://") && !safe.startsWith("/"))) {
    return {
      ok: false,
      error: `El enlace de ${label} debe comenzar con https:// o http://`,
    };
  }
  return { ok: true, value: safe };
}

export async function changePlanAction(_planKey: PlanKey): Promise<SettingsActionResult> {
  const session = await getSession();
  if (!session) return { success: false, message: "Sesión expirada" };

  return {
    success: false,
    message: "El cambio de plan se gestiona directamente por WhatsApp con nuestro equipo.",
  };
}

export async function updateLocalDataAction(
  formData: FormData
): Promise<SettingsActionResult> {
  const guard = await requireTenantPermission("store.settings");
  if (!guard.ok) return { success: false, message: guard.error };

  const name = formData.get("name") as string;
  const description = formData.get("description") as string;
  const phone = formData.get("phone") as string;
  const address = formData.get("address") as string;
  const city = formData.get("city") as string;
  const hasWhatsapp = formData.has("whatsappNumber");
  const whatsappNumber = formData.get("whatsappNumber") as string | null;

  if (!name?.trim()) {
    return { success: false, message: "El nombre del negocio es requerido" };
  }

  await tenantRepository.updateSettings(guard.session.tenantId, {
    name: name.trim().slice(0, 120),
    description: description?.trim().slice(0, 500) || null,
    phone: phone?.trim().slice(0, 32) || null,
    address: address?.trim().slice(0, 240) || null,
    city: city?.trim().slice(0, 100) || null,
    ...(hasWhatsapp ? { whatsappNumber: whatsappNumber?.trim().slice(0, 32) || null } : {}),
  });

  await revalidateStorefrontAndSettings(guard.session.tenantId);
  return { success: true, message: "¡Datos del negocio actualizados correctamente!" };
}

export async function updateCommercialProfileAction(
  formData: FormData
): Promise<SettingsActionResult> {
  const guard = await requireTenantPermission("store.settings");
  if (!guard.ok) return { success: false, message: guard.error };

  const logoCheck = sanitizeOptionalExternalUrl(formData.get("logoUrl") as string, "logotipo");
  if (!logoCheck.ok) return { success: false, message: logoCheck.error };

  const coverCheck = sanitizeOptionalExternalUrl(formData.get("coverUrl") as string, "portada");
  if (!coverCheck.ok) return { success: false, message: coverCheck.error };

  const igCheck = sanitizeOptionalExternalUrl(formData.get("instagramUrl") as string, "Instagram");
  if (!igCheck.ok) return { success: false, message: igCheck.error };

  const fbCheck = sanitizeOptionalExternalUrl(formData.get("facebookUrl") as string, "Facebook");
  if (!fbCheck.ok) return { success: false, message: fbCheck.error };

  const ttCheck = sanitizeOptionalExternalUrl(formData.get("tiktokUrl") as string, "TikTok");
  if (!ttCheck.ok) return { success: false, message: ttCheck.error };

  const webCheck = sanitizeOptionalExternalUrl(formData.get("websiteUrl") as string, "sitio web");
  if (!webCheck.ok) return { success: false, message: webCheck.error };

  const brandColorRaw = (formData.get("brandColor") as string)?.trim() || "#0B3B2E";
  const brandColor = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(brandColorRaw)
    ? brandColorRaw
    : "#0B3B2E";

  await tenantRepository.updateSettings(guard.session.tenantId, {
    logoUrl: logoCheck.value,
    coverUrl: coverCheck.value,
    brandColor,
    instagramUrl: igCheck.value,
    facebookUrl: fbCheck.value,
    tiktokUrl: ttCheck.value,
    websiteUrl: webCheck.value,
  });

  await revalidateStorefrontAndSettings(guard.session.tenantId);
  return { success: true, message: "¡Perfil comercial actualizado correctamente!" };
}

export async function logoutAction(): Promise<void> {
  await deleteSession();
  redirect("/login");
}

export async function updateBusinessHoursAction(
  hours: Array<{ dayOfWeek: number; openTime: string; closeTime: string }>
): Promise<SettingsActionResult> {
  const guard = await requireTenantPermission("store.settings");
  if (!guard.ok) return { success: false, message: guard.error };

  if (!Array.isArray(hours) || hours.length > 21) {
    return { success: false, message: "Formato de horarios inválido" };
  }

  for (const slot of hours) {
    if (
      !Number.isInteger(slot.dayOfWeek) ||
      slot.dayOfWeek < 0 ||
      slot.dayOfWeek > 6 ||
      !TIME_HH_MM_RE.test(slot.openTime) ||
      !TIME_HH_MM_RE.test(slot.closeTime)
    ) {
      return { success: false, message: "Horario inválido. Usa formato HH:MM." };
    }
  }

  try {
    await tenantRepository.updateBusinessHours(guard.session.tenantId, hours);
    await revalidateStorefrontAndSettings(guard.session.tenantId);
    return { success: true, message: "Horarios de atención actualizados" };
  } catch (error) {
    console.error("Failed to update business hours:", error);
    return { success: false, message: "No se pudieron actualizar los horarios" };
  }
}

async function revalidateStorefrontAndSettings(tenantId: string) {
  revalidateTenantMetaCache(tenantId);
  const tenant = await tenantRepository.findById(tenantId);
  if (tenant?.slug) {
    revalidateTenantCache(tenant.slug);
    revalidateMenuCache(tenantId, tenant.slug);
  }
  revalidatePath("/dashboard/tienda/configuraciones/general");
  revalidatePath("/dashboard/tienda/configuraciones/contacto");
  revalidatePath("/dashboard/tienda/configuraciones/enlace");
  revalidatePath("/dashboard/tienda/configuraciones/horarios");
  revalidatePath("/dashboard/inicio");
}

export async function updateStoreGeneralAction(input: {
  name: string;
  description: string;
  logoUrl: string;
}): Promise<SettingsActionResult> {
  const guard = await requireTenantPermission("store.settings");
  if (!guard.ok) return { success: false, message: guard.error };

  if (!input.name?.trim()) {
    return { success: false, message: "El nombre del negocio es requerido" };
  }

  const logoCheck = sanitizeOptionalExternalUrl(input.logoUrl, "logotipo");
  if (!logoCheck.ok) return { success: false, message: logoCheck.error };

  await tenantRepository.updateSettings(guard.session.tenantId, {
    name: input.name.trim().slice(0, 120),
    description: input.description?.trim().slice(0, 500) || null,
    logoUrl: logoCheck.value,
  });

  await revalidateStorefrontAndSettings(guard.session.tenantId);
  return { success: true, message: "Información general guardada" };
}

export async function updateStoreContactAction(input: {
  whatsappNumber: string;
  phone: string;
  city: string;
  address: string;
  allowDelivery: boolean;
  allowTakeout: boolean;
}): Promise<SettingsActionResult> {
  const guard = await requireTenantPermission("store.settings");
  if (!guard.ok) return { success: false, message: guard.error };

  await tenantRepository.updateSettings(guard.session.tenantId, {
    whatsappNumber: input.whatsappNumber?.trim().slice(0, 32) || null,
    phone: input.phone?.trim().slice(0, 32) || null,
    city: input.city?.trim().slice(0, 100) || null,
    address: input.address?.trim().slice(0, 240) || null,
    allowDelivery: Boolean(input.allowDelivery),
    allowTakeout: Boolean(input.allowTakeout),
  });

  await revalidateStorefrontAndSettings(guard.session.tenantId);
  return { success: true, message: "Contacto y entregas actualizados" };
}

export async function updateStoreLinksAction(input: {
  instagramUrl: string;
  facebookUrl: string;
  tiktokUrl: string;
  websiteUrl: string;
}): Promise<SettingsActionResult> {
  const guard = await requireTenantPermission("store.settings");
  if (!guard.ok) return { success: false, message: guard.error };

  const igCheck = sanitizeOptionalExternalUrl(input.instagramUrl, "Instagram");
  if (!igCheck.ok) return { success: false, message: igCheck.error };

  const fbCheck = sanitizeOptionalExternalUrl(input.facebookUrl, "Facebook");
  if (!fbCheck.ok) return { success: false, message: fbCheck.error };

  const ttCheck = sanitizeOptionalExternalUrl(input.tiktokUrl, "TikTok");
  if (!ttCheck.ok) return { success: false, message: ttCheck.error };

  const webCheck = sanitizeOptionalExternalUrl(input.websiteUrl, "sitio web");
  if (!webCheck.ok) return { success: false, message: webCheck.error };

  await tenantRepository.updateSettings(guard.session.tenantId, {
    instagramUrl: igCheck.value,
    facebookUrl: fbCheck.value,
    tiktokUrl: ttCheck.value,
    websiteUrl: webCheck.value,
  });

  await revalidateStorefrontAndSettings(guard.session.tenantId);
  return { success: true, message: "Redes y enlaces guardados" };
}

/**
 * Sets (or clears, with an empty string) the image shown when the store link is shared.
 * Only images uploaded to our own storage are accepted: the OG proxy refuses other hosts anyway.
 */
export async function updateShareImageAction(rawUrl: string): Promise<SettingsActionResult> {
  const guard = await requireTenantPermission("store.settings");
  if (!guard.ok) return { success: false, message: guard.error };

  const trimmed = rawUrl?.trim() ?? "";
  let shareImageUrl: string | null = null;

  if (trimmed) {
    const safe = sanitizeSafeUrl(trimmed);
    const publicBase = getEnv().storage.publicBaseUrl.replace(/\/+$/, "");
    if (!safe || !publicBase || !safe.startsWith(`${publicBase}/`)) {
      return { success: false, message: "Sube la imagen desde este panel para usarla al compartir." };
    }
    shareImageUrl = safe;
  }

  await tenantRepository.updateSettings(guard.session.tenantId, { shareImageUrl });
  await revalidateStorefrontAndSettings(guard.session.tenantId);
  return {
    success: true,
    message: shareImageUrl
      ? "Imagen para compartir actualizada"
      : "Imagen para compartir eliminada",
  };
}
