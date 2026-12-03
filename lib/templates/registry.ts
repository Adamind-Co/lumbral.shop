import type { HeroLayout, TemplateId, ThemeConfig } from "@/lib/types/landing";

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
