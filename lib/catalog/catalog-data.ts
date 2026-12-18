import "server-only";
import { menuRepository } from "@/lib/repositories/menu.repository";
import {
  normalizeProductDetails,
  normalizeProductDiscount,
  normalizeProductImages,
  type ProductDetailsConfig,
  type ProductDiscountConfig,
} from "@/lib/types/product";

export interface SerializedModifierOption {
  id: string;
  name: string;
  priceExtra: number;
  isAvailable: boolean;
}

export interface SerializedModifierGroup {
  id: string;
  name: string;
  previousName?: string;
  isRequired: boolean;
  minSelections: number;
  maxSelections: number;
  saveAsReusable?: boolean;
  options: SerializedModifierOption[];
}

export interface SerializedMenuItem {
  id: string;
  catalogItemId?: string;
  internalCode?: string;
  slug: string | null;
  name: string;
  description: string | null;
  price: number;
  compareAtPrice: number | null;
  imageUrl: string | null;
  images: string[];
  discount: ProductDiscountConfig | null;
  details: ProductDetailsConfig;
  isAvailable: boolean;
  trackInventory?: boolean;
  stockAvailable?: number;
  stockPolicy?: string;
  modifierGroups: SerializedModifierGroup[];
}

export interface SerializedCategory {
  id: string;
  name: string;
  description: string | null;
  parentId: string | null;
  items: SerializedMenuItem[];
}

export interface SerializedCatalog {
  id: string;
  tenantId: string;
  reusableModifierGroups: SerializedModifierGroup[];
  categories: SerializedCategory[];
}

export async function getSanitizedCatalogForTenant(
  tenantId: string
): Promise<SerializedCatalog | null> {
  const menu = await menuRepository.getFullMenu(tenantId);
  if (!menu) return null;

  return {
    id: menu.id,
    tenantId,
    reusableModifierGroups: (menu.reusableModifierGroups ?? []).map((g) => ({
      id: g.id,
      name: g.name,
      isRequired: g.isRequired,
      minSelections: g.minSelections,
      maxSelections: g.maxSelections,
      options: g.options.map((o) => ({
        id: o.id,
        name: o.name,
        priceExtra: Number(o.priceExtra),
        isAvailable: Boolean(o.isAvailable),
      })),
    })),
    categories: menu.categories.map((cat) => ({
      id: cat.id,
      name: cat.name,
      description: cat.description ?? null,
      parentId: cat.parentId ?? null,
      items: cat.items.map((item) => {
        const images = normalizeProductImages(item.imageUrl ?? null, item.imagesJson);
        const rawCompare =
          item.compareAtPrice !== null && item.compareAtPrice !== undefined
            ? Number(item.compareAtPrice)
            : null;
        const rawGroups =
          (
            item as unknown as {
              modifierGroups?: Array<{
                id: string;
                name: string;
                isRequired: boolean;
                minSelections: number;
                maxSelections: number;
                options: Array<{
                  id: string;
                  name: string;
                  priceExtra: number | string | object;
                  isAvailable: boolean;
                }>;
              }>;
            }
          ).modifierGroups ?? [];

        const rawItem = item as unknown as {
          catalogItemId?: string;
          internalCode?: string;
          trackInventory?: boolean;
          stockAvailable?: number;
          stockPolicy?: string;
        };

        return {
          id: item.id,
          catalogItemId: rawItem.catalogItemId,
          internalCode: rawItem.internalCode,
          slug: item.slug ?? null,
          name: item.name,
          description: item.description ?? null,
          price: Number(item.price),
          compareAtPrice:
            rawCompare !== null && Number.isFinite(rawCompare) && rawCompare > 0
              ? rawCompare
              : null,
          imageUrl: images[0] ?? item.imageUrl ?? null,
          images,
          discount: normalizeProductDiscount(item.discountJson),
          details: normalizeProductDetails(item.detailsJson),
          isAvailable: Boolean(item.isAvailable),
          trackInventory: rawItem.trackInventory,
          stockAvailable: rawItem.stockAvailable,
          stockPolicy: rawItem.stockPolicy,
          modifierGroups: rawGroups.map((g) => ({
            id: g.id,
            name: g.name,
            isRequired: g.isRequired,
            minSelections: g.minSelections,
            maxSelections: g.maxSelections,
            options: g.options.map((o) => ({
              id: o.id,
              name: o.name,
              priceExtra: Number(o.priceExtra),
              isAvailable: Boolean(o.isAvailable),
            })),
          })),
        };
      }),
    })),
  };
}
