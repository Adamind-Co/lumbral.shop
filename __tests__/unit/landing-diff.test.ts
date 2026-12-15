import { describe, it, expect } from "vitest";
import { buildDefaultLandingPayload } from "@/lib/types/landing";
import {
  areLandingPayloadsEqual,
  diffLandingChanges,
} from "@/lib/storefront/core/landing-diff";

describe("landing-diff", () => {
  it("treats identical payloads with whitespace/empty string differences as equal", () => {
    const base = buildDefaultLandingPayload();
    const copy = buildDefaultLandingPayload();
    copy.heroConfig.headline = `  ${base.heroConfig.headline}  `;
    copy.heroConfig.ctaUrl = "";
    base.heroConfig.ctaUrl = null;

    expect(areLandingPayloadsEqual(base, copy)).toBe(true);
  });

  it("ignores footerConfig changes because payment methods are managed independently", () => {
    const base = buildDefaultLandingPayload();
    const copy = buildDefaultLandingPayload();
    copy.footerConfig.showPaymentMethods = !base.footerConfig.showPaymentMethods;
    copy.footerConfig.paymentMethods = ["nequi", "daviplata"];

    expect(areLandingPayloadsEqual(base, copy)).toBe(true);
  });

  it("detects template, theme, hero, and popup changes in human-readable Spanish", () => {
    const published = buildDefaultLandingPayload("editorial-clean");
    const next = buildDefaultLandingPayload("editorial-clean");
    next.templateId = "boutique-minimal";
    next.themeConfig.primaryColor = "#FF0000";
    next.heroConfig.headline = "Nueva Colección";
    next.popupConfig.enabled = true;

    const diffs = diffLandingChanges(published, next);
    expect(diffs.length).toBe(4);
    expect(diffs[0]).toContain("Plantilla:");
    expect(diffs[1]).toContain("Apariencia:");
    expect(diffs[2]).toContain("Portada:");
    expect(diffs[3]).toContain("Aviso de bienvenida:");
  });

  it("reports first-time publish when published payload is null", () => {
    const next = buildDefaultLandingPayload("editorial-clean");
    const diffs = diffLandingChanges(null, next);
    expect(diffs).toHaveLength(1);
    expect(diffs[0]).toContain("por primera vez");
  });
});
