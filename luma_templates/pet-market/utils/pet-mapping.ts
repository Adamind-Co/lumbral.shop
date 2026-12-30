import { computeProductPricing } from "@/lib/pricing/discount-engine";
import {
  formatBusinessHoursRows,
  getCategoryItemCount,
} from "../../shared/catalogHelpers";
import type {
  LumaCatalogCategory,
  LumaCatalogItem,
  LumaCatalogModifierGroup,
} from "../../contracts";

import {
  buildGoogleMapsUrl,
  formatPhoneForDisplay,
  getBakeryStoreStatusSummary as getPetStoreStatusSummary,
  groupBusinessHours,
} from "../../bakery-cakes/utils/bakery-mapping";

export {
  buildGoogleMapsUrl,
  formatBusinessHoursRows,
  formatPhoneForDisplay,
  getCategoryItemCount,
  getPetStoreStatusSummary,
  groupBusinessHours,
};

export type PetSortBy = "featured" | "price-asc" | "price-desc" | "discount";
export type PetPriceRange = "all" | "under-50" | "50-120" | "over-120";

export function flattenPetItems(categories: LumaCatalogCategory[]): LumaCatalogItem[] {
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

export function getPetPresentationGroup(
  item: LumaCatalogItem
): LumaCatalogModifierGroup | null {
  const groups = item.modifierGroups ?? [];
  if (groups.length === 0) return null;
  const match = groups.find((g) =>
    /(peso|kg|gramos|talla|presentaci[oó]n|tama[nñ]o|sabor)/i.test(g.name)
  );
  return match ?? groups[0];
}

export function getPetStartingPrice(item: LumaCatalogItem): {
  amount: number;
  hasRange: boolean;
} {
  const pricing = computeProductPricing({
    price: item.price,
    compareAtPrice: item.compareAtPrice,
    discount: item.discount,
  });

  const group = getPetPresentationGroup(item);
  if (!group || group.options.length === 0) {
    return { amount: pricing.effectivePrice, hasRange: false };
  }

  const available = group.options.filter((o) => o.isAvailable);
  const pool = available.length > 0 ? available : group.options;
  const extras = pool.map((o) => o.priceExtra);
  const minExtra = Math.min(...extras);
  const maxExtra = Math.max(...extras);

  return {
    amount: pricing.effectivePrice + minExtra,
    hasRange: maxExtra > minExtra || group.options.length > 1,
  };
}

export function itemRequiresPetDetail(item: LumaCatalogItem): boolean {
  if (item.requiresOptionSelection) return true;
  return Boolean(item.modifierGroups && item.modifierGroups.length > 0);
}

export function filterAndSortPetItems(
  items: LumaCatalogItem[],
  opts: {
    categoryId: string;
    subcategoryId: string;
    priceRange: PetPriceRange;
    onlyAvailable: boolean;
    sortBy: PetSortBy;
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
      const { amount } = getPetStartingPrice(item);
      if (opts.priceRange === "under-50" && amount >= 50000) return false;
      if (opts.priceRange === "50-120" && (amount < 50000 || amount > 120000)) return false;
      if (opts.priceRange === "over-120" && amount <= 120000) return false;
    }
    return true;
  });

  if (opts.sortBy === "price-asc") {
    return [...filtered].sort(
      (a, b) => getPetStartingPrice(a).amount - getPetStartingPrice(b).amount
    );
  }
  if (opts.sortBy === "price-desc") {
    return [...filtered].sort(
      (a, b) => getPetStartingPrice(b).amount - getPetStartingPrice(a).amount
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

function normalizeLabel(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/** Splits the merchant's comma-separated category names into normalized match keys */
export function parseServiceCategories(raw: string): string[] {
  return raw
    .split(",")
    .map(normalizeLabel)
    .filter(Boolean);
}

/**
 * True when the merchant flagged the product as a service, or its category/subcategory is one of
 * the configured service categories.
 */
export function isPetServiceItem(item: LumaCatalogItem, serviceCategories: string[]): boolean {
  if (item.details?.isService === true) return true;
  if (serviceCategories.length === 0) return false;
  return [item.categoryName, item.subcategoryName].some(
    (name) => !!name && serviceCategories.includes(normalizeLabel(name))
  );
}
