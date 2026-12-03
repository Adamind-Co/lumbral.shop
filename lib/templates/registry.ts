import type {
  HeroLayout,
  TemplateId,
  TemplateParamValue,
  ThemeConfig,
} from "@/lib/types/landing";

export interface TemplateCapabilities {
  heroBannerImage: boolean;
  heroHeadline: boolean;
  heroSubheadline: boolean;
  heroCta: boolean;
  slides: boolean;
  popup: boolean;
  categoryCovers: boolean;
  primaryColorPicker: boolean;
  ambientEffects: boolean;
}

export type TemplateParamFieldType = "boolean" | "select" | "text";

export interface TemplateParamOption {
  value: string;
  label: string;
}

export interface TemplateParamField {
  key: string;
  label: string;
  hint?: string;
  type: TemplateParamFieldType;
  defaultValue: TemplateParamValue;
  options?: TemplateParamOption[];
  maxLength?: number;
}

export interface TemplateDefinition {
  id: TemplateId;
  name: string;
  tagline: string;
  recommendedFor: string;
  heroLayout: HeroLayout;
  surfaceTone: ThemeConfig["surfaceTone"];
  borderRadius: ThemeConfig["borderRadius"];
  previewAccent: string;
  previewImage: string;
  capabilities: TemplateCapabilities;
  paramSchema: TemplateParamField[];
}

export const LUMA_TEMPLATES: TemplateDefinition[] = [
  {
    id: "editorial-clean",
    name: "Editorial Clean",
    tagline: "Portada amplia con alto contraste y enfoque visual.",
    recommendedFor: "Ropa, zapatos y accesorios",
    heroLayout: "full-bleed",
    surfaceTone: "light",
    borderRadius: "rounded",
    previewAccent: "#2563EB",
    previewImage: "/images/templates/editorial-clean.png",
    capabilities: {
      heroBannerImage: true,
      heroHeadline: true,
      heroSubheadline: true,
      heroCta: true,
      slides: true,
      popup: true,
      categoryCovers: false,
      primaryColorPicker: true,
      ambientEffects: true,
    },
    paramSchema: [
      {
        key: "heroContrast",
        label: "Contraste sobre portada",
        hint: "Oscurece la foto de portada para mejorar lectura del título.",
        type: "select",
        defaultValue: "medium",
        options: [
          { value: "soft", label: "Suave" },
          { value: "medium", label: "Medio" },
          { value: "strong", label: "Alto" },
        ],
      },
    ],
  },
  {
    id: "boutique-minimal",
    name: "Boutique Editorial",
    tagline: "Estilo revista con tarjetas verticales de categoría y tono crema.",
    recommendedFor: "Ropa, accesorios, cosméticos y boutique",
    heroLayout: "split",
    surfaceTone: "soft",
    borderRadius: "pill",
    previewAccent: "#9F3A52",
    previewImage: "/images/templates/boutique-minimal.png",
    capabilities: {
      heroBannerImage: true,
      heroHeadline: true,
      heroSubheadline: true,
      heroCta: true,
      slides: true,
      popup: true,
      categoryCovers: false,
      primaryColorPicker: true,
      ambientEffects: true,
    },
    paramSchema: [
      {
        key: "showEditorialBadge",
        label: "Insignia de colección en portada",
        hint: "Muestra el distintivo superior sobre el título editorial.",
        type: "boolean",
        defaultValue: true,
      },
    ],
  },
  {
    id: "local-warm",
    name: "Local & Cercana",
    tagline: "Cálida y amigable, ideal para conexión rápida por WhatsApp.",
    recommendedFor: "Tiendas de mascotas y barrios",
    heroLayout: "card",
    surfaceTone: "warm",
    borderRadius: "pill",
    previewAccent: "#0D9488",
    previewImage: "/images/templates/local-warm.png",
    capabilities: {
      heroBannerImage: true,
      heroHeadline: true,
      heroSubheadline: true,
      heroCta: false,
      slides: false,
      popup: true,
      categoryCovers: false,
      primaryColorPicker: true,
      ambientEffects: true,
    },
    paramSchema: [
      {
        key: "showOpenStatus",
        label: "Indicador Abierto / Cerrado",
        hint: "Muestra en tiempo real si el local está atendiendo.",
        type: "boolean",
        defaultValue: true,
      },
    ],
  },
  {
    id: "catalog-express",
    name: "Clásico Express",
    tagline: "El formato clásico completo: portada compacta, slides y catálogo tradicional.",
    recommendedFor: "Negocios que prefieren la vista clásica",
    heroLayout: "card",
    surfaceTone: "light",
    borderRadius: "rounded",
    previewAccent: "#1D4ED8",
    previewImage: "/images/templates/catalog-express.png",
    capabilities: {
      heroBannerImage: true,
      heroHeadline: true,
      heroSubheadline: true,
      heroCta: true,
      slides: true,
      popup: true,
      categoryCovers: false,
      primaryColorPicker: true,
      ambientEffects: true,
    },
    paramSchema: [],
  },
  {
    id: "urban-catalog",
    name: "Urban Catalog",
    tagline: "Catálogo de alto contraste con menú lateral por categorías, tallas en grilla y notas desplegables.",
    recommendedFor: "Calzado, moda urbana, deportes y accesorios",
    heroLayout: "split",
    surfaceTone: "light",
    borderRadius: "sharp",
    previewAccent: "#111111",
    previewImage: "/images/templates/urban-catalog.png",
    capabilities: {
      heroBannerImage: true,
      heroHeadline: true,
      heroSubheadline: true,
      heroCta: true,
      slides: false,
      popup: true,
      categoryCovers: true,
      primaryColorPicker: false,
      ambientEffects: true,
    },
    paramSchema: [
      {
        key: "showAnnouncementBar",
        label: "Barra superior de anuncios",
        hint: "Franja negra superior con el mensaje principal y estado de tienda.",
        type: "boolean",
        defaultValue: true,
      },
      {
        key: "showCategoryStrip",
        label: "Tira visual de categorías",
        hint: "Tarjetas horizontales con foto de cada categoría sobre el catálogo.",
        type: "boolean",
        defaultValue: true,
      },
      {
        key: "desktopColumns",
        label: "Columnas en escritorio",
        type: "select",
        defaultValue: "4",
        options: [
          { value: "3", label: "3 columnas" },
          { value: "4", label: "4 columnas" },
        ],
      },
      {
        key: "discountBadgeStyle",
        label: "Estilo de etiqueta de descuento",
        type: "select",
        defaultValue: "sharp",
        options: [
          { value: "sharp", label: "Recto" },
          { value: "pill", label: "Redondeado" },
        ],
      },
    ],
  },
];

export interface ThemePreset {
  id: string;
  name: string;
  description: string;
  primaryColor: string;
  accentColor: string;
  surfaceTone: ThemeConfig["surfaceTone"];
  borderRadius: ThemeConfig["borderRadius"];
}

export const LUMA_THEME_PRESETS: ThemePreset[] = [
  {
    id: "luma-indigo",
    name: "Luma Índigo",
    description: "Moderno y equilibrado",
    primaryColor: "#4F46E5",
    accentColor: "#7C3AED",
    surfaceTone: "light",
    borderRadius: "rounded",
  },
  {
    id: "emerald-fresh",
    name: "Esmeralda",
    description: "Natural y cercano",
    primaryColor: "#0D9488",
    accentColor: "#10B981",
    surfaceTone: "light",
    borderRadius: "pill",
  },
  {
    id: "obsidian-dark",
    name: "Obsidiana",
    description: "Modo oscuro elegante",
    primaryColor: "#6366F1",
    accentColor: "#A855F7",
    surfaceTone: "dark",
    borderRadius: "rounded",
  },
  {
    id: "terracotta-warm",
    name: "Terracota",
    description: "Cálido y artesanal",
    primaryColor: "#EA580C",
    accentColor: "#D97706",
    surfaceTone: "warm",
    borderRadius: "pill",
  },
  {
    id: "rose-boutique",
    name: "Boutique",
    description: "Editorial y sofisticado",
    primaryColor: "#DB2777",
    accentColor: "#F43F5E",
    surfaceTone: "soft",
    borderRadius: "sharp",
  },
  {
    id: "ocean-clean",
    name: "Océano",
    description: "Limpio y confiable",
    primaryColor: "#2563EB",
    accentColor: "#0284C7",
    surfaceTone: "light",
    borderRadius: "rounded",
  },
];

export function getTemplateById(id: string | null | undefined): TemplateDefinition {
  return LUMA_TEMPLATES.find((t) => t.id === id) ?? LUMA_TEMPLATES[0];
}

export function resolveTemplateParams(
  templateId: string | null | undefined,
  rawParams?: Record<string, TemplateParamValue> | null
): Record<string, TemplateParamValue> {
  const tpl = getTemplateById(templateId);
  const resolved: Record<string, TemplateParamValue> = {};
  for (const field of tpl.paramSchema) {
    const candidate = rawParams?.[field.key];
    if (field.type === "boolean") {
      resolved[field.key] =
        typeof candidate === "boolean" ? candidate : field.defaultValue;
    } else if (field.type === "select") {
      const valid = field.options?.some((o) => o.value === candidate);
      resolved[field.key] =
        typeof candidate === "string" && valid ? candidate : field.defaultValue;
    } else {
      resolved[field.key] =
        typeof candidate === "string" ? candidate : field.defaultValue;
    }
  }
  return resolved;
}
