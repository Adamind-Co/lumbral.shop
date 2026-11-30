"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { ShoppingBag } from "lucide-react";
import { reconcileCartWithCatalog, useCartStore } from "@/lib/storefront/core/cart-store";
import { formatCOP } from "@/lib/storefront/core/whatsapp-message";
import { isStoreOpenNow } from "@/lib/utils";
import type { LumaBusinessHour, LumaCatalogItem } from "../../contracts";

const LazyCartDrawer = dynamic(
  () => import("@/components/public/CartDrawer").then((mod) => mod.CartDrawer),
  { ssr: false }
);

interface CartIslandProps {
  tenantId: string;
  brandColor: string;
  buttonTextColor?: string;
  isStoreOpenFallback: boolean;
  businessHours?: LumaBusinessHour[];
  catalogItems?: LumaCatalogItem[];
  allowTakeout: boolean;
  allowDelivery: boolean;
  allowWhatsAppOrdering: boolean;
  whatsappNumber: string | null;
  isPreview?: boolean;
  pillClassName?: string;
  pillStyle?: React.CSSProperties;
  badgeClassName?: string;
  stickyClassName?: string;
  stickyStyle?: React.CSSProperties;
  showStickyBar?: boolean;
  showHeaderPill?: boolean;
}

/**
 * Shared client island for the Cart trigger (header pill + optional sticky bar)
 * and lazy-loaded CartDrawer (downloaded only when opened).
 */
export function CartIsland({
  tenantId,
  brandColor,
  buttonTextColor = "#FFFFFF",
  isStoreOpenFallback,
  businessHours,
  catalogItems,
  allowTakeout,
  allowDelivery,
  allowWhatsAppOrdering,
  whatsappNumber,
  isPreview = false,
  pillClassName,
  pillStyle,
  badgeClassName,
  stickyClassName,
  stickyStyle,
  showStickyBar = true,
  showHeaderPill = true,
}: CartIslandProps) {
  const { cart, setCart } = useCartStore(tenantId, isPreview);
  const [isCartOpen, setIsCartOpen] = useState(false);

  useEffect(() => {
    if (!isPreview && catalogItems && catalogItems.length > 0) {
      reconcileCartWithCatalog(tenantId, catalogItems);
    }
  }, [tenantId, catalogItems, isPreview, isCartOpen]);

  const totalCartCount = cart.reduce((acc, item) => acc + item.quantity, 0);
  const totalCartPrice = cart.reduce((acc, item) => acc + item.subtotal, 0);

  const isStoreOpen = useMemo(() => {
    if (businessHours && businessHours.length > 0) {
      return isStoreOpenNow(businessHours);
    }
    return isStoreOpenFallback;
  }, [businessHours, isStoreOpenFallback]);

  if (isPreview) return null;

  return (
    <>
      {showHeaderPill && (
        <button
          type="button"
          className={pillClassName}
          style={pillStyle}
          aria-label="Abrir carrito"
          onClick={() => setIsCartOpen(true)}
        >
          <ShoppingBag size={15} />
          <span className={badgeClassName}>{totalCartCount}</span>
        </button>
      )}

      {showStickyBar && totalCartCount > 0 && (
        <button
          type="button"
          className={stickyClassName}
          style={stickyStyle}
          onClick={() => setIsCartOpen(true)}
        >
          <span>Ver pedido ({totalCartCount})</span>
          <span>{formatCOP(totalCartPrice)}</span>
        </button>
      )}

      {isCartOpen && (
        <LazyCartDrawer
          tenantId={tenantId}
          isOpen={isCartOpen}
          onClose={() => setIsCartOpen(false)}
          cart={cart}
          setCart={setCart}
          brandColor={brandColor}
          buttonTextColor={buttonTextColor}
          isStoreOpen={isStoreOpen}
          allowTakeout={allowTakeout}
          allowDelivery={allowDelivery}
          allowWhatsAppOrdering={allowWhatsAppOrdering}
          whatsappNumber={whatsappNumber}
        />
      )}
    </>
  );
}
