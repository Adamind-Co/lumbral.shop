import { getTemplateById, LUMA_TEMPLATES } from "@/lib/templates/registry";
import {
  DEFAULT_HERO_CONFIG,
  DEFAULT_POPUP_CONFIG,
  DEFAULT_SECTIONS_CONFIG,
  DEFAULT_THEME_CONFIG,
  type AmbientEffect,
  type HeroLayout,
  type LandingPayload,
  type MotionLevel,
  type TemplateId,
  type TemplateParamValue,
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

  const tplDef = getTemplateById(templateId);
  const templateParams: Record<string, TemplateParamValue> = {};
  for (const field of tplDef.paramSchema) {
    const val = rawTemplateParams[field.key];
    if (field.type === "boolean") {
      templateParams[field.key] =
        typeof val === "boolean" ? val : Boolean(field.defaultValue);
    } else if (field.type === "select") {
      const valid = field.options?.some((o) => o.value === val);
      templateParams[field.key] =
        typeof val === "string" && valid ? val : String(field.defaultValue);
    } else {
      templateParams[field.key] =
        typeof val === "string"
          ? val.trim().slice(0, field.maxLength ?? 120)
          : String(field.defaultValue);
    }
  }

  const themeConfig = {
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

  return {
    templateId,
    heroConfig,
    slidesConfig,
    themeConfig,
    sectionsConfig: sectionsConfig.length > 0 ? sectionsConfig : DEFAULT_SECTIONS_CONFIG,
    popupConfig,
  };
}
