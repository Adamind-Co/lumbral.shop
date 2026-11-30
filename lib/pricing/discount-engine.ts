import type { ProductDiscountConfig } from "@/lib/types/product";

export interface ComputedProductPricing {
  effectivePrice: number;
  originalPrice: number | null;
  hasDiscount: boolean;
  discountPercent: number;
  savingsAmount: number;
  badgeText: string | null;
  isExpired: boolean;
  endsAt: string | null;
}

/**
 * Computes effective price, original price, percentage and badge for a catalog product.
 * Supports scheduled expiration (`endsAt`), percentage mode, fixed promo price mode,
 * and legacy `compareAtPrice` fallback.
 */
export function computeProductPricing(
  input: {
    price: number;
    compareAtPrice?: number | null;
    discount?: ProductDiscountConfig | null;
  },
  now: Date = new Date()
): ComputedProductPricing {
  const safePrice = Number.isFinite(input.price) && input.price > 0 ? Math.round(input.price) : 0;
  const safeCompare =
    typeof input.compareAtPrice === "number" &&
    Number.isFinite(input.compareAtPrice) &&
    input.compareAtPrice > 0
      ? Math.round(input.compareAtPrice)
      : null;

  const discount = input.discount;

  if (discount && discount.isActive) {
    let isExpired = false;
    if (discount.endsAt) {
      const endDate = new Date(discount.endsAt);
      if (!Number.isNaN(endDate.getTime()) && endDate.getTime() < now.getTime()) {
        isExpired = true;
      }
    }

    if (isExpired) {
      const restoredPrice =
        safeCompare && safeCompare > safePrice ? safeCompare : safePrice;
      return {
        effectivePrice: restoredPrice,
        originalPrice: null,
        hasDiscount: false,
        discountPercent: 0,
        savingsAmount: 0,
        badgeText: null,
        isExpired: true,
        endsAt: discount.endsAt ?? null,
      };
    }

    const baseRegular =
      safeCompare && safeCompare > safePrice ? safeCompare : safePrice;

    let effective = safePrice;
    if (discount.mode === "percentage") {
      const pct = Math.min(99, Math.max(1, discount.value));
      effective = Math.max(1, Math.round(baseRegular * (1 - pct / 100)));
    } else if (discount.mode === "fixed") {
      if (discount.value > 0 && discount.value < baseRegular) {
        effective = Math.round(discount.value);
      }
    }

    if (effective < baseRegular) {
      const savingsAmount = baseRegular - effective;
      const discountPercent = Math.max(1, Math.round((savingsAmount / baseRegular) * 100));
      const badgeText = discount.label?.trim() || `-${discountPercent}%`;
      return {
        effectivePrice: effective,
        originalPrice: baseRegular,
        hasDiscount: true,
        discountPercent,
        savingsAmount,
        badgeText,
        isExpired: false,
        endsAt: discount.endsAt ?? null,
      };
    }
  }

  if (safeCompare && safeCompare > safePrice) {
    const savingsAmount = safeCompare - safePrice;
    const discountPercent = Math.max(1, Math.round((savingsAmount / safeCompare) * 100));
    return {
      effectivePrice: safePrice,
      originalPrice: safeCompare,
      hasDiscount: true,
      discountPercent,
      savingsAmount,
      badgeText: discount?.label?.trim() || `-${discountPercent}%`,
      isExpired: false,
      endsAt: discount?.endsAt ?? null,
    };
  }

  return {
    effectivePrice: safePrice,
    originalPrice: null,
    hasDiscount: false,
    discountPercent: 0,
    savingsAmount: 0,
    badgeText: null,
    isExpired: false,
    endsAt: null,
  };
}

/**
 * Helper for live dashboard calculation and persistence:
 * given the regular price and discount config, returns active `price` and `compareAtPrice`.
 */
export function applyDiscountDraft(
  regularPrice: number,
  draft: ProductDiscountConfig
): {
  price: number;
  compareAtPrice: number | null;
  discountPercent: number;
  savingsAmount: number;
} {
  const safeRegular = Math.max(0, Math.round(regularPrice));
  if (!draft.isActive || safeRegular <= 0) {
    return {
      price: safeRegular,
      compareAtPrice: null,
      discountPercent: 0,
      savingsAmount: 0,
    };
  }

  let promoPrice = safeRegular;
  if (draft.mode === "percentage") {
    const pct = Math.min(99, Math.max(0, draft.value));
    if (pct > 0) {
      promoPrice = Math.max(1, Math.round(safeRegular * (1 - pct / 100)));
    }
  } else if (draft.mode === "fixed") {
    if (draft.value > 0 && draft.value < safeRegular) {
      promoPrice = Math.round(draft.value);
    }
  }

  if (promoPrice < safeRegular) {
    const savingsAmount = safeRegular - promoPrice;
    const discountPercent = Math.max(1, Math.round((savingsAmount / safeRegular) * 100));
    return {
      price: promoPrice,
      compareAtPrice: safeRegular,
      discountPercent,
      savingsAmount,
    };
  }

  return {
    price: safeRegular,
    compareAtPrice: null,
    discountPercent: 0,
    savingsAmount: 0,
  };
}
