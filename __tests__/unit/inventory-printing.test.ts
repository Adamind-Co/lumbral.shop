import { describe, it, expect } from "vitest";
import {
  chunkLabelsForPages,
  getLabelLayoutMetrics,
} from "@/lib/modules/inventory/printing/location-labels-pdf";

describe("Location QR Labels Layout", () => {
  it("computes thermal 100x50, thermal 50x25, and A4 3x7 grid metrics", () => {
    const t100 = getLabelLayoutMetrics("thermal_100x50");
    expect(t100.pageWidthMm).toBe(100);
    expect(t100.pageHeightMm).toBe(50);
    expect(t100.perPage).toBe(1);

    const t50 = getLabelLayoutMetrics("thermal_50x25");
    expect(t50.pageWidthMm).toBe(50);
    expect(t50.pageHeightMm).toBe(25);
    expect(t50.perPage).toBe(1);

    const a4 = getLabelLayoutMetrics("a4_grid");
    expect(a4.columns).toBe(3);
    expect(a4.rows).toBe(7);
    expect(a4.perPage).toBe(21);
  });

  it("paginates labels cleanly according to perPage capacity", () => {
    const items = Array.from({ length: 45 }, (_, i) => `LOC-${i + 1}`);
    const pages = chunkLabelsForPages(items, 21);
    expect(pages).toHaveLength(3);
    expect(pages[0]).toHaveLength(21);
    expect(pages[1]).toHaveLength(21);
    expect(pages[2]).toHaveLength(3);
  });
});
