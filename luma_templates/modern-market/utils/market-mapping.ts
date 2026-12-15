import { computeProductPricing } from "@/lib/pricing/discount-engine";
import {
  formatBusinessHoursRows,
  getCategoryItemCount,
} from "../../shared/catalogHelpers";
import type { LumaCatalogCategory, LumaCatalogItem } from "../../contracts";

export { formatBusinessHoursRows, getCategoryItemCount };

export type MarketSortBy = "featured" | "price-asc" | "price-desc" | "discount";
export type MarketPriceRange = "all" | "under-50" | "50-150" | "over-150";

export function flattenMarketItems(categories: LumaCatalogCategory[]): LumaCatalogItem[] {
  const seen = new Set<string>();
  const all: LumaCatalogItem[] = [];

  for (const cat of categories) {
    for (const item of cat.items) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        all.push(item);
      }
    }
    for (const sub of cat.subcategories ?? []) {
      for (const item of sub.items) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          all.push(item);
        }
      }
    }
  }

  return all.sort((a, b) => Number(b.isHighlighted) - Number(a.isHighlighted));
}

export function getMarketStartingPrice(item: LumaCatalogItem): {
  amount: number;
  hasRange: boolean;
} {
  const pricing = computeProductPricing({
    price: item.price,
    compareAtPrice: item.compareAtPrice,
    discount: item.discount,
  });

  const groups = item.modifierGroups ?? [];
  if (groups.length === 0) {
    return { amount: pricing.effectivePrice, hasRange: false };
  }

  const primary = groups[0];
  if (!primary.options || primary.options.length === 0) {
    return { amount: pricing.effectivePrice, hasRange: false };
  }

  const available = primary.options.filter((o) => o.isAvailable);
  const pool = available.length > 0 ? available : primary.options;
  const extras = pool.map((o) => o.priceExtra);
  const minExtra = Math.min(...extras);
  const maxExtra = Math.max(...extras);

  return {
    amount: pricing.effectivePrice + minExtra,
    hasRange: maxExtra > minExtra || primary.options.length > 1,
  };
}

export function itemRequiresMarketDetail(item: LumaCatalogItem): boolean {
  if (item.requiresOptionSelection) return true;
  return Boolean(item.modifierGroups && item.modifierGroups.length > 0);
}

export function filterAndSortMarketItems(
  items: LumaCatalogItem[],
  opts: {
    categoryId: string;
    subcategoryId: string;
    priceRange: MarketPriceRange;
    onlyAvailable: boolean;
    sortBy: MarketSortBy;
  }
): LumaCatalogItem[] {
  const filtered = items.filter((item) => {
    if (opts.categoryId !== "all" && item.categoryId !== opts.categoryId) {
      return false;
    }
    if (opts.subcategoryId !== "all" && item.subcategoryId !== opts.subcategoryId) {
      return false;
    }
    if (opts.onlyAvailable && !item.isAvailable) {
      return false;
    }
    if (opts.priceRange !== "all") {
      const { amount } = getMarketStartingPrice(item);
      if (opts.priceRange === "under-50" && amount >= 50000) return false;
      if (opts.priceRange === "50-150" && (amount < 50000 || amount > 150000)) return false;
      if (opts.priceRange === "over-150" && amount <= 150000) return false;
    }
    return true;
  });

  if (opts.sortBy === "price-asc") {
    return [...filtered].sort(
      (a, b) => getMarketStartingPrice(a).amount - getMarketStartingPrice(b).amount
    );
  }
  if (opts.sortBy === "price-desc") {
    return [...filtered].sort(
      (a, b) => getMarketStartingPrice(b).amount - getMarketStartingPrice(a).amount
    );
  }
  if (opts.sortBy === "discount") {
    return [...filtered].sort((a, b) => {
      const pa = computeProductPricing({
        price: a.price,
        compareAtPrice: a.compareAtPrice,
        discount: a.discount,
      });
      const pb = computeProductPricing({
        price: b.price,
        compareAtPrice: b.compareAtPrice,
        discount: b.discount,
      });
      return Number(pb.hasDiscount) - Number(pa.hasDiscount);
    });
  }

  return filtered;
}
