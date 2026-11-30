import { describe, it, expect } from "vitest";
import { applyDiscountDraft, computeProductPricing } from "@/lib/pricing/discount-engine";

describe("Product Discount Engine", () => {
  it("returns regular pricing when no discount or compareAtPrice is active", () => {
    const res = computeProductPricing({ price: 50000 });
    expect(res.hasDiscount).toBe(false);
    expect(res.effectivePrice).toBe(50000);
    expect(res.originalPrice).toBeNull();
    expect(res.discountPercent).toBe(0);
  });

  it("computes percentage discounts accurately from regular price", () => {
    const draftResult = applyDiscountDraft(100000, {
      isActive: true,
      mode: "percentage",
      value: 20,
      label: "Promo",
    });
    expect(draftResult.price).toBe(80000);
    expect(draftResult.compareAtPrice).toBe(100000);
    expect(draftResult.discountPercent).toBe(20);
    expect(draftResult.savingsAmount).toBe(20000);

    const computed = computeProductPricing({
      price: draftResult.price,
      compareAtPrice: draftResult.compareAtPrice,
      discount: { isActive: true, mode: "percentage", value: 20, label: "Promo" },
    });
    expect(computed.hasDiscount).toBe(true);
    expect(computed.effectivePrice).toBe(80000);
    expect(computed.originalPrice).toBe(100000);
    expect(computed.badgeText).toBe("Promo");
  });

  it("computes fixed promo price discounts accurately", () => {
    const draftResult = applyDiscountDraft(120000, {
      isActive: true,
      mode: "fixed",
      value: 90000,
    });
    expect(draftResult.price).toBe(90000);
    expect(draftResult.compareAtPrice).toBe(120000);
    expect(draftResult.discountPercent).toBe(25);

    const computed = computeProductPricing({
      price: draftResult.price,
      compareAtPrice: draftResult.compareAtPrice,
      discount: { isActive: true, mode: "fixed", value: 90000 },
    });
    expect(computed.hasDiscount).toBe(true);
    expect(computed.effectivePrice).toBe(90000);
    expect(computed.badgeText).toBe("-25%");
  });

  it("restores compareAtPrice when endsAt has expired", () => {
    const now = new Date("2026-12-01T12:00:00Z");
    const computed = computeProductPricing(
      {
        price: 80000,
        compareAtPrice: 100000,
        discount: {
          isActive: true,
          mode: "percentage",
          value: 20,
          endsAt: "2026-11-30T23:59:59Z",
        },
      },
      now
    );

    expect(computed.isExpired).toBe(true);
    expect(computed.hasDiscount).toBe(false);
    expect(computed.effectivePrice).toBe(100000);
    expect(computed.originalPrice).toBeNull();
  });
});
