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
  | "urban-catalog"
  | "floral-catalog"
  | "bakery-cakes"
  | "pet-market"
  | "modern-market";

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

export type PaymentMethodId =
  | "bold"
  | "mercado_pago"
  | "cards"
  | "nequi"
  | "bancolombia"
  | "daviplata"
  | (string & {});

export const PAYMENT_METHOD_ID_RE = /^[a-z0-9][a-z0-9_-]{0,47}$/;

export function isValidPaymentMethodId(raw: unknown): raw is PaymentMethodId {
  return typeof raw === "string" && PAYMENT_METHOD_ID_RE.test(raw.trim());
}

export interface PaymentMethodDefinition {
  id: PaymentMethodId;
  slug: string;
  label: string;
  shortLabel: string;
  logoUrl?: string | null;
  iconPath: string;
  iconCandidates: readonly string[];
  fallbackIconPath: string;
  isSystem?: boolean;
  isActive?: boolean;
  sortOrder?: number;
}

export const PAYMENT_IMAGE_EXTENSIONS = ["png", "webp", "jpg", "jpeg", "svg"] as const;
export const GENERIC_PAYMENT_ICON_PATH = "/images/payments/generic.png";

export function buildPaymentIconCandidates(
  slug: string,
  customLogoUrl?: string | null
): readonly string[] {
  const staticCandidates = PAYMENT_IMAGE_EXTENSIONS.map(
    (ext) => `/images/payments/${slug}.${ext}`
  );
  if (customLogoUrl && customLogoUrl.trim()) {
    return [customLogoUrl.trim(), ...staticCandidates];
  }
  return staticCandidates;
}

export function buildPaymentMethodDefinition(input: {
  id: string;
  slug?: string;
  label: string;
  shortLabel?: string;
  logoUrl?: string | null;
  isSystem?: boolean;
  isActive?: boolean;
  sortOrder?: number;
}): PaymentMethodDefinition {
  const cleanId = input.id.trim().toLowerCase();
  const slug = (input.slug ?? cleanId.replace(/_/g, "-")).trim().toLowerCase();
  const trimmedLogo = input.logoUrl?.trim() || null;
  const candidates = buildPaymentIconCandidates(slug, trimmedLogo);

  return {
    id: cleanId,
    slug,
    label: input.label.trim(),
    shortLabel: (input.shortLabel ?? input.label).trim(),
    logoUrl: trimmedLogo,
    iconPath: candidates[0] ?? GENERIC_PAYMENT_ICON_PATH,
    iconCandidates: candidates,
    fallbackIconPath: GENERIC_PAYMENT_ICON_PATH,
    isSystem: input.isSystem ?? false,
    isActive: input.isActive ?? true,
    sortOrder: input.sortOrder ?? 0,
  };
}

export const COLOMBIAN_PAYMENT_METHODS: readonly PaymentMethodDefinition[] = [
  buildPaymentMethodDefinition({
    id: "bold",
    slug: "bold",
    label: "Bold",
    isSystem: true,
    sortOrder: 0,
  }),
  buildPaymentMethodDefinition({
    id: "mercado_pago",
    slug: "mercado-pago",
    label: "Mercado Pago",
    isSystem: true,
    sortOrder: 1,
  }),
  buildPaymentMethodDefinition({
    id: "cards",
    slug: "cards",
    label: "Tarjeta débito y crédito",
    shortLabel: "Tarjetas débito / crédito",
    isSystem: true,
    sortOrder: 2,
  }),
  buildPaymentMethodDefinition({
    id: "nequi",
    slug: "nequi",
    label: "Nequi",
    isSystem: true,
    sortOrder: 3,
  }),
  buildPaymentMethodDefinition({
    id: "bancolombia",
    slug: "bancolombia",
    label: "Bancolombia",
    isSystem: true,
    sortOrder: 4,
  }),
  buildPaymentMethodDefinition({
    id: "daviplata",
    slug: "daviplata",
    label: "Daviplata",
    isSystem: true,
    sortOrder: 5,
  }),
] as const;

export const VALID_PAYMENT_METHOD_IDS = new Set<PaymentMethodId>(
  COLOMBIAN_PAYMENT_METHODS.map((m) => m.id)
);

export interface FooterConfig {
  showPaymentMethods: boolean;
  paymentMethods: PaymentMethodId[];
  catalogSnapshot?: PaymentMethodDefinition[];
}

export interface TemplateContentSnapshot {
  heroConfig: HeroConfig;
  slidesConfig: LandingSlide[];
}

export interface TemplatePresentationSettings {
  primaryColor: string;
  motionLevel: MotionLevel;
  ambientEffect: AmbientEffect;
}

export interface ThemeConfig {
  primaryColor: string;
  accentColor: string;
  surfaceTone: "light" | "warm" | "soft" | "dark";
  borderRadius: "sharp" | "rounded" | "pill";
  ambientEffect?: AmbientEffect;
  motionLevel?: MotionLevel;
  templateParams?: Record<string, TemplateParamValue>;
  templateParamsById?: Partial<Record<TemplateId, Record<string, TemplateParamValue>>>;
  templateContentById?: Partial<Record<TemplateId, TemplateContentSnapshot>>;
  presentationByTemplate?: Partial<Record<TemplateId, TemplatePresentationSettings>>;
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
  footerConfig: FooterConfig;
}

export const DEFAULT_FOOTER_CONFIG: FooterConfig = {
  showPaymentMethods: false,
  paymentMethods: [],
};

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
    footerConfig: {
      showPaymentMethods: DEFAULT_FOOTER_CONFIG.showPaymentMethods,
      paymentMethods: [...DEFAULT_FOOTER_CONFIG.paymentMethods],
    },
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
  footerConfig?: unknown;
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
    : {}) as { popupConfig?: unknown; footerConfig?: unknown };

  const rawPopup =
    raw.popupConfig && typeof raw.popupConfig === "object"
      ? raw.popupConfig
      : settings.popupConfig && typeof settings.popupConfig === "object"
      ? settings.popupConfig
      : {};
  const popup = rawPopup as Partial<PopupConfig>;

  const rawFooter =
    raw.footerConfig && typeof raw.footerConfig === "object"
      ? raw.footerConfig
      : settings.footerConfig && typeof settings.footerConfig === "object"
      ? settings.footerConfig
      : {};
  const footer = rawFooter as Partial<FooterConfig>;
  const normalizedMethods = Array.isArray(footer.paymentMethods)
    ? Array.from(
        new Set(
          footer.paymentMethods
            .map((id) => (typeof id === "string" ? id.trim().toLowerCase() : ""))
            .filter((id): id is PaymentMethodId => isValidPaymentMethodId(id))
        )
      )
    : [...DEFAULT_FOOTER_CONFIG.paymentMethods];

  const normalizedSnapshot = Array.isArray(footer.catalogSnapshot)
    ? footer.catalogSnapshot
        .filter(
          (item): item is PaymentMethodDefinition =>
            Boolean(
              item &&
                typeof item === "object" &&
                isValidPaymentMethodId((item as { id?: unknown }).id) &&
                typeof (item as { label?: unknown }).label === "string"
            )
        )
        .map((item, idx) =>
          buildPaymentMethodDefinition({
            id: item.id,
            slug: item.slug,
            label: item.label,
            shortLabel: item.shortLabel,
            logoUrl: item.logoUrl,
            isSystem: item.isSystem,
            isActive: item.isActive,
            sortOrder: typeof item.sortOrder === "number" ? item.sortOrder : idx,
          })
        )
    : undefined;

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
    footerConfig: {
      showPaymentMethods: Boolean(footer.showPaymentMethods),
      paymentMethods: normalizedMethods,
      ...(normalizedSnapshot ? { catalogSnapshot: normalizedSnapshot } : {}),
    },
  };
}
