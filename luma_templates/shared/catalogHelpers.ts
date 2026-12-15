import { computeProductPricing, type ComputedProductPricing } from "@/lib/pricing/discount-engine";
import { formatCOP } from "@/lib/storefront/core/whatsapp-message";
import type {
  LumaBusinessHour,
  LumaCatalogCategory,
  LumaCatalogItem,
} from "../contracts";

export { formatCOP };

export function getEffectiveItemPrice(item: LumaCatalogItem): ComputedProductPricing {
  return computeProductPricing({
    price: item.price,
    compareAtPrice: item.compareAtPrice,
    discount: item.discount,
  });
}

export function getItemPhotoCount(item: LumaCatalogItem): number {
  if (typeof item.photoCount === "number") return item.photoCount;
  return item.images?.length ?? (item.imageUrl ? 1 : 0);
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

export function formatBusinessHoursRows(
  hours: LumaBusinessHour[]
): Array<{ day: string; hours: string }> {
  if (!hours || hours.length === 0) return [];
  const order = [1, 2, 3, 4, 5, 6, 0];
  return order
    .map((dow) => {
      const entry = hours.find((h) => h.dayOfWeek === dow);
      if (!entry) return null;
      return {
        day: DAY_NAMES_FULL[dow],
        hours: entry.isClosed ? "Cerrado" : `${entry.openTime} – ${entry.closeTime}`,
      };
    })
    .filter(Boolean) as Array<{ day: string; hours: string }>;
}

export function getCategoryItemsUnique(category: LumaCatalogCategory): LumaCatalogItem[] {
  const seen = new Set<string>();
  const items: LumaCatalogItem[] = [];
  for (const item of category.items) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      items.push(item);
    }
  }
  for (const sub of category.subcategories ?? []) {
    for (const item of sub.items) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        items.push(item);
      }
    }
  }
  return items;
}

export function getCategoryItemCount(category: LumaCatalogCategory): number {
  return getCategoryItemsUnique(category).length;
}
