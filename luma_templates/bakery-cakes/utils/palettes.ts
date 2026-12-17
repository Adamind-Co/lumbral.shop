export type BakeryPaletteId = "cacao" | "pistacho" | "frambuesa" | "vainilla";

export interface BakeryPaletteTokens {
  id: BakeryPaletteId;
  canvas: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  ink: string;
  inkSecondary: string;
  accent: string;
  accentSoft: string;
  accentForeground: "#FFFFFF";
}

export const BAKERY_PALETTES: Record<BakeryPaletteId, BakeryPaletteTokens> = {
  cacao: {
    id: "cacao",
    canvas: "#FDFBF7",
    surface: "#FFFFFF",
    surfaceMuted: "#F6F1EA",
    border: "#EAE1D8",
    ink: "#231712",
    inkSecondary: "#6E5D55",
    accent: "#6B2D26",
    accentSoft: "#F5EAE7",
    accentForeground: "#FFFFFF",
  },
  pistacho: {
    id: "pistacho",
    canvas: "#F9FBF7",
    surface: "#FFFFFF",
    surfaceMuted: "#F0F4EC",
    border: "#DFE7DA",
    ink: "#1B241B",
    inkSecondary: "#596659",
    accent: "#3A5A40",
    accentSoft: "#E9F0E6",
    accentForeground: "#FFFFFF",
  },
  frambuesa: {
    id: "frambuesa",
    canvas: "#FDF9FA",
    surface: "#FFFFFF",
    surfaceMuted: "#F8EFF2",
    border: "#EEDFE4",
    ink: "#26181E",
    inkSecondary: "#6D5860",
    accent: "#9B2C4D",
    accentSoft: "#F8E8ED",
    accentForeground: "#FFFFFF",
  },
  vainilla: {
    id: "vainilla",
    canvas: "#FAF7F2",
    surface: "#FFFFFF",
    surfaceMuted: "#F2ECE3",
    border: "#E7DFD3",
    ink: "#241E18",
    inkSecondary: "#696056",
    accent: "#8C5A2B",
    accentSoft: "#F3ECE2",
    accentForeground: "#FFFFFF",
  },
};

export function resolveBakeryPalette(id: unknown): BakeryPaletteTokens {
  if (typeof id === "string" && id in BAKERY_PALETTES) {
    return BAKERY_PALETTES[id as BakeryPaletteId];
  }
  return BAKERY_PALETTES.cacao;
}

export function resolveBakeryPaletteByAccent(accent?: string | null): BakeryPaletteTokens {
  if (typeof accent === "string" && accent.trim()) {
    const normalized = accent.trim().toLowerCase();
    const matched = Object.values(BAKERY_PALETTES).find(
      (palette) => palette.accent.toLowerCase() === normalized
    );
    if (matched) return matched;
  }
  return BAKERY_PALETTES.cacao;
}

export function bakeryPaletteToCssVars(palette: BakeryPaletteTokens): Record<string, string> {
  return {
    "--bk-canvas": palette.canvas,
    "--bk-surface": palette.surface,
    "--bk-surface-muted": palette.surfaceMuted,
    "--bk-border": palette.border,
    "--bk-ink": palette.ink,
    "--bk-ink-2": palette.inkSecondary,
    "--bk-accent": palette.accent,
    "--bk-accent-soft": palette.accentSoft,
    "--bk-accent-fg": palette.accentForeground,
  };
}
