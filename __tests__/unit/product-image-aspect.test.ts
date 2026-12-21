import { describe, expect, it } from "vitest";
import { resolveProductImageFrame } from "@/lib/catalog/product-image-aspect";
import { computeCropGeometry, productImageExportSize } from "@/lib/catalog/crop-geometry";

describe("resolveProductImageFrame", () => {
  it("uses the square card of pet-market", () => {
    expect(resolveProductImageFrame("pet-market").label).toBe("1:1");
  });

  it("follows the merchant's imageRatio setting in configurable templates", () => {
    expect(resolveProductImageFrame("modern-market").label).toBe("1:1");
    expect(
      resolveProductImageFrame("modern-market", {
        templateParamsById: { "modern-market": { imageRatio: "4:5" } },
      }).label
    ).toBe("4:5");
    expect(resolveProductImageFrame("bakery-cakes").label).toBe("4:5");
  });

  it("falls back to 4:3 for unknown or missing templates", () => {
    expect(resolveProductImageFrame(null).label).toBe("4:3");
    expect(resolveProductImageFrame("does-not-exist").label).toBe("4:3");
  });
});

describe("productImageExportSize", () => {
  it("keeps the long side at 1200px", () => {
    expect(productImageExportSize({ width: 1, height: 1, label: "1:1" })).toEqual({ width: 1200, height: 1200 });
    expect(productImageExportSize({ width: 4, height: 5, label: "4:5" })).toEqual({ width: 960, height: 1200 });
    expect(productImageExportSize({ width: 4, height: 3, label: "4:3" })).toEqual({ width: 1200, height: 900 });
  });
});

describe("square frame fit", () => {
  it("shows a portrait product bag whole at fit zoom", () => {
    const fitZoom = computeCropGeometry(800, 1200, 1, 0, 0, 1).fitZoom;
    const geo = computeCropGeometry(800, 1200, fitZoom, 0, 0, 1);
    expect(geo.hRel).toBeCloseTo(1, 3);
    expect(geo.wRel).toBeCloseTo(800 / 1200, 3);
  });
});
