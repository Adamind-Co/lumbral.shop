import { describe, it, expect } from "vitest";
import {
  ALLOW_DASHBOARD_SECTION_EDITING,
  buildDefaultLandingPayload,
  normalizeLandingPayload,
  DEFAULT_HERO_CONFIG,
  DEFAULT_THEME_CONFIG,
  DEFAULT_POPUP_CONFIG,
} from "@/lib/types/landing";

describe("LandingConfig types & normalization", () => {
  it("builds default landing payload with tenant branding", () => {
    const payload = buildDefaultLandingPayload("Patitas Store", "#10B981", "#0F172A");

    expect(payload.templateId).toBe("editorial-clean");
    expect(payload.heroConfig.headline).toBe("Bienvenido a Patitas Store");
    expect(payload.themeConfig.primaryColor).toBe("#10B981");
    expect(payload.themeConfig.accentColor).toBe("#0F172A");
    expect(payload.slidesConfig).toEqual([]);
    expect(payload.sectionsConfig.length).toBeGreaterThan(0);
  });

  it("normalizes partial/malformed JSONB safely without throwing", () => {
    const normalized = normalizeLandingPayload({
      templateId: "boutique-minimal",
      heroConfig: { headline: "Nueva Colección" },
      slidesConfig: [
        {
          id: "s2",
          imageUrl: "https://example.com/2.webp",
          title: "Slide 2",
          subtitle: "",
          ctaLabel: null,
          ctaUrl: null,
          isActive: true,
          sortOrder: 2,
        },
        {
          id: "s1",
          imageUrl: "https://example.com/1.webp",
          title: "Slide 1",
          subtitle: "Promo",
          ctaLabel: "Ver",
          ctaUrl: "#catalog",
          isActive: true,
          sortOrder: 1,
        },
      ],
      themeConfig: null,
      sectionsConfig: [],
    });

    expect(normalized.templateId).toBe("boutique-minimal");
    expect(normalized.heroConfig.headline).toBe("Nueva Colección");
    expect(normalized.heroConfig.ctaLabel).toBe(DEFAULT_HERO_CONFIG.ctaLabel);
    expect(normalized.themeConfig).toEqual(DEFAULT_THEME_CONFIG);
    // Slides sorted by sortOrder ascending
    expect(normalized.slidesConfig.map((s) => s.id)).toEqual(["s1", "s2"]);
    expect(normalized.sectionsConfig.length).toBeGreaterThan(0);
    expect(normalized.popupConfig).toEqual(DEFAULT_POPUP_CONFIG);
  });

  it("normalizes popupConfig from settingsConfig and locks dashboard section editing", () => {
    expect(ALLOW_DASHBOARD_SECTION_EDITING).toBe(false);

    const normalized = normalizeLandingPayload({
      templateId: "editorial-clean",
      settingsConfig: {
        popupConfig: {
          enabled: true,
          imageUrl: "https://example.com/promo.webp",
          title: "20% OFF",
          subtitle: "Solo por hoy",
          ctaLabel: "Ver tienda",
          ctaUrl: null,
        },
      },
    });

    expect(normalized.popupConfig.enabled).toBe(true);
    expect(normalized.popupConfig.imageUrl).toBe("https://example.com/promo.webp");
    expect(normalized.popupConfig.title).toBe("20% OFF");
  });
});
