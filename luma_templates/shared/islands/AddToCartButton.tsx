"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { addCartItem } from "@/lib/storefront/core/cart-store";
import { buildQuickCartItem, itemRequiresOptionSelection } from "../useStorefrontCatalogState";
import type { LumaCatalogItem } from "../../contracts";

interface AddToCartButtonProps {
  tenantId: string;
  tenantSlug: string;
  item: LumaCatalogItem;
  isPreview?: boolean;
  className?: string;
  style?: React.CSSProperties;
  ariaLabel?: string;
  children?: React.ReactNode;
}

/**
 * Shared client island for quick-adding a product to the cart store
 * or navigating to its detail page when option selection is required.
 */
export function AddToCartButton({
  tenantId,
  tenantSlug,
  item,
  isPreview = false,
  className,
  style,
  ariaLabel,
  children,
}: AddToCartButtonProps) {
  const router = useRouter();

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (isPreview) return;

    if (itemRequiresOptionSelection(item)) {
      router.push(`/${tenantSlug}/a/${item.slug}`);
      return;
    }

    addCartItem(tenantId, buildQuickCartItem(item));
    toast.success(`"${item.name}" agregado al pedido`);
  };

  return (
    <button
      type="button"
      className={className}
      style={{ border: "none", cursor: isPreview ? "default" : "pointer", ...style }}
      aria-label={ariaLabel ?? `Agregar ${item.name}`}
      onClick={handleClick}
    >
      {children ?? <Plus size={15} />}
    </button>
  );
}
