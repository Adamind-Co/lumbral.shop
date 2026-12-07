export type FloralPaletteId = "tallo" | "terracota" | "rosa-antiguo" | "carbon";

export interface FloralPaletteTokens {
  id: FloralPaletteId;
  canvas: string;
  surface: string;
  border: string;
  ink: string;
  inkSecondary: string;
  accent: string;
  accentSoft: string;
  accentForeground: "#FFFFFF";
}

export const FLORAL_PALETTES: Record<FloralPaletteId, FloralPaletteTokens> = {
  tallo: {
    id: "tallo",
    canvas: "#FBF8F3",
    surface: "#FFFFFF",
    border: "#EAE3D9",
    ink: "#1F1D1A",
    inkSecondary: "#6B645C",
    accent: "#2F4A3A",
    accentSoft: "#E6EDE7",
    accentForeground: "#FFFFFF",
  },
  terracota: {
    id: "terracota",
    canvas: "#FAF5EF",
    surface: "#FFFFFF",
    border: "#ECDDD0",
    ink: "#1F1D1A",
    inkSecondary: "#6B645C",
    accent: "#9A4A2E",
    accentSoft: "#F5E6DC",
    accentForeground: "#FFFFFF",
  },
  "rosa-antiguo": {
    id: "rosa-antiguo",
    canvas: "#FBF6F4",
    surface: "#FFFFFF",
    border: "#EEDFE0",
    ink: "#1F1D1A",
    inkSecondary: "#6B645C",
    accent: "#8E3B4F",
    accentSoft: "#F4E4E8",
    accentForeground: "#FFFFFF",
  },
  carbon: {
    id: "carbon",
    canvas: "#F7F7F5",
    surface: "#FFFFFF",
    border: "#E4E4E0",
    ink: "#1F1D1A",
    inkSecondary: "#6B645C",
    accent: "#1F1D1A",
    accentSoft: "#ECECE8",
    accentForeground: "#FFFFFF",
  },
};

export function resolvePalette(id: unknown): FloralPaletteTokens {
  if (typeof id === "string" && id in FLORAL_PALETTES) {
    return FLORAL_PALETTES[id as FloralPaletteId];
  }
  return FLORAL_PALETTES.tallo;
}

export function resolvePaletteByAccent(accent?: string | null): FloralPaletteTokens {
  if (typeof accent === "string" && accent.trim()) {
    const normalized = accent.trim().toLowerCase();
    const matched = Object.values(FLORAL_PALETTES).find(
      (palette) => palette.accent.toLowerCase() === normalized
    );
    if (matched) return matched;
  }
  return FLORAL_PALETTES.tallo;
}

export function paletteToCssVars(palette: FloralPaletteTokens): Record<string, string> {
  return {
    "--fl-canvas": palette.canvas,
    "--fl-surface": palette.surface,
    "--fl-border": palette.border,
    "--fl-ink": palette.ink,
    "--fl-ink-2": palette.inkSecondary,
    "--fl-accent": palette.accent,
    "--fl-accent-soft": palette.accentSoft,
    "--fl-accent-fg": palette.accentForeground,
  };
}

function parseHexChannel(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function relativeLuminance(hex: string): number {
  const channels = parseHexChannel(hex).map((value) => {
    const srgb = value / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

/**
 * Computes WCAG 2.1 contrast ratio between two hex colors (e.g. "#2F4A3A" and "#FFFFFF").
 */
export function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}
