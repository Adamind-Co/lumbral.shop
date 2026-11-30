"use server";

import { getSession } from "@/lib/session";
import { landingRepository } from "@/lib/repositories/landing.repository";
import { tenantRepository } from "@/lib/repositories/tenant.repository";
import { revalidateLandingCache } from "@/lib/cache";
import { getTemplateById } from "@/lib/templates/registry";
import {
  ALLOW_DASHBOARD_SECTION_EDITING,
  DEFAULT_SECTIONS_CONFIG,
  type LandingPayload,
} from "@/lib/types/landing";
import { validateAndSanitizeLandingPayload } from "@/lib/storefront/core/landing-schema";

function enforceSectionPolicy(payload: LandingPayload): LandingPayload {
  const validated = validateAndSanitizeLandingPayload(payload);
  if (ALLOW_DASHBOARD_SECTION_EDITING) {
    return validated;
  }
  const tpl = getTemplateById(validated.templateId);
  return {
    ...validated,
    heroConfig: {
      ...validated.heroConfig,
      layout: tpl.heroLayout,
    },
    sectionsConfig: DEFAULT_SECTIONS_CONFIG,
  };
}

export async function saveLandingDraftAction(payload: LandingPayload) {
  try {
    const session = await getSession();
    if (!session?.tenantId) {
      return { success: false, message: "Sesión no válida" };
    }

    await landingRepository.saveDraft(session.tenantId, enforceSectionPolicy(payload));
    return { success: true, message: "Borrador guardado" };
  } catch (error) {
    console.error("Error saving landing draft:", error);
    return { success: false, message: "No se pudo guardar el borrador" };
  }
}

export async function publishLandingAction(payload: LandingPayload) {
  try {
    const session = await getSession();
    if (!session?.tenantId) {
      return { success: false, message: "Sesión no válida" };
    }

    const tenant = await tenantRepository.findById(session.tenantId);
    if (!tenant) {
      return { success: false, message: "Negocio no encontrado" };
    }

    await landingRepository.publishLanding(session.tenantId, enforceSectionPolicy(payload));
    revalidateLandingCache(session.tenantId, tenant.slug);

    return { success: true, message: "Landing publicada en vivo" };
  } catch (error) {
    console.error("Error publishing landing:", error);
    return { success: false, message: "No se pudo publicar la landing" };
  }
}

export async function discardLandingDraftAction() {
  try {
    const session = await getSession();
    if (!session?.tenantId) {
      return { success: false, message: "Sesión no válida" };
    }

    await landingRepository.discardDraft(session.tenantId);
    return { success: true, message: "Borrador descartado" };
  } catch (error) {
    console.error("Error discarding landing draft:", error);
    return { success: false, message: "No se pudo descartar el borrador" };
  }
}
