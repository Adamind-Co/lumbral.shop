import { computeProductPricing, type ComputedProductPricing } from "@/lib/pricing/discount-engine";
import { buildProductSlug } from "@/lib/slug";
import {
  normalizeProductDetails,
  normalizeProductDiscount,
  normalizeProductImages,
} from "@/lib/types/product";
import type { LumaCatalogCategory, LumaCatalogItem } from "@/luma_templates/contracts";

interface RawModifierOption {
  id: string;
  name: string;
  priceExtra: number | string | object;
  isAvailable: boolean;
}

interface RawModifierGroup {
  id: string;
  name: string;
  isRequired: boolean;
  minSelections: number;
  maxSelections: number;
  options: RawModifierOption[];
}

interface RawMenuItem {
  id: string;
  catalogItemId?: string;
  internalCode?: string;
  name: string;
  slug?: string | null;
  description?: string | null;
  price: number | string | object;
  compareAtPrice?: number | string | object | null;
  imageUrl?: string | null;
  imagesJson?: unknown;
  discountJson?: unknown;
  detailsJson?: unknown;
  isAvailable: boolean;
  isHighlighted: boolean;
  trackInventory?: boolean;
  stockAvailable?: number;
  stockPolicy?: string;
  modifierGroups?: RawModifierGroup[];
}

interface RawCategory {
  id: string;
  name: string;
  description?: string | null;
  imageUrl?: string | null;
  parentId?: string | null;
  sortOrder?: number;
  items: RawMenuItem[];
}

interface RawMenu {
  categories: RawCategory[];
}

function serializeItem(
  item: RawMenuItem,
  categoryId: string,
  categoryName: string,
  subcategoryId: string | null,
  subcategoryName: string | null
): LumaCatalogItem {
  const images = normalizeProductImages(item.imageUrl ?? null, item.imagesJson);
  const primaryImage = images[0] ?? item.imageUrl ?? null;
  const rawCompare =
    item.compareAtPrice !== null && item.compareAtPrice !== undefined
      ? Number(item.compareAtPrice)
      : null;

  return {
    id: item.id,
    catalogItemId: item.catalogItemId,
    internalCode: item.internalCode,
    slug: item.slug?.trim() || buildProductSlug(item.name, item.id),
    name: item.name,
    description: item.description ?? null,
    price: Math.round(Number(item.price) || 0),
    compareAtPrice:
      rawCompare !== null && Number.isFinite(rawCompare) && rawCompare > 0
        ? Math.round(rawCompare)
        : null,
    imageUrl: primaryImage,
    images,
    discount: normalizeProductDiscount(item.discountJson),
    details: normalizeProductDetails(item.detailsJson),
    categoryId,
    categoryName,
    subcategoryId,
    subcategoryName,
    isAvailable: Boolean(item.isAvailable),
    isHighlighted: Boolean(item.isHighlighted),
    trackInventory: item.trackInventory,
    stockAvailable: item.stockAvailable,
    stockPolicy: item.stockPolicy,
    modifierGroups: Array.isArray(item.modifierGroups)
      ? item.modifierGroups.map((g) => ({
          id: g.id,
          name: g.name,
          isRequired: Boolean(g.isRequired),
          minSelections: Number(g.minSelections) || 0,
          maxSelections: Number(g.maxSelections) || 1,
          options: (g.options || []).map((o) => ({
            id: o.id,
            name: o.name,
            priceExtra: Math.round(Number(o.priceExtra) || 0),
            isAvailable: Boolean(o.isAvailable),
          })),
        }))
      : [],
  };
}

/**
 * Transforms Prisma menu categories into a 2-level hierarchy (root categories + subcategories)
 * with plain JSON-safe primitives for storefront rendering and search.
 */
export function buildCatalogCategoriesFromMenu(
  menu: RawMenu | null | undefined
): LumaCatalogCategory[] {
  if (!menu?.categories?.length) return [];

  const byId = new Map<string, RawCategory>();
  for (const cat of menu.categories) {
    byId.set(cat.id, cat);
  }

  const rootCategories: LumaCatalogCategory[] = [];
  const rootMap = new Map<string, LumaCatalogCategory>();

  // First pass: root categories (or orphan subcategories treated as root)
  for (const cat of menu.categories) {
    if (!cat.parentId || !byId.has(cat.parentId)) {
      const rootNode: LumaCatalogCategory = {
        id: cat.id,
        name: cat.name,
        description: cat.description ?? null,
        imageUrl: cat.imageUrl ?? null,
        parentId: null,
        subcategories: [],
        items: cat.items.map((item) => serializeItem(item, cat.id, cat.name, null, null)),
      };
      rootCategories.push(rootNode);
      rootMap.set(cat.id, rootNode);
    }
  }

  // Second pass: attach subcategories to their root parent
  for (const cat of menu.categories) {
    if (cat.parentId && rootMap.has(cat.parentId)) {
      const parent = rootMap.get(cat.parentId)!;
      const subNode: LumaCatalogCategory = {
        id: cat.id,
        name: cat.name,
        description: cat.description ?? null,
        imageUrl: cat.imageUrl ?? null,
        parentId: parent.id,
        subcategories: [],
        items: cat.items.map((item) =>
          serializeItem(item, parent.id, parent.name, cat.id, cat.name)
        ),
      };
      parent.subcategories = parent.subcategories ?? [];
      parent.subcategories.push(subNode);
    }
  }

  return rootCategories;
}

/**
 * Returns all items from a category tree (root items + subcategory items).
 */
export function flattenCatalogItems(categories: LumaCatalogCategory[]): LumaCatalogItem[] {
  const result: LumaCatalogItem[] = [];
  for (const cat of categories) {
    for (const item of cat.items) {
      result.push({
        ...item,
        categoryId: item.categoryId ?? cat.id,
        categoryName: item.categoryName ?? cat.name,
        subcategoryId: item.subcategoryId ?? null,
        subcategoryName: item.subcategoryName ?? null,
      });
    }
    if (cat.subcategories?.length) {
      for (const sub of cat.subcategories) {
        for (const item of sub.items) {
          result.push({
            ...item,
            categoryId: item.categoryId ?? cat.id,
            categoryName: item.categoryName ?? cat.name,
            subcategoryId: item.subcategoryId ?? sub.id,
            subcategoryName: item.subcategoryName ?? sub.name,
          });
        }
      }
    }
  }
  return result;
}

/**
 * Counts all items inside a root category including its subcategories.
 */
export function countCategoryItems(category: LumaCatalogCategory): number {
  const subTotal = (category.subcategories ?? []).reduce(
    (sum, sub) => sum + sub.items.length,
    0
  );
  return category.items.length + subTotal;
}

/**
 * Filters items across category + optional subcategory selection, preserving hierarchy rules.
 */
export function getCategoryAndSubcategoryItems(
  categories: LumaCatalogCategory[],
  selectedCategoryId: string | null | undefined,
  selectedSubcategoryId?: string | null
): LumaCatalogItem[] {
  const isAllCategories = !selectedCategoryId || selectedCategoryId === "all";
  const isAllSubcategories = !selectedSubcategoryId || selectedSubcategoryId === "all";

  if (isAllCategories) {
    return flattenCatalogItems(categories);
  }

  const targetCat = categories.find((c) => c.id === selectedCategoryId);
  if (!targetCat) return [];

  if (!isAllSubcategories) {
    const sub = (targetCat.subcategories ?? []).find((s) => s.id === selectedSubcategoryId);
    return sub ? sub.items : [];
  }

  return [
    ...targetCat.items,
    ...(targetCat.subcategories ?? []).flatMap((sub) => sub.items),
  ];
}

/**
 * Helper to compute pricing for any serialized item.
 */
export function getItemPricing(item: LumaCatalogItem): ComputedProductPricing {
  return computeProductPricing({
    price: item.price,
    compareAtPrice: item.compareAtPrice,
    discount: item.discount,
  });
}
