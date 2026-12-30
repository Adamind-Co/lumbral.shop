import { getStoreStatusSummary } from "../../shared/storeStatus";
import { computeProductPricing } from "@/lib/pricing/discount-engine";
import {
  formatBusinessHoursRows,
  getCategoryItemCount,
  getCategoryItemsUnique,
} from "../../shared/catalogHelpers";
import type {
  LumaBusinessHour,
  LumaCatalogCategory,
  LumaCatalogItem,
  LumaCatalogModifierGroup,
  LumaTenantContext,
} from "../../contracts";

export { formatBusinessHoursRows, getCategoryItemCount, getCategoryItemsUnique };

export type BakerySortBy = "featured" | "price-asc" | "price-desc" | "discount";
export type BakeryPriceRange = "all" | "under-60" | "60-120" | "over-120";

export function flattenBakeryItems(categories: LumaCatalogCategory[]): LumaCatalogItem[] {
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

export function getPortionOrPrimaryGroup(
  item: LumaCatalogItem
): LumaCatalogModifierGroup | null {
  const groups = item.modifierGroups ?? [];
  if (groups.length === 0) return null;
  const portionMatch = groups.find((g) =>
    /(porci[oó]n|tama[nñ]o|libra|personas|medida|presentaci[oó]n)/i.test(g.name)
  );
  return portionMatch ?? groups[0];
}

export function getBakeryStartingPrice(item: LumaCatalogItem): {
  amount: number;
  hasRange: boolean;
} {
  const pricing = computeProductPricing({
    price: item.price,
    compareAtPrice: item.compareAtPrice,
    discount: item.discount,
  });

  const primaryGroup = getPortionOrPrimaryGroup(item);
  if (!primaryGroup || primaryGroup.options.length === 0) {
    return { amount: pricing.effectivePrice, hasRange: false };
  }

  const available = primaryGroup.options.filter((o) => o.isAvailable);
  const pool = available.length > 0 ? available : primaryGroup.options;
  const extras = pool.map((o) => o.priceExtra);
  const minExtra = Math.min(...extras);
  const maxExtra = Math.max(...extras);

  return {
    amount: pricing.effectivePrice + minExtra,
    hasRange: maxExtra > minExtra || primaryGroup.options.length > 1,
  };
}

export function itemRequiresBakeryDetail(item: LumaCatalogItem): boolean {
  if (item.requiresOptionSelection) return true;
  return Boolean(item.modifierGroups && item.modifierGroups.length > 0);
}

export function filterAndSortBakeryItems(
  items: LumaCatalogItem[],
  opts: {
    categoryId: string;
    subcategoryId: string;
    searchQuery: string;
    priceRange: BakeryPriceRange;
    sortBy: BakerySortBy;
  }
): LumaCatalogItem[] {
  const q = opts.searchQuery.trim().toLowerCase();

  const filtered = items.filter((item) => {
    if (opts.categoryId !== "all" && item.categoryId !== opts.categoryId) {
      return false;
    }
    if (opts.subcategoryId !== "all" && item.subcategoryId !== opts.subcategoryId) {
      return false;
    }
    if (q) {
      const haystack = [
        item.name,
        item.description ?? "",
        item.categoryName ?? "",
        item.subcategoryName ?? "",
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    if (opts.priceRange !== "all") {
      const { amount } = getBakeryStartingPrice(item);
      if (opts.priceRange === "under-60" && amount >= 60000) return false;
      if (opts.priceRange === "60-120" && (amount < 60000 || amount > 120000)) return false;
      if (opts.priceRange === "over-120" && amount <= 120000) return false;
    }

    return true;
  });

  if (opts.sortBy === "price-asc") {
    return [...filtered].sort(
      (a, b) => getBakeryStartingPrice(a).amount - getBakeryStartingPrice(b).amount
    );
  }
  if (opts.sortBy === "price-desc") {
    return [...filtered].sort(
      (a, b) => getBakeryStartingPrice(b).amount - getBakeryStartingPrice(a).amount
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

export { getStoreStatusSummary as getBakeryStoreStatusSummary } from "../../shared/storeStatus";
export type { StoreStatusSummary as BakeryStoreStatusSummary } from "../../shared/storeStatus";

export function buildGoogleMapsUrl(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

export function formatPhoneForDisplay(rawPhone: string): {
  display: string;
  telHref: string;
} {
  const digits = rawPhone.replace(/\D/g, "");
  if (!digits) {
    return { display: rawPhone.trim(), telHref: `tel:${rawPhone.trim()}` };
  }
  let local10 = digits;
  if (digits.startsWith("57") && digits.length === 12) {
    local10 = digits.slice(2);
  }
  if (local10.length === 10) {
    return {
      display: `+57 ${local10.slice(0, 3)} ${local10.slice(3, 6)} ${local10.slice(6)}`,
      telHref: `tel:+57${local10}`,
    };
  }
  const prefixed = `+${digits}`;
  return { display: prefixed, telHref: `tel:${prefixed}` };
}

const DAY_NAMES_FULL = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
] as const;

/**
 * Agrupa días consecutivos con el mismo horario, ej.: "Lunes a sábado, 8:00–17:00".
 */
export function groupBusinessHours(hours: LumaBusinessHour[]): string[] {
  if (!Array.isArray(hours) || hours.length === 0) return [];
  const order = [1, 2, 3, 4, 5, 6, 0];
  const ordered = order
    .map((dow) => {
      const h = hours.find((entry) => entry.dayOfWeek === dow);
      if (!h) return null;
      return {
        dow,
        name: DAY_NAMES_FULL[dow],
        label: h.isClosed ? "Cerrado" : `${h.openTime}–${h.closeTime}`,
      };
    })
    .filter(Boolean) as Array<{ dow: number; name: string; label: string }>;

  if (ordered.length === 0) return [];

  const groups: Array<{ start: string; end: string; label: string }> = [];
  for (const item of ordered) {
    const last = groups[groups.length - 1];
    if (last && last.label === item.label) {
      last.end = item.name;
    } else {
      groups.push({ start: item.name, end: item.name, label: item.label });
    }
  }

  return groups.map((g) => {
    const dayRange =
      g.start === g.end ? g.start : `${g.start} a ${g.end.toLowerCase()}`;
    return `${dayRange}, ${g.label}`;
  });
}

export function buildBakeryServiceParts(
  tenant: LumaTenantContext,
  minLeadHours = 0,
  now: Date = new Date()
): { isOpen: boolean; parts: string[] } {
  const { isOpen, minutesToClose } = getStoreStatusSummary(
    tenant.businessHours,
    tenant.isStoreOpen,
    tenant.timezone || "America/Bogota",
    now
  );
  const canOrderToday =
    isOpen && (minutesToClose === null ? minLeadHours === 0 : minLeadHours * 60 <= minutesToClose);

  const parts: string[] = [];
  parts.push(isOpen ? "Abierto" : "Cerrado");
  if (canOrderToday) {
    parts.push("Pide para hoy");
  } else if (minLeadHours > 0) {
    parts.push(`Anticipación mín. ${minLeadHours} h`);
  }
  if (tenant.allowDelivery && tenant.city) {
    parts.push(`Envíos en ${tenant.city}`);
  } else if (tenant.allowDelivery) {
    parts.push("Envíos a domicilio");
  } else if (tenant.allowTakeout) {
    parts.push("Recogida en tienda");
  }

  return { isOpen, parts };
}
