export type PetPaletteId =
  | "bosque-vivo"
  | "marino-activo"
  | "ambar-vital"
  | "grafito-pro";

export interface PetPaletteTokens {
  id: PetPaletteId;
  canvas: string;
  surface: string;
  surfaceMuted: string;
  heroSurface: string;
  border: string;
  borderStrong: string;
  ink: string;
  inkSecondary: string;
  accent: string;
  accentHover: string;
  accentSoft: string;
  accentForeground: "#FFFFFF";
  offer: string;
  offerSoft: string;
}

export const PET_PALETTES: Record<PetPaletteId, PetPaletteTokens> = {
  "bosque-vivo": {
    id: "bosque-vivo",
    canvas: "#F7F6F2",
    surface: "#FFFFFF",
    surfaceMuted: "#EEF2EC",
    heroSurface: "#EEF5F0",
    border: "#DCE2DA",
    borderStrong: "#BFCBC0",
    ink: "#13221B",
    inkSecondary: "#415249",
    accent: "#0E6348",
    accentHover: "#0B4F39",
    accentSoft: "#E6F3EC",
    accentForeground: "#FFFFFF",
    offer: "#B84A27",
    offerSoft: "#FDF0EB",
  },
  "marino-activo": {
    id: "marino-activo",
    canvas: "#F6F8FA",
    surface: "#FFFFFF",
    surfaceMuted: "#EBF0F6",
    heroSurface: "#ECF3FB",
    border: "#D8E1EC",
    borderStrong: "#B8C7DA",
    ink: "#111D2C",
    inkSecondary: "#415166",
    accent: "#184E9C",
    accentHover: "#133E7D",
    accentSoft: "#E6EFFA",
    accentForeground: "#FFFFFF",
    offer: "#B84A27",
    offerSoft: "#FDF0EB",
  },
  "ambar-vital": {
    id: "ambar-vital",
    canvas: "#FAF7F1",
    surface: "#FFFFFF",
    surfaceMuted: "#F3ECE1",
    heroSurface: "#F8F0E3",
    border: "#E6DDD0",
    borderStrong: "#CFC2AE",
    ink: "#231B12",
    inkSecondary: "#54483B",
    accent: "#A14807",
    accentHover: "#823905",
    accentSoft: "#FDEFD7",
    accentForeground: "#FFFFFF",
    offer: "#B84A27",
    offerSoft: "#FDF0EB",
  },
  "grafito-pro": {
    id: "grafito-pro",
    canvas: "#F6F6F5",
    surface: "#FFFFFF",
    surfaceMuted: "#ECECE9",
    heroSurface: "#EFEFF1",
    border: "#DCDCD8",
    borderStrong: "#BFBFB9",
    ink: "#17191C",
    inkSecondary: "#48505B",
    accent: "#1F2937",
    accentHover: "#111827",
    accentSoft: "#EBEEF2",
    accentForeground: "#FFFFFF",
    offer: "#B84A27",
    offerSoft: "#FDF0EB",
  },
};

export function resolvePetPalette(id: unknown): PetPaletteTokens {
  if (typeof id === "string" && id in PET_PALETTES) {
    return PET_PALETTES[id as PetPaletteId];
  }
  return PET_PALETTES["bosque-vivo"];
}

export function resolvePetPaletteByAccent(accent?: string | null): PetPaletteTokens {
  if (typeof accent === "string" && accent.trim()) {
    const normalized = accent.trim().toLowerCase();
    const matched = Object.values(PET_PALETTES).find(
      (p) => p.accent.toLowerCase() === normalized
    );
    if (matched) return matched;
  }
  return PET_PALETTES["bosque-vivo"];
}

export function petPaletteToCssVars(palette: PetPaletteTokens): Record<string, string> {
  return {
    "--pt-canvas": palette.canvas,
    "--pt-surface": palette.surface,
    "--pt-surface-muted": palette.surfaceMuted,
    "--pt-hero-surface": palette.heroSurface,
    "--pt-border": palette.border,
    "--pt-border-strong": palette.borderStrong,
    "--pt-ink": palette.ink,
    "--pt-ink-2": palette.inkSecondary,
    "--pt-accent": palette.accent,
    "--pt-accent-hover": palette.accentHover,
    "--pt-accent-soft": palette.accentSoft,
    "--pt-accent-fg": palette.accentForeground,
    "--pt-offer": palette.offer,
    "--pt-offer-soft": palette.offerSoft,
  };
}
