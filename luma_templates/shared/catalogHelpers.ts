import { computeProductPricing, type ComputedProductPricing } from "@/lib/pricing/discount-engine";
import { formatCOP } from "@/lib/storefront/core/whatsapp-message";
import type { LumaCatalogItem } from "../contracts";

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
