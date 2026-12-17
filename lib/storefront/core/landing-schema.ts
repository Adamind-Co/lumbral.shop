import { getTemplateById, LUMA_TEMPLATES } from "@/lib/templates/registry";
import {
  buildPaymentMethodDefinition,
  DEFAULT_FOOTER_CONFIG,
  DEFAULT_HERO_CONFIG,
  DEFAULT_POPUP_CONFIG,
  DEFAULT_SECTIONS_CONFIG,
  DEFAULT_THEME_CONFIG,
  isValidPaymentMethodId,
  type AmbientEffect,
  type HeroLayout,
  type LandingPayload,
  type MotionLevel,
  type PaymentMethodDefinition,
  type PaymentMethodId,
  type TemplateId,
  type TemplateParamValue,
  type TemplateContentSnapshot,
  type TemplatePresentationSettings,
  type ThemeConfig,
} from "@/lib/types/landing";

type SurfaceTone = ThemeConfig["surfaceTone"];
type BorderRadiusPreset = ThemeConfig["borderRadius"];

const VALID_TEMPLATES = new Set<TemplateId>(LUMA_TEMPLATES.map((t) => t.id));

const VALID_HERO_LAYOUTS = new Set<HeroLayout>(["full-bleed", "split", "card"]);
const VALID_CTA_TYPES = new Set(["catalog", "whatsapp", "external"]);
const VALID_SURFACE_TONES = new Set<SurfaceTone>(["light", "soft", "warm", "dark"]);
const VALID_BORDER_RADIUS = new Set<BorderRadiusPreset>(["sharp", "rounded", "pill"]);
const VALID_MOTION = new Set<MotionLevel>(["none", "subtle", "expressive"]);
const VALID_AMBIENT = new Set<AmbientEffect>(["none", "snow", "sparkles", "confetti"]);

const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

const MAX_SLIDES = 10;
const MAX_HEADLINE_LEN = 120;
const MAX_SUBHEADLINE_LEN = 260;
const MAX_CTA_LABEL_LEN = 60;
const MAX_URL_LEN = 1024;

/**
 * Whitelist-sanitizes URLs to prevent `javascript:`, `data:`, `vbscript:` injection.
 * Allows relative paths (`/`), `https:`, `http:`, `tel:`, and `mailto:`.
 */
export function sanitizeSafeUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_URL_LEN) return null;

  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    const protocol = parsed.protocol.toLowerCase();
    if (
      protocol === "https:" ||
      protocol === "http:" ||
      protocol === "tel:" ||
      protocol === "mailto:"
    ) {
      return trimmed;
    }
  } catch {
    return null;
  }

  return null;
}

function clampString(raw: unknown, maxLen: number, fallback = ""): string {
  if (typeof raw !== "string") return fallback;
  return raw.trim().slice(0, maxLen);
}

function sanitizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed : fallback;
}

/**
 * Validates and sanitizes a LandingPayload against the per-template & version schema.
 * Enforces size limits, safe URLs, and valid enum values on both save and read.
 */
export function validateAndSanitizeLandingPayload(
  input: unknown,
  fallbackBusinessName = "Mi Negocio"
): LandingPayload {
  const raw =
    input && typeof input === "object" && !Array.isArray(input)
      ? (input as Record<string, unknown>)
      : {};

  const templateId: TemplateId =
    typeof raw.templateId === "string" && VALID_TEMPLATES.has(raw.templateId as TemplateId)
      ? (raw.templateId as TemplateId)
      : "editorial-clean";

  const rawHero =
    raw.heroConfig && typeof raw.heroConfig === "object"
      ? (raw.heroConfig as Record<string, unknown>)
      : {};

  const heroLayout: HeroLayout =
    typeof rawHero.layout === "string" && VALID_HERO_LAYOUTS.has(rawHero.layout as HeroLayout)
      ? (rawHero.layout as HeroLayout)
      : DEFAULT_HERO_CONFIG.layout;

  const ctaType =
    typeof rawHero.ctaType === "string" && VALID_CTA_TYPES.has(rawHero.ctaType)
      ? (rawHero.ctaType as "catalog" | "whatsapp" | "external")
      : DEFAULT_HERO_CONFIG.ctaType;

  const overlayOpacity =
    typeof rawHero.overlayOpacity === "number" && Number.isFinite(rawHero.overlayOpacity)
      ? Math.min(1, Math.max(0, rawHero.overlayOpacity))
      : DEFAULT_HERO_CONFIG.overlayOpacity;

  const heroConfig = {
    layout: heroLayout,
    headline:
      clampString(rawHero.headline, MAX_HEADLINE_LEN) || fallbackBusinessName.slice(0, MAX_HEADLINE_LEN),
    subheadline: clampString(rawHero.subheadline, MAX_SUBHEADLINE_LEN, DEFAULT_HERO_CONFIG.subheadline),
    imageUrl: sanitizeSafeUrl(rawHero.imageUrl),
    overlayOpacity,
    ctaLabel: clampString(rawHero.ctaLabel, MAX_CTA_LABEL_LEN, DEFAULT_HERO_CONFIG.ctaLabel),
    ctaType,
    ctaUrl: sanitizeSafeUrl(rawHero.ctaUrl),
  };

  const rawSlides = Array.isArray(raw.slidesConfig) ? raw.slidesConfig.slice(0, MAX_SLIDES) : [];
  const slidesConfig = rawSlides
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === "object"))
    .map((s, idx) => ({
      id: clampString(s.id, 64, `slide-${idx + 1}`),
      imageUrl: sanitizeSafeUrl(s.imageUrl) ?? "",
      title: clampString(s.title, MAX_HEADLINE_LEN),
      subtitle: clampString(s.subtitle, MAX_SUBHEADLINE_LEN),
      ctaLabel: clampString(s.ctaLabel, MAX_CTA_LABEL_LEN),
      ctaUrl: sanitizeSafeUrl(s.ctaUrl),
      sortOrder: typeof s.sortOrder === "number" && Number.isFinite(s.sortOrder) ? s.sortOrder : idx,
      isActive: typeof s.isActive === "boolean" ? s.isActive : true,
    }))
    .filter((s) => Boolean(s.imageUrl));

  const rawTheme =
    raw.themeConfig && typeof raw.themeConfig === "object"
      ? (raw.themeConfig as Record<string, unknown>)
      : {};

  const rawTemplateParams =
    rawTheme.templateParams &&
    typeof rawTheme.templateParams === "object" &&
    !Array.isArray(rawTheme.templateParams)
      ? (rawTheme.templateParams as Record<string, unknown>)
      : {};

  const rawById =
    rawTheme.templateParamsById &&
    typeof rawTheme.templateParamsById === "object" &&
    !Array.isArray(rawTheme.templateParamsById)
      ? (rawTheme.templateParamsById as Record<string, unknown>)
      : {};

  function sanitizeParamsForTemplate(
    tplId: TemplateId,
    source: Record<string, unknown>
  ): Record<string, TemplateParamValue> {
    const def = getTemplateById(tplId);
    const out: Record<string, TemplateParamValue> = {};
    for (const field of def.paramSchema) {
      const val = source[field.key] ?? (field.legacyKey ? source[field.legacyKey] : undefined);
      if (field.type === "boolean") {
        out[field.key] =
          typeof val === "boolean" ? val : Boolean(field.defaultValue);
      } else if (field.type === "select") {
        const valid = field.options?.some((o) => o.value === val);
        out[field.key] =
          typeof val === "string" && valid ? val : String(field.defaultValue);
      } else {
        out[field.key] =
          typeof val === "string"
            ? val.trim().slice(0, field.maxLength ?? 120)
            : String(field.defaultValue);
      }
    }
    return out;
  }

  const templateParamsById: Partial<Record<TemplateId, Record<string, TemplateParamValue>>> = {};
  for (const tpl of LUMA_TEMPLATES) {
    const candidate = rawById[tpl.id];
    if (candidate && typeof candidate === "object" && !Array.isArray(candidate)) {
      templateParamsById[tpl.id] = sanitizeParamsForTemplate(
        tpl.id,
        candidate as Record<string, unknown>
      );
    }
  }

  const activeSource =
    rawById[templateId] &&
    typeof rawById[templateId] === "object" &&
    !Array.isArray(rawById[templateId])
      ? { ...(rawById[templateId] as Record<string, unknown>), ...rawTemplateParams }
      : rawTemplateParams;

  const templateParams = sanitizeParamsForTemplate(templateId, activeSource);
  templateParamsById[templateId] = templateParams;

  const rawContentById =
    rawTheme.templateContentById &&
    typeof rawTheme.templateContentById === "object" &&
    !Array.isArray(rawTheme.templateContentById)
      ? (rawTheme.templateContentById as Record<string, unknown>)
      : {};
  const templateContentById: Partial<Record<TemplateId, TemplateContentSnapshot>> = {};
  for (const tpl of LUMA_TEMPLATES) {
    const saved = rawContentById[tpl.id];
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) continue;
    const record = saved as Record<string, unknown>;
    const sourceHero = record.heroConfig && typeof record.heroConfig === "object"
      ? record.heroConfig as Record<string, unknown>
      : {};
    const sourceSlides = Array.isArray(record.slidesConfig) ? record.slidesConfig.slice(0, MAX_SLIDES) : [];
    templateContentById[tpl.id] = {
      heroConfig: {
        ...DEFAULT_HERO_CONFIG,
        layout: tpl.heroLayout,
        headline: clampString(sourceHero.headline, MAX_HEADLINE_LEN) || fallbackBusinessName.slice(0, MAX_HEADLINE_LEN),
        subheadline: clampString(sourceHero.subheadline, MAX_SUBHEADLINE_LEN),
        imageUrl: sanitizeSafeUrl(sourceHero.imageUrl),
        overlayOpacity: typeof sourceHero.overlayOpacity === "number" && Number.isFinite(sourceHero.overlayOpacity)
          ? Math.min(0.85, Math.max(0, sourceHero.overlayOpacity))
          : DEFAULT_HERO_CONFIG.overlayOpacity,
        ctaLabel: clampString(sourceHero.ctaLabel, MAX_CTA_LABEL_LEN, DEFAULT_HERO_CONFIG.ctaLabel),
        ctaType: typeof sourceHero.ctaType === "string" && VALID_CTA_TYPES.has(sourceHero.ctaType)
          ? sourceHero.ctaType as "catalog" | "whatsapp" | "external"
          : DEFAULT_HERO_CONFIG.ctaType,
        ctaUrl: sanitizeSafeUrl(sourceHero.ctaUrl),
      },
      slidesConfig: sourceSlides
        .filter((slide): slide is Record<string, unknown> => Boolean(slide && typeof slide === "object" && !Array.isArray(slide)))
        .map((slide, index) => ({
          id: clampString(slide.id, 64, `slide-${index + 1}`),
          imageUrl: sanitizeSafeUrl(slide.imageUrl) ?? "",
          title: clampString(slide.title, MAX_HEADLINE_LEN),
          subtitle: clampString(slide.subtitle, MAX_SUBHEADLINE_LEN),
          ctaLabel: clampString(slide.ctaLabel, MAX_CTA_LABEL_LEN),
          ctaUrl: sanitizeSafeUrl(slide.ctaUrl),
          isActive: typeof slide.isActive === "boolean" ? slide.isActive : true,
          sortOrder: typeof slide.sortOrder === "number" && Number.isFinite(slide.sortOrder) ? slide.sortOrder : index,
        }))
        .filter((slide) => Boolean(slide.imageUrl)),
    };
  }

  const rawPresentationByTemplate =
    rawTheme.presentationByTemplate &&
    typeof rawTheme.presentationByTemplate === "object" &&
    !Array.isArray(rawTheme.presentationByTemplate)
      ? rawTheme.presentationByTemplate as Record<string, unknown>
      : {};
  const presentationByTemplate: Partial<Record<TemplateId, TemplatePresentationSettings>> = {};
  for (const tpl of LUMA_TEMPLATES) {
    const value = rawPresentationByTemplate[tpl.id];
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    const settings = value as Record<string, unknown>;
    presentationByTemplate[tpl.id] = {
      primaryColor: sanitizeHexColor(settings.primaryColor, tpl.previewAccent),
      motionLevel: typeof settings.motionLevel === "string" && VALID_MOTION.has(settings.motionLevel as MotionLevel)
        ? settings.motionLevel as MotionLevel
        : "subtle",
      ambientEffect: typeof settings.ambientEffect === "string" && VALID_AMBIENT.has(settings.ambientEffect as AmbientEffect)
        ? settings.ambientEffect as AmbientEffect
        : "none",
    };
  }

  const themeConfig: ThemeConfig = {
    primaryColor: sanitizeHexColor(rawTheme.primaryColor, DEFAULT_THEME_CONFIG.primaryColor),
    accentColor: sanitizeHexColor(rawTheme.accentColor, DEFAULT_THEME_CONFIG.accentColor),
    surfaceTone:
      typeof rawTheme.surfaceTone === "string" &&
      VALID_SURFACE_TONES.has(rawTheme.surfaceTone as SurfaceTone)
        ? (rawTheme.surfaceTone as SurfaceTone)
        : DEFAULT_THEME_CONFIG.surfaceTone,
    borderRadius:
      typeof rawTheme.borderRadius === "string" &&
      VALID_BORDER_RADIUS.has(rawTheme.borderRadius as BorderRadiusPreset)
        ? (rawTheme.borderRadius as BorderRadiusPreset)
        : DEFAULT_THEME_CONFIG.borderRadius,
    motionLevel:
      typeof rawTheme.motionLevel === "string" &&
      VALID_MOTION.has(rawTheme.motionLevel as MotionLevel)
        ? (rawTheme.motionLevel as MotionLevel)
        : DEFAULT_THEME_CONFIG.motionLevel,
    ambientEffect:
      typeof rawTheme.ambientEffect === "string" &&
      VALID_AMBIENT.has(rawTheme.ambientEffect as AmbientEffect)
        ? (rawTheme.ambientEffect as AmbientEffect)
        : DEFAULT_THEME_CONFIG.ambientEffect,
    templateParams,
    templateParamsById,
    templateContentById,
    presentationByTemplate,
  };

  const rawSections = Array.isArray(raw.sectionsConfig)
    ? raw.sectionsConfig
    : DEFAULT_SECTIONS_CONFIG;
  const sectionsConfig = rawSections
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === "object"))
    .slice(0, 10)
    .map((s, idx) => ({
      key: (s.key === "hero" || s.key === "slides" || s.key === "catalog" ? s.key : "catalog") as
        | "hero"
        | "slides"
        | "catalog",
      label: clampString(s.label, 48, "Sección"),
      isVisible: typeof s.isVisible === "boolean" ? s.isVisible : true,
      sortOrder: typeof s.sortOrder === "number" ? s.sortOrder : idx,
    }));

  const rawPopup =
    raw.popupConfig && typeof raw.popupConfig === "object"
      ? (raw.popupConfig as Record<string, unknown>)
      : {};

  const popupConfig = {
    enabled: Boolean(rawPopup.enabled),
    imageUrl: sanitizeSafeUrl(rawPopup.imageUrl),
    title: clampString(rawPopup.title, MAX_HEADLINE_LEN),
    subtitle: clampString(rawPopup.subtitle, MAX_SUBHEADLINE_LEN),
    ctaLabel: clampString(rawPopup.ctaLabel, MAX_CTA_LABEL_LEN),
    ctaUrl: sanitizeSafeUrl(rawPopup.ctaUrl),
    delayMs:
      typeof rawPopup.delayMs === "number" && Number.isFinite(rawPopup.delayMs)
        ? Math.min(30000, Math.max(0, Math.round(rawPopup.delayMs)))
        : DEFAULT_POPUP_CONFIG.delayMs,
  };

  const rawFooter =
    raw.footerConfig && typeof raw.footerConfig === "object"
      ? (raw.footerConfig as Record<string, unknown>)
      : {};

  const sanitizedPaymentMethods = Array.isArray(rawFooter.paymentMethods)
    ? Array.from(
        new Set(
          rawFooter.paymentMethods
            .map((id) => (typeof id === "string" ? id.trim().toLowerCase() : ""))
            .filter((id): id is PaymentMethodId => isValidPaymentMethodId(id))
        )
      ).slice(0, 30)
    : [...DEFAULT_FOOTER_CONFIG.paymentMethods];

  const sanitizedSnapshot: PaymentMethodDefinition[] | undefined = Array.isArray(
    rawFooter.catalogSnapshot
  )
    ? rawFooter.catalogSnapshot
        .filter(
          (m): m is Record<string, unknown> =>
            Boolean(
              m &&
                typeof m === "object" &&
                isValidPaymentMethodId((m as Record<string, unknown>).id) &&
                typeof (m as Record<string, unknown>).label === "string"
            )
        )
        .slice(0, 40)
        .map((m, idx) =>
          buildPaymentMethodDefinition({
            id: String(m.id),
            slug: typeof m.slug === "string" ? clampString(m.slug, 48) : undefined,
            label: clampString(m.label, 60, String(m.id)),
            shortLabel:
              typeof m.shortLabel === "string"
                ? clampString(m.shortLabel, 60)
                : undefined,
            logoUrl: sanitizeSafeUrl(m.logoUrl),
            isSystem: Boolean(m.isSystem),
            isActive: typeof m.isActive === "boolean" ? m.isActive : true,
            sortOrder: typeof m.sortOrder === "number" ? m.sortOrder : idx,
          })
        )
    : undefined;

  const footerConfig = {
    showPaymentMethods: Boolean(rawFooter.showPaymentMethods),
    paymentMethods: sanitizedPaymentMethods,
    ...(sanitizedSnapshot ? { catalogSnapshot: sanitizedSnapshot } : {}),
  };

  return {
    templateId,
    heroConfig,
    slidesConfig,
    themeConfig,
    sectionsConfig: sectionsConfig.length > 0 ? sectionsConfig : DEFAULT_SECTIONS_CONFIG,
    popupConfig,
    footerConfig,
  };
}
