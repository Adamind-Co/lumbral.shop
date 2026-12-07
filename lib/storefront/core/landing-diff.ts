import { getTemplateById } from "@/lib/templates/registry";
import type { LandingPayload } from "@/lib/types/landing";

function normalizeValue(val: unknown): unknown {
  if (typeof val === "string") {
    const trimmed = val.trim();
    return trimmed === "" ? null : trimmed;
  }
  if (Array.isArray(val)) {
    return val.map(normalizeValue);
  }
  if (val && typeof val === "object") {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(val as Record<string, unknown>).sort()) {
      const normalized = normalizeValue((val as Record<string, unknown>)[key]);
      if (normalized !== undefined) {
        sorted[key] = normalized;
      }
    }
    return sorted;
  }
  return val;
}

/**
 * Produces a deterministic representation of the visual landing state,
 * excluding footerConfig (which is managed independently in Store Payment Settings).
 */
export function canonicalizeLandingPayload(payload: LandingPayload): string {
  const comparable = {
    templateId: payload.templateId,
    heroConfig: payload.heroConfig,
    slidesConfig: payload.slidesConfig,
    themeConfig: payload.themeConfig,
    sectionsConfig: payload.sectionsConfig,
    popupConfig: payload.popupConfig,
  };
  return JSON.stringify(normalizeValue(comparable));
}

export function areLandingPayloadsEqual(
  a: LandingPayload,
  b: LandingPayload
): boolean {
  return canonicalizeLandingPayload(a) === canonicalizeLandingPayload(b);
}

/**
 * Generates a concise, merchant-friendly list of changes between the
 * currently published store design and the pending editor state.
 */
export function diffLandingChanges(
  published: LandingPayload | null,
  next: LandingPayload
): string[] {
  if (!published) {
    return [
      `Publicarás tu tienda por primera vez con el diseño «${getTemplateById(next.templateId).name}».`,
    ];
  }

  const changes: string[] = [];

  if (published.templateId !== next.templateId) {
    const prevName = getTemplateById(published.templateId).name;
    const nextName = getTemplateById(next.templateId).name;
    changes.push(`Plantilla: cambiaste de «${prevName}» a «${nextName}».`);
  }

  const themeChanged =
    JSON.stringify(normalizeValue(published.themeConfig)) !==
    JSON.stringify(normalizeValue(next.themeConfig));
  if (themeChanged) {
    changes.push("Apariencia: actualizaste los colores, tipografía o estilo visual.");
  }

  const heroChanged =
    JSON.stringify(normalizeValue(published.heroConfig)) !==
    JSON.stringify(normalizeValue(next.heroConfig));
  if (heroChanged) {
    changes.push("Portada: modificaste el título, imagen o botón principal.");
  }

  const slidesChanged =
    JSON.stringify(normalizeValue(published.slidesConfig)) !==
    JSON.stringify(normalizeValue(next.slidesConfig));
  if (slidesChanged) {
    changes.push(
      `Carrusel de imágenes: actualizaste las diapositivas (${next.slidesConfig.length} en total).`
    );
  }

  const sectionsChanged =
    JSON.stringify(normalizeValue(published.sectionsConfig)) !==
    JSON.stringify(normalizeValue(next.sectionsConfig));
  if (sectionsChanged) {
    changes.push("Secciones: ajustaste el orden o visibilidad de bloques.");
  }

  const popupChanged =
    JSON.stringify(normalizeValue(published.popupConfig)) !==
    JSON.stringify(normalizeValue(next.popupConfig));
  if (popupChanged) {
    if (published.popupConfig.enabled !== next.popupConfig.enabled) {
      changes.push(
        next.popupConfig.enabled
          ? "Aviso de bienvenida: activaste el anuncio al entrar a tu tienda."
          : "Aviso de bienvenida: desactivaste el anuncio inicial."
      );
    } else {
      changes.push("Aviso de bienvenida: editaste el contenido del anuncio.");
    }
  }

  if (changes.length === 0) {
    changes.push("Sincronizarás la configuración actual con tu tienda en línea.");
  }

  return changes;
}
