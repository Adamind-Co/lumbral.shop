"use client";

import { useCartStore } from "@/lib/storefront/core/cart-store";

/**
 * Persists storefront cart items per tenant across navigation between catalog and product pages.
 * Backed by the shared `useSyncExternalStore` cart-store.
 */
export function useStorefrontCart(tenantId: string, disabled = false) {
  return useCartStore(tenantId, disabled);
}
