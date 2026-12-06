import type {
  HeroLayout,
  TemplateId,
  TemplateParamValue,
  ThemeConfig,
} from "@/lib/types/landing";

export type TemplateColorMode = "picker" | "palettes" | "fixed";

export type TemplateParamSection =
  | "appearance"
  | "header"
  | "hero"
  | "catalog"
  | "product"
  | "footer";

export interface TemplateSlidesSupport {
  title: boolean;
  subtitle: boolean;
  mode: "standalone" | "hero-carousel";
}

export interface TemplateCapabilities {
  heroBannerImage: boolean;
  heroHeadline: boolean;
  heroSubheadline: boolean;
  heroCta: boolean;
  slides: boolean;
  popup: boolean;
  categoryCovers: boolean;
  primaryColorPicker: boolean;
  surfaceAndRadius?: boolean;
  ambientEffects: boolean;
}

export type TemplateParamFieldType = "boolean" | "select" | "text";

export interface TemplateParamOption {
  value: string;
  label: string;
  swatches?: readonly [string, string, string];
}

export interface TemplateParamDependency {
  key: string;
  equals: TemplateParamValue;
}

export interface TemplateParamField {
  key: string;
  section: TemplateParamSection;
  label: string;
  hint?: string;
  type: TemplateParamFieldType;
  defaultValue: TemplateParamValue;
  options?: TemplateParamOption[];
  maxLength?: number;
  dependsOn?: TemplateParamDependency;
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
  colorMode: TemplateColorMode;
  slidesSupport?: TemplateSlidesSupport;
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
    colorMode: "picker",
    slidesSupport: {
      title: false,
      subtitle: false,
      mode: "standalone",
    },
    capabilities: {
      heroBannerImage: true,
      heroHeadline: true,
      heroSubheadline: true,
      heroCta: true,
      slides: true,
      popup: true,
      categoryCovers: false,
      primaryColorPicker: true,
      surfaceAndRadius: false,
      ambientEffects: true,
    },
    paramSchema: [
      {
        key: "heroContrast",
        section: "hero",
        label: "Contraste sobre portada",
        hint: "Oscurece la foto de portada para mejorar la lectura del título.",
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
    colorMode: "picker",
    slidesSupport: {
      title: true,
      subtitle: false,
      mode: "hero-carousel",
    },
    capabilities: {
      heroBannerImage: true,
      heroHeadline: true,
      heroSubheadline: false,
      heroCta: false,
      slides: true,
      popup: true,
      categoryCovers: true,
      primaryColorPicker: true,
      surfaceAndRadius: false,
      ambientEffects: true,
    },
    paramSchema: [
      {
        key: "showAnnouncementBar",
        section: "header",
        label: "Barra superior de anuncios",
        hint: "Franja editorial en la parte más alta de la tienda.",
        type: "boolean",
        defaultValue: true,
      },
      {
        key: "announcementText",
        section: "header",
        label: "Mensaje de la barra superior",
        hint: "Si lo dejas vacío, se mostrará el aviso editorial predeterminado.",
        type: "text",
        maxLength: 90,
        defaultValue: "PEDIDO POR WHATSAPP • NUEVA COLECCIÓN",
        dependsOn: { key: "showAnnouncementBar", equals: true },
      },
      {
        key: "showEditorialBadge",
        section: "hero",
        label: "Insignia de colección en portada",
        hint: "Muestra un distintivo breve sobre el título de la portada.",
        type: "boolean",
        defaultValue: true,
      },
      {
        key: "editorialBadgeText",
        section: "hero",
        label: "Texto de la insignia",
        type: "text",
        maxLength: 28,
        defaultValue: "NEW DROP",
        dependsOn: { key: "showEditorialBadge", equals: true },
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
    colorMode: "picker",
    capabilities: {
      heroBannerImage: true,
      heroHeadline: true,
      heroSubheadline: true,
      heroCta: false,
      slides: false,
      popup: true,
      categoryCovers: false,
      primaryColorPicker: true,
      surfaceAndRadius: false,
      ambientEffects: true,
    },
    paramSchema: [
      {
        key: "showOpenStatus",
        section: "header",
        label: "Indicador Abierto / Cerrado",
        hint: "Muestra en tiempo real si el local está atendiendo según tu horario.",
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
    colorMode: "picker",
    slidesSupport: {
      title: true,
      subtitle: true,
      mode: "standalone",
    },
    capabilities: {
      heroBannerImage: true,
      heroHeadline: true,
      heroSubheadline: true,
      heroCta: true,
      slides: true,
      popup: true,
      categoryCovers: false,
      primaryColorPicker: true,
      surfaceAndRadius: true,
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
    colorMode: "fixed",
    capabilities: {
      heroBannerImage: true,
      heroHeadline: true,
      heroSubheadline: false,
      heroCta: true,
      slides: false,
      popup: true,
      categoryCovers: true,
      primaryColorPicker: false,
      surfaceAndRadius: false,
      ambientEffects: true,
    },
    paramSchema: [
      {
        key: "showAnnouncementBar",
        section: "header",
        label: "Barra superior de anuncios",
        hint: "Franja negra superior con mensaje destacado y estado Abierto / Cerrado.",
        type: "boolean",
        defaultValue: true,
      },
      {
        key: "announcementText",
        section: "header",
        label: "Mensaje de la barra superior",
        hint: "Déjalo vacío para mostrar automáticamente el nombre de tu tienda y modalidad de envío.",
        type: "text",
        maxLength: 100,
        defaultValue: "",
        dependsOn: { key: "showAnnouncementBar", equals: true },
      },
      {
        key: "desktopColumns",
        section: "appearance",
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
        section: "appearance",
        label: "Estilo de etiqueta de descuento",
        type: "select",
        defaultValue: "sharp",
        options: [
          { value: "sharp", label: "Recto" },
          { value: "pill", label: "Redondeado" },
        ],
      },
      {
        key: "showCategoryStrip",
        section: "catalog",
        label: "Tira visual de categorías",
        hint: "Tarjetas horizontales con foto de cada categoría raíz sobre el catálogo.",
        type: "boolean",
        defaultValue: true,
      },
    ],
  },
  {
    id: "floral-catalog",
    name: "Floristería",
    tagline: "Catálogo sereno por ocasiones, con fotos verticales y tamaños claros.",
    recommendedFor: "Floristerías, arreglos y plantas",
    heroLayout: "card",
    surfaceTone: "warm",
    borderRadius: "rounded",
    previewAccent: "#2F4A3A",
    previewImage: "/images/templates/floral-catalog.png",
    colorMode: "palettes",
    capabilities: {
      heroBannerImage: false,
      heroHeadline: true,
      heroSubheadline: true,
      heroCta: false,
      slides: false,
      popup: true,
      categoryCovers: false,
      primaryColorPicker: false,
      surfaceAndRadius: false,
      ambientEffects: false,
    },
    paramSchema: [
      {
        key: "palette",
        section: "appearance",
        label: "Paleta de color",
        hint: "Combinaciones curadas con contraste verificado para resaltar arreglos y flores.",
        type: "select",
        defaultValue: "tallo",
        options: [
          { value: "tallo", label: "Tallo", swatches: ["#FBF8F3", "#E6EDE7", "#2F4A3A"] },
          { value: "terracota", label: "Terracota", swatches: ["#FAF5EF", "#F5E6DC", "#9A4A2E"] },
          {
            value: "rosa-antiguo",
            label: "Rosa antiguo",
            swatches: ["#FBF6F4", "#F4E4E8", "#8E3B4A"],
          },
          { value: "carbon", label: "Carbón", swatches: ["#F7F7F5", "#ECECE8", "#1F1D1A"] },
        ],
      },
      {
        key: "desktopColumns",
        section: "appearance",
        label: "Columnas en escritorio",
        type: "select",
        defaultValue: "4",
        options: [
          { value: "3", label: "3 columnas" },
          { value: "4", label: "4 columnas" },
        ],
      },
      {
        key: "imageRatio",
        section: "appearance",
        label: "Proporción de fotos",
        type: "select",
        defaultValue: "4:5",
        options: [
          { value: "4:5", label: "Vertical (4:5)" },
          { value: "1:1", label: "Cuadrada (1:1)" },
        ],
      },
      {
        key: "showServiceLine",
        section: "header",
        label: "Línea de horario y entregas",
        hint: "Muestra el horario de hoy y la ciudad de entrega bajo el encabezado.",
        type: "boolean",
        defaultValue: true,
      },
      {
        key: "trustCardChip",
        section: "header",
        label: "Chip de confianza central",
        hint: "Se muestra junto a la zona de entrega y WhatsApp (déjalo vacío para ocultarlo).",
        type: "text",
        maxLength: 60,
        defaultValue: "Tarjeta dedicatoria incluida",
      },
      {
        key: "groupByOccasion",
        section: "catalog",
        label: "Agrupar por ocasiones en 'Todas'",
        hint: "Muestra sección de Destacados arriba y bloques por ocasión debajo.",
        type: "boolean",
        defaultValue: true,
      },
      {
        key: "showPromoBand",
        section: "catalog",
        label: "Banda de ayuda por WhatsApp entre filas",
        hint: "Inserta cada 2 filas un mensaje discreto para pedidos personalizados.",
        type: "boolean",
        defaultValue: true,
      },
      {
        key: "promoBandText",
        section: "catalog",
        label: "Mensaje de la banda intermedia",
        type: "text",
        maxLength: 120,
        defaultValue:
          "¿No encuentras lo que buscas? Cuéntanos por WhatsApp y lo armamos a tu medida.",
        dependsOn: { key: "showPromoBand", equals: true },
      },
      {
        key: "seasonalNote",
        section: "product",
        label: "Nota de temporada en ficha",
        hint: "Aviso breve en el detalle de cada arreglo sobre disponibilidad floral.",
        type: "text",
        maxLength: 140,
        defaultValue:
          "Las flores pueden variar según temporada, manteniendo estilo y colores.",
      },
      {
        key: "showWhatsappFab",
        section: "footer",
        label: "Botón flotante de WhatsApp",
        hint: "Acceso directo en la esquina inferior derecha del catálogo.",
        type: "boolean",
        defaultValue: true,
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

/**
 * Resuelve los parámetros de una plantilla preservando las configuraciones guardadas por plantilla
 * (`templateParamsById`), evitando pérdidas cuando el comerciante explora otros diseños.
 */
export function resolveStoredTemplateParams(
  templateId: TemplateId,
  themeConfig?: Pick<ThemeConfig, "templateParams" | "templateParamsById"> | null
): Record<string, TemplateParamValue> {
  const perTemplate = themeConfig?.templateParamsById?.[templateId];
  return resolveTemplateParams(templateId, perTemplate ?? themeConfig?.templateParams);
}

export function isParamFieldVisible(
  field: TemplateParamField,
  values: Record<string, TemplateParamValue>
): boolean {
  if (!field.dependsOn) return true;
  return values[field.dependsOn.key] === field.dependsOn.equals;
}
