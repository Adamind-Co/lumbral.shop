export type BusinessCategory =
  | "GENERAL"
  | "PETS"
  | "COSMETICS"
  | "FASHION"
  | "FOOTWEAR"
  | "FOOD";

export type TemplateId =
  | "editorial-clean"
  | "boutique-minimal"
  | "local-warm"
  | "catalog-express"
  | "urban-catalog";

export type HeroLayout = "full-bleed" | "split" | "card";
export type HeroCtaType = "catalog" | "whatsapp" | "external";

export interface HeroConfig {
  layout: HeroLayout;
  headline: string;
  subheadline: string;
  imageUrl: string | null;
  overlayOpacity: number; // 0 to 0.85 for guaranteed text contrast
  ctaLabel: string;
  ctaType: HeroCtaType;
  ctaUrl: string | null;
}

export interface LandingSlide {
  id: string;
  imageUrl: string;
  title: string;
  subtitle: string;
  ctaLabel: string | null;
  ctaUrl: string | null;
  isActive: boolean;
  sortOrder: number;
}

export type AmbientEffect = "none" | "snow" | "sparkles" | "confetti";
export type MotionLevel = "none" | "subtle" | "expressive";

export type TemplateParamValue = string | boolean;

export interface ThemeConfig {
  primaryColor: string;
  accentColor: string;
  surfaceTone: "light" | "warm" | "soft" | "dark";
  borderRadius: "sharp" | "rounded" | "pill";
  ambientEffect?: AmbientEffect;
  motionLevel?: MotionLevel;
  templateParams?: Record<string, TemplateParamValue>;
}

export type LandingSectionKey =
  | "hero"
  | "slides"
  | "featured"
  | "catalog"
  | "hours"
  | "contact";

export interface LandingSectionConfig {
  key: LandingSectionKey;
  label: string;
  isVisible: boolean;
  sortOrder: number;
}

/**
 * Bandera de arquitectura para controlar la edición de secciones y layout desde el dashboard.
 * Mantener en `false` para que cada plantilla dicte la disposición fija de la página;
 * cambiar a `true` en el futuro habilitará controles de visibilidad/reordenamiento en el dashboard.
 */
export const ALLOW_DASHBOARD_SECTION_EDITING = false;

export interface PopupConfig {
  enabled: boolean;
  imageUrl: string | null;
  title: string;
  subtitle: string;
  ctaLabel: string;
  ctaUrl: string | null;
  delayMs?: number;
}

export interface LandingPayload {
  templateId: TemplateId;
  heroConfig: HeroConfig;
  slidesConfig: LandingSlide[];
  themeConfig: ThemeConfig;
  sectionsConfig: LandingSectionConfig[];
  popupConfig: PopupConfig;
}

export const DEFAULT_POPUP_CONFIG: PopupConfig = {
  enabled: false,
  imageUrl: null,
  title: "",
  subtitle: "",
  ctaLabel: "",
  ctaUrl: null,
  delayMs: 550,
};

export const DEFAULT_HERO_CONFIG: HeroConfig = {
  layout: "full-bleed",
  headline: "Bienvenido a nuestra tienda",
  subheadline: "Descubre nuestros productos seleccionados para ti.",
  imageUrl: null,
  overlayOpacity: 0.45,
  ctaLabel: "Ver catálogo",
  ctaType: "catalog",
  ctaUrl: null,
};

export const DEFAULT_THEME_CONFIG: ThemeConfig = {
  primaryColor: "#4F46E5",
  accentColor: "#0D9488",
  surfaceTone: "light",
  borderRadius: "rounded",
  ambientEffect: "none",
  motionLevel: "subtle",
};

export const DEFAULT_SECTIONS_CONFIG: LandingSectionConfig[] = [
  { key: "hero", label: "Portada (Hero)", isVisible: true, sortOrder: 0 },
  { key: "slides", label: "Galería / Slides", isVisible: true, sortOrder: 1 },
  { key: "featured", label: "Destacados", isVisible: true, sortOrder: 2 },
  { key: "catalog", label: "Catálogo", isVisible: true, sortOrder: 3 },
  { key: "hours", label: "Horarios", isVisible: true, sortOrder: 4 },
  { key: "contact", label: "Ubicación y Redes", isVisible: true, sortOrder: 5 },
];

export function buildDefaultLandingPayload(
  businessName?: string,
  brandColor?: string,
  accentColor?: string
): LandingPayload {
  return {
    templateId: "editorial-clean",
    heroConfig: {
      ...DEFAULT_HERO_CONFIG,
      headline: businessName ? `Bienvenido a ${businessName}` : DEFAULT_HERO_CONFIG.headline,
    },
    slidesConfig: [],
    themeConfig: {
      ...DEFAULT_THEME_CONFIG,
      primaryColor: brandColor || DEFAULT_THEME_CONFIG.primaryColor,
      accentColor: accentColor || DEFAULT_THEME_CONFIG.accentColor,
    },
    sectionsConfig: DEFAULT_SECTIONS_CONFIG,
    popupConfig: { ...DEFAULT_POPUP_CONFIG },
  };
}

/**
 * Safely normalizes unknown JSONB data from Postgres into a complete LandingPayload.
 */
export function normalizeLandingPayload(raw: {
  templateId?: string | null;
  heroConfig?: unknown;
  slidesConfig?: unknown;
  themeConfig?: unknown;
  sectionsConfig?: unknown;
  popupConfig?: unknown;
  settingsConfig?: unknown;
}): LandingPayload {
  const hero = (raw.heroConfig && typeof raw.heroConfig === "object"
    ? raw.heroConfig
    : {}) as Partial<HeroConfig>;
  const theme = (raw.themeConfig && typeof raw.themeConfig === "object"
    ? raw.themeConfig
    : {}) as Partial<ThemeConfig>;

  const settings = (raw.settingsConfig && typeof raw.settingsConfig === "object"
    ? raw.settingsConfig
    : {}) as { popupConfig?: unknown };

  const rawPopup =
    raw.popupConfig && typeof raw.popupConfig === "object"
      ? raw.popupConfig
      : settings.popupConfig && typeof settings.popupConfig === "object"
      ? settings.popupConfig
      : {};
  const popup = rawPopup as Partial<PopupConfig>;

  const slides = Array.isArray(raw.slidesConfig)
    ? (raw.slidesConfig as LandingSlide[]).slice().sort((a, b) => a.sortOrder - b.sortOrder)
    : [];

  const sections = Array.isArray(raw.sectionsConfig) && raw.sectionsConfig.length > 0
    ? (raw.sectionsConfig as LandingSectionConfig[]).slice().sort((a, b) => a.sortOrder - b.sortOrder)
    : DEFAULT_SECTIONS_CONFIG;

  return {
    templateId: (raw.templateId as TemplateId) || "editorial-clean",
    heroConfig: { ...DEFAULT_HERO_CONFIG, ...hero },
    slidesConfig: slides,
    themeConfig: { ...DEFAULT_THEME_CONFIG, ...theme },
    sectionsConfig: sections,
    popupConfig: {
      ...DEFAULT_POPUP_CONFIG,
      ...popup,
      enabled: Boolean(popup.enabled),
      imageUrl: typeof popup.imageUrl === "string" && popup.imageUrl.trim() ? popup.imageUrl : null,
      title: typeof popup.title === "string" ? popup.title : "",
      subtitle: typeof popup.subtitle === "string" ? popup.subtitle : "",
      ctaLabel: typeof popup.ctaLabel === "string" ? popup.ctaLabel : "",
      ctaUrl: typeof popup.ctaUrl === "string" && popup.ctaUrl.trim() ? popup.ctaUrl : null,
      delayMs:
        typeof popup.delayMs === "number" && Number.isFinite(popup.delayMs)
          ? Math.max(0, popup.delayMs)
          : DEFAULT_POPUP_CONFIG.delayMs,
    },
  };
}
