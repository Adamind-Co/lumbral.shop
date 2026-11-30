"use client";

import { useCallback, useSyncExternalStore } from "react";
import { computeProductPricing } from "@/lib/pricing/discount-engine";
import type { LumaCatalogItem } from "@/luma_templates/contracts";
import type { StorefrontCartItem } from "./types";

const EMPTY_CART: StorefrontCartItem[] = [];
const listeners = new Map<string, Set<() => void>>();
const memoryCache = new Map<string, StorefrontCartItem[]>();

function getStorageKey(tenantId: string): string {
  return `luma_cart_${tenantId}`;
}

function readFromSessionStorage(tenantId: string): StorefrontCartItem[] {
  if (typeof window === "undefined" || !tenantId || tenantId === "preview") {
    return EMPTY_CART;
  }
  try {
    const raw = sessionStorage.getItem(getStorageKey(tenantId));
    if (!raw) return EMPTY_CART;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? (parsed as StorefrontCartItem[]) : EMPTY_CART;
  } catch {
    return EMPTY_CART;
  }
}

function getSnapshot(tenantId: string): StorefrontCartItem[] {
  if (typeof window === "undefined" || !tenantId || tenantId === "preview") {
    return EMPTY_CART;
  }
  if (!memoryCache.has(tenantId)) {
    memoryCache.set(tenantId, readFromSessionStorage(tenantId));
  }
  return memoryCache.get(tenantId) ?? EMPTY_CART;
}

function getServerSnapshot(): StorefrontCartItem[] {
  return EMPTY_CART;
}

function emitChange(tenantId: string) {
  const subs = listeners.get(tenantId);
  if (!subs) return;
  for (const listener of subs) {
    listener();
  }
}

export function setCartItems(
  tenantId: string,
  updater: StorefrontCartItem[] | ((prev: StorefrontCartItem[]) => StorefrontCartItem[])
) {
  if (!tenantId || tenantId === "preview") return;
  const prev = getSnapshot(tenantId);
  const next = typeof updater === "function" ? updater(prev) : updater;
  const normalized = next.length > 0 ? next : EMPTY_CART;
  memoryCache.set(tenantId, normalized);
  if (typeof window !== "undefined") {
    try {
      sessionStorage.setItem(getStorageKey(tenantId), JSON.stringify(normalized));
    } catch {
      // Ignore sessionStorage quota or privacy-mode errors
    }
  }
  emitChange(tenantId);
}

export function addCartItem(tenantId: string, item: StorefrontCartItem) {
  setCartItems(tenantId, (prev) => [...prev, item]);
}

export function updateCartItemQuantity(tenantId: string, cartItemId: string, delta: number) {
  setCartItems(tenantId, (prev) =>
    prev.map((item) => {
      if (item.id !== cartItemId) return item;
      const newQty = Math.max(1, item.quantity + delta);
      return {
        ...item,
        quantity: newQty,
        subtotal: (item.subtotal / item.quantity) * newQty,
      };
    })
  );
}

export function removeCartItem(tenantId: string, cartItemId: string) {
  setCartItems(tenantId, (prev) => prev.filter((item) => item.id !== cartItemId));
}

export function clearCart(tenantId: string) {
  setCartItems(tenantId, EMPTY_CART);
}

/**
 * Reconciles persisted cart items against the live catalog:
 * - Drops items that no longer exist or became unavailable.
 * - Recomputes unit prices (including expired `endsAt` discounts) and subtotals.
 */
export function reconcileCartWithCatalog(
  tenantId: string,
  catalogItems: LumaCatalogItem[]
) {
  if (!tenantId || tenantId === "preview" || catalogItems.length === 0) return;

  const byId = new Map(catalogItems.map((item) => [item.id, item]));
  const prev = getSnapshot(tenantId);
  if (prev.length === 0) return;

  let changed = false;
  const next: StorefrontCartItem[] = [];

  for (const cartItem of prev) {
    const live = byId.get(cartItem.menuItem.id);
    if (!live || !live.isAvailable) {
      changed = true;
      continue;
    }

    const pricing = computeProductPricing({
      price: live.price,
      compareAtPrice: live.compareAtPrice,
      discount: live.discount,
    });
    const unitPrice = pricing.effectivePrice;

    let extras = 0;
    if (cartItem.menuItem.modifierGroups) {
      for (const group of cartItem.menuItem.modifierGroups) {
        const selected = cartItem.selections[group.id] || [];
        for (const optId of selected) {
          const opt = group.options.find((o) => o.id === optId);
          if (opt) extras += Math.round(opt.priceExtra || 0);
        }
      }
    }

    const expectedSubtotal = Math.round((unitPrice + extras) * cartItem.quantity);
    if (
      cartItem.menuItem.price !== unitPrice ||
      cartItem.subtotal !== expectedSubtotal ||
      cartItem.menuItem.name !== live.name
    ) {
      changed = true;
      next.push({
        ...cartItem,
        menuItem: {
          ...cartItem.menuItem,
          name: live.name,
          price: unitPrice,
          imageUrl: live.images?.[0] || live.imageUrl,
        },
        subtotal: expectedSubtotal,
      });
    } else {
      next.push(cartItem);
    }
  }

  if (changed) {
    setCartItems(tenantId, next);
  }
}

function subscribe(tenantId: string, listener: () => void): () => void {
  if (!tenantId || tenantId === "preview") {
    return () => {};
  }
  let subs = listeners.get(tenantId);
  if (!subs) {
    subs = new Set();
    listeners.set(tenantId, subs);
  }
  subs.add(listener);

  const onStorage = (e: StorageEvent) => {
    if (e.key === getStorageKey(tenantId)) {
      memoryCache.set(tenantId, readFromSessionStorage(tenantId));
      emitChange(tenantId);
    }
  };

  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }

  return () => {
    subs?.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

/**
 * React hook backed by useSyncExternalStore + sessionStorage.
 * Guarantees synchronized cart state across all client islands on the page.
 */
export function useCartStore(tenantId: string, disabled = false) {
  const subscribeFn = useCallback(
    (listener: () => void) => (disabled ? () => {} : subscribe(tenantId, listener)),
    [tenantId, disabled]
  );

  const getSnapshotFn = useCallback(
    () => (disabled ? EMPTY_CART : getSnapshot(tenantId)),
    [tenantId, disabled]
  );

  const cart = useSyncExternalStore(subscribeFn, getSnapshotFn, getServerSnapshot);

  const setCart = useCallback<React.Dispatch<React.SetStateAction<StorefrontCartItem[]>>>(
    (updater) => {
      if (disabled) return;
      setCartItems(tenantId, updater);
    },
    [tenantId, disabled]
  );

  return { cart, setCart };
}
