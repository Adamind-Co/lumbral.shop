import { computeProductPricing } from "@/lib/pricing/discount-engine";
import type {
  ProductDetailsConfig,
  ProductRecommendationBlock,
} from "@/lib/types/product";
import type {
  LumaCatalogCategory,
  LumaCatalogItem,
  LumaCatalogModifierGroup,
  LumaTenantContext,
} from "../../contracts";

export interface StartingPriceInfo {
  amount: number;
  hasRange: boolean;
}

export interface GroupedInfoBlocks {
  includes: ProductRecommendationBlock[];
  care: ProductRecommendationBlock[];
  delivery: ProductRecommendationBlock[];
  other: ProductRecommendationBlock[];
}

const DAY_NAMES_SHORT = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

export interface FormattedHourRow {
  dayLabel: string;
  hoursLabel: string;
  isClosed: boolean;
}

/**
 * Returns the primary size/variant modifier group:
 * first required single-selection group that has at least one available option.
 */
export function getSizeGroup(item: LumaCatalogItem): LumaCatalogModifierGroup | null {
  const groups = item.modifierGroups ?? [];
  for (const group of groups) {
    const hasAvailableOption = group.options.some((opt) => opt.isAvailable);
    if (group.isRequired && group.maxSelections === 1 && hasAvailableOption) {
      return group;
    }
  }
  return null;
}

export function itemRequiresDetailSelection(item: LumaCatalogItem): boolean {
  if (item.requiresOptionSelection) return true;
  if (getSizeGroup(item) !== null) return true;
  return Boolean(item.modifierGroups?.some((g) => g.isRequired || g.minSelections > 0));
}

/**
 * Computes the effective starting price for a catalog item, factoring in
 * active discounts and the lowest available option extra in its size group.
 */
export function getStartingPrice(item: LumaCatalogItem): StartingPriceInfo {
  const pricing = computeProductPricing({
    price: item.price,
    compareAtPrice: item.compareAtPrice,
    discount: item.discount,
  });
  const sizeGroup = getSizeGroup(item);
  if (!sizeGroup) {
    return { amount: pricing.effectivePrice, hasRange: false };
  }

  const availableExtras = sizeGroup.options
    .filter((opt) => opt.isAvailable)
    .map((opt) => opt.priceExtra);

  if (availableExtras.length === 0) {
    return { amount: pricing.effectivePrice, hasRange: false };
  }

  const minExtra = Math.min(...availableExtras);
  const maxExtra = Math.max(...availableExtras);
  return {
    amount: pricing.effectivePrice + minExtra,
    hasRange: minExtra !== maxExtra,
  };
}

/**
 * Groups product recommendation blocks into floral-domain sections
 * without dropping custom blocks.
 */
export function groupInfoBlocks(
  details?: ProductDetailsConfig | null
): GroupedInfoBlocks {
  const grouped: GroupedInfoBlocks = {
    includes: [],
    care: [],
    delivery: [],
    other: [],
  };

  const list = details?.recommendations ?? [];
  for (const block of list) {
    if (block.type === "materials") {
      grouped.includes.push(block);
    } else if (block.type === "care") {
      grouped.care.push(block);
    } else if (block.type === "shipping") {
      grouped.delivery.push(block);
    } else {
      grouped.other.push(block);
    }
  }

  return grouped;
}

/**
 * Formats 24-hour "HH:mm" time strings into Colombian Spanish 12-hour strings (e.g. "7:00 p. m.").
 */
export function formatSpanish12h(time24: string): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time24.trim());
  if (!match) return time24;
  const rawHour = Number(match[1]);
  const minute = match[2];
  if (!Number.isFinite(rawHour) || rawHour < 0 || rawHour > 23) return time24;

  const period = rawHour >= 12 ? "p. m." : "a. m.";
  const hour12 = rawHour % 12 === 0 ? 12 : rawHour % 12;
  return `${hour12}:${minute} ${period}`;
}

function getBogotaClock(now: Date): { dayOfWeek: number; minutes: number } {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Bogota",
    weekday: "long",
    hour: "numeric",
    minute: "numeric",
    hour12: false,
  });

  const parts = formatter.formatToParts(now);
  const getPart = (type: string) => parts.find((p) => p.type === type)?.value;

  const weekday = getPart("weekday") ?? "Sunday";
  let hour = parseInt(getPart("hour") || "0", 10);
  if (hour === 24) hour = 0;
  const minute = parseInt(getPart("minute") || "0", 10);

  const daysMap: Record<string, number> = {
    Sunday: 0,
    Monday: 1,
    Tuesday: 2,
    Wednesday: 3,
    Thursday: 4,
    Friday: 5,
    Saturday: 6,
  };

  return {
    dayOfWeek: daysMap[weekday] ?? 0,
    minutes: hour * 60 + minute,
  };
}

function parseMinutes(hhmm: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

/**
 * Builds factual service-line segments from tenant hours and delivery city.
 * Returns an empty array when no factual data is configured.
 */
export function buildServiceLine(
  tenant: Pick<LumaTenantContext, "businessHours" | "allowDelivery" | "city">,
  now: Date = new Date()
): string[] {
  const parts: string[] = [];
  const hours = tenant.businessHours ?? [];

  if (hours.length > 0) {
    const { dayOfWeek, minutes } = getBogotaClock(now);
    const todaysBlocks = hours.filter((h) => h.dayOfWeek === dayOfWeek && !h.isClosed);

    const activeBlock = todaysBlocks.find((block) => {
      const openM = parseMinutes(block.openTime);
      const closeM = parseMinutes(block.closeTime);
      if (openM === null || closeM === null) return false;
      if (closeM < openM) return minutes >= openM;
      return minutes >= openM && minutes <= closeM;
    });

    if (activeBlock) {
      parts.push(`Abierto hoy hasta ${formatSpanish12h(activeBlock.closeTime)}`);
    } else {
      parts.push("Cerrado ahora");
    }
  }

  const city = tenant.city?.trim();
  if (tenant.allowDelivery && city) {
    parts.push(`Entregas en ${city}`);
  }

  return parts;
}

/**
 * Returns catalog items ordered with highlighted items first while preserving original order within each group.
 */
export function sortCatalogItemsHighlightedFirst(
  items: LumaCatalogItem[]
): LumaCatalogItem[] {
  const highlighted: LumaCatalogItem[] = [];
  const regular: LumaCatalogItem[] = [];
  for (const item of items) {
    if (item.isHighlighted) {
      highlighted.push(item);
    } else {
      regular.push(item);
    }
  }
  return [...highlighted, ...regular];
}

export function flattenCategoriesHighlightedFirst(
  categories: LumaCatalogCategory[]
): LumaCatalogItem[] {
  const seen = new Set<string>();
  const collected: LumaCatalogItem[] = [];

  const pushUnique = (item: LumaCatalogItem) => {
    if (seen.has(item.id)) return;
    seen.add(item.id);
    collected.push(item);
  };

  for (const cat of categories) {
    for (const item of cat.items) pushUnique(item);
    for (const sub of cat.subcategories ?? []) {
      for (const item of sub.items) pushUnique(item);
    }
  }

  return sortCatalogItemsHighlightedFirst(collected);
}

export function formatBusinessHoursRows(
  hours: LumaTenantContext["businessHours"]
): FormattedHourRow[] {
  if (!Array.isArray(hours) || hours.length === 0) return [];
  return [...hours]
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek)
    .map((h) => ({
      dayLabel: DAY_NAMES_SHORT[h.dayOfWeek] ?? `Día ${h.dayOfWeek}`,
      hoursLabel: h.isClosed
        ? "Cerrado"
        : `${formatSpanish12h(h.openTime)} – ${formatSpanish12h(h.closeTime)}`,
      isClosed: Boolean(h.isClosed),
    }));
}

export type FloralSortBy = "featured" | "price-asc" | "price-desc";
export type FloralPriceRange = "all" | "under-80" | "80-150" | "over-150";

export function getCategoryItemsUnique(category: LumaCatalogCategory): LumaCatalogItem[] {
  const seen = new Set<string>();
  const list: LumaCatalogItem[] = [];

  for (const item of category.items) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      list.push(item);
    }
  }
  for (const sub of category.subcategories ?? []) {
    for (const item of sub.items) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        list.push(item);
      }
    }
  }
  return list;
}

export function getCategoryItemCount(category: LumaCatalogCategory): number {
  return getCategoryItemsUnique(category).length;
}

export function filterAndSortFloralItems(
  items: LumaCatalogItem[],
  options: {
    categoryId: string;
    subcategoryId: string;
    searchQuery: string;
    priceRange: FloralPriceRange;
    sortBy: FloralSortBy;
  }
): LumaCatalogItem[] {
  const normalizedQuery = options.searchQuery.trim().toLowerCase();

  const filtered = items.filter((item) => {
    if (options.categoryId !== "all" && item.categoryId !== options.categoryId) {
      return false;
    }
    if (
      options.categoryId !== "all" &&
      options.subcategoryId !== "all" &&
      item.subcategoryId !== options.subcategoryId
    ) {
      return false;
    }
    if (normalizedQuery) {
      const haystack = [
        item.name,
        item.description ?? "",
        item.categoryName ?? "",
        item.subcategoryName ?? "",
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(normalizedQuery)) {
        return false;
      }
    }
    if (options.priceRange !== "all") {
      const price = getStartingPrice(item).amount;
      if (options.priceRange === "under-80" && price > 80000) return false;
      if (options.priceRange === "80-150" && (price < 80000 || price > 150000)) return false;
      if (options.priceRange === "over-150" && price <= 150000) return false;
    }
    return true;
  });

  if (options.sortBy === "price-asc") {
    return [...filtered].sort(
      (a, b) => getStartingPrice(a).amount - getStartingPrice(b).amount
    );
  }
  if (options.sortBy === "price-desc") {
    return [...filtered].sort(
      (a, b) => getStartingPrice(b).amount - getStartingPrice(a).amount
    );
  }

  return sortCatalogItemsHighlightedFirst(filtered);
}
