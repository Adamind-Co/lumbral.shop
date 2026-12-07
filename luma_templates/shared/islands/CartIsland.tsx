"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { ShoppingBag } from "lucide-react";
import { reconcileCartWithCatalog, useCartStore } from "@/lib/storefront/core/cart-store";
import { formatCOP } from "@/lib/storefront/core/whatsapp-message";
import { isStoreOpenNow } from "@/lib/utils";
import type { TemplateId } from "@/lib/types/landing";
import type {
  LumaBusinessHour,
  LumaCartDrawerComponent,
  LumaCatalogItem,
} from "../../contracts";

const LazyCartDrawer = dynamic(
  () => import("@/components/public/CartDrawer").then((mod) => mod.CartDrawer),
  { ssr: false }
);

/**
 * Registro opcional de CartDrawer personalizado por plantilla.
 * Si una plantilla no tiene entrada aquí, se usa LazyCartDrawer (por defecto).
 */
const TEMPLATE_CART_DRAWERS: Partial<Record<TemplateId, LumaCartDrawerComponent>> = {
  "urban-catalog": dynamic(
    () =>
      import("../../urban-catalog/components/UrbanCartDrawer").then(
        (mod) => mod.UrbanCartDrawer
      ),
    { ssr: false }
  ),
  "floral-catalog": dynamic(
    () =>
      import("../../floral-catalog/components/FloralCartDrawer").then(
        (mod) => mod.FloralCartDrawer
      ),
    { ssr: false }
  ),
};

interface CartIslandProps {
  tenantId: string;
  templateId?: TemplateId;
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
  totalClassName?: string;
  showPillTotal?: boolean;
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
  templateId,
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
  totalClassName,
  showPillTotal = false,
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

  const ActiveCartDrawer =
    (templateId && TEMPLATE_CART_DRAWERS[templateId]) || LazyCartDrawer;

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
          {showPillTotal && totalCartCount > 0 && (
            <span className={totalClassName}>{formatCOP(totalCartPrice)}</span>
          )}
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
        <ActiveCartDrawer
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
