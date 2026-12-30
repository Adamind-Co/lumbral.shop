"use client";

import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import { computeProductPricing } from "@/lib/pricing/discount-engine";
import { useStorefrontCart } from "@/hooks/useStorefrontCart";
import { formatCOP } from "./useStorefrontCatalogState";
import { buildProductShareText } from "@/lib/storefront/share";
import type { LumaCatalogItem, LumaTenantContext } from "../contracts";

export interface UseProductDetailStateArgs {
  tenant: LumaTenantContext;
  item: LumaCatalogItem;
}

/**
 * Estado compartido y lógica de carrito/galería/descuentos/guías para todas las vistas
 * de detalle de producto específicas por plantilla (/a/[productSlug]).
 */
export function useProductDetailState({ tenant, item }: UseProductDetailStateArgs) {
  const images = useMemo(() => {
    const list = item.images && item.images.length > 0 ? item.images : [];
    if (list.length > 0) return list;
    return item.imageUrl ? [item.imageUrl] : [];
  }, [item.images, item.imageUrl]);

  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [selections, setSelections] = useState<Record<string, string[]>>({});
  const [copied, setCopied] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);

  // El carrito es el flujo central de todas las plantillas de Luma
  const { cart, setCart } = useStorefrontCart(tenant.id, false);

  const pricing = useMemo(
    () =>
      computeProductPricing({
        price: item.price,
        compareAtPrice: item.compareAtPrice,
        discount: item.discount,
      }),
    [item.price, item.compareAtPrice, item.discount]
  );

  const totalItems = useMemo(
    () => cart.reduce((acc, c) => acc + c.quantity, 0),
    [cart]
  );

  const totalAmount = useMemo(
    () => cart.reduce((acc, c) => acc + c.subtotal, 0),
    [cart]
  );

  const safeActiveIndex = images.length > 0 ? activeImageIndex % images.length : 0;
  const currentPhoto = images[safeActiveIndex] ?? null;

  const goPrevImage = useCallback(() => {
    if (images.length <= 1) return;
    setActiveImageIndex((prev) => (prev - 1 + images.length) % images.length);
  }, [images.length]);

  const goNextImage = useCallback(() => {
    if (images.length <= 1) return;
    setActiveImageIndex((prev) => (prev + 1) % images.length);
  }, [images.length]);

  const toggleOption = useCallback(
    (groupId: string, optionId: string, maxSelections: number) => {
      setSelections((prev) => {
        const current = prev[groupId] || [];
        if (current.includes(optionId)) {
          return { ...prev, [groupId]: current.filter((id) => id !== optionId) };
        }
        if (maxSelections === 1) {
          return { ...prev, [groupId]: [optionId] };
        }
        if (current.length >= maxSelections) {
          return prev;
        }
        return { ...prev, [groupId]: [...current, optionId] };
      });
    },
    []
  );

  const missingRequiredGroup = useMemo(() => {
    for (const g of item.modifierGroups ?? []) {
      const count = (selections[g.id] || []).length;
      if (count < g.minSelections) {
        return g;
      }
    }
    return null;
  }, [item.modifierGroups, selections]);

  const modifiersExtra = useMemo(() => {
    let extra = 0;
    for (const group of item.modifierGroups ?? []) {
      const chosen = selections[group.id] || [];
      for (const optId of chosen) {
        const opt = group.options.find((o) => o.id === optId);
        if (opt) extra += opt.priceExtra;
      }
    }
    return extra;
  }, [item.modifierGroups, selections]);

  const unitPrice = pricing.effectivePrice + modifiersExtra;
  const lineSubtotal = unitPrice * quantity;

  const incrementQuantity = useCallback(() => {
    setQuantity((q) => q + 1);
  }, []);

  const decrementQuantity = useCallback(() => {
    setQuantity((q) => Math.max(1, q - 1));
  }, []);

  // Several templates pass this straight to onClick, so only a string counts as a slot
  const handleAddToCart = useCallback((suggestedSlot?: unknown) => {
    const slot = typeof suggestedSlot === "string" ? suggestedSlot.trim() : "";
    if (missingRequiredGroup) {
      toast.error(`Selecciona al menos una opción en "${missingRequiredGroup.name}"`);
      return;
    }

    setCart((prev) => [
      ...prev,
      {
        id: `${item.id}-${Date.now()}`,
        menuItem: {
          id: item.id,
          name: item.name,
          description: item.description,
          price: pricing.effectivePrice,
          imageUrl: images[0] ?? item.imageUrl,
          modifierGroups: item.modifierGroups,
        },
        quantity,
        selections,
        subtotal: lineSubtotal,
        ...(slot ? { suggestedSlot: slot } : {}),
      },
    ]);
    toast.success(`"${item.name}" agregado a tu pedido`);
    setCartOpen(true);
  }, [
    missingRequiredGroup,
    setCart,
    item,
    pricing.effectivePrice,
    images,
    quantity,
    selections,
    lineSubtotal,
  ]);

  const handleShare = useCallback(async () => {
    if (typeof window === "undefined") return;
    const shareUrl = `${window.location.origin}/${tenant.slug}/a/${item.slug}`;
    const shareData: ShareData = {
      title: `${item.name} · ${tenant.name}`,
      // Short on purpose: long descriptions make shared messages unreadable. The link preview
      // (title, photo, description) already comes from the page's Open Graph tags.
      text: buildProductShareText(item.name),
      url: shareUrl,
    };

    try {
      if (typeof navigator.share === "function") {
        if (!navigator.canShare || navigator.canShare(shareData)) {
          await navigator.share(shareData);
          return;
        }
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
    }

    try {
      await navigator.clipboard?.writeText(`${shareData.text}\n${shareUrl}`);
      setCopied(true);
      toast.success("Enlace del producto copiado");
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Clipboard unavailable in some environments
    }
  }, [tenant.slug, tenant.name, item.slug, item.name]);

  const directWhatsAppUrl = useMemo(() => {
    const clean = (tenant.whatsappNumber || tenant.phone || "").replace(/\D/g, "");
    if (!clean) return tenant.whatsappUrl;
    const normalized = clean.length === 10 && clean.startsWith("3") ? `57${clean}` : clean;
    const productLink = `/${tenant.slug}/a/${item.slug}`;
    const fullLink =
      typeof window !== "undefined" ? `${window.location.origin}${productLink}` : productLink;

    const chosenSummary = (item.modifierGroups ?? [])
      .map((group) => {
        const ids = selections[group.id] || [];
        if (ids.length === 0) return null;
        const names = ids
          .map((id) => group.options.find((o) => o.id === id)?.name)
          .filter(Boolean);
        return names.length > 0 ? `${group.name}: ${names.join(", ")}` : null;
      })
      .filter(Boolean)
      .join(" | ");

    const optionPart = chosenSummary ? ` (${chosenSummary})` : "";
    const text = encodeURIComponent(
      `Hola ${tenant.name}, me interesa *${item.name}*${optionPart} · ${formatCOP(
        unitPrice
      )}. Enlace: ${fullLink}`
    );
    return `https://api.whatsapp.com/send?phone=${normalized}&text=${text}`;
  }, [
    tenant.whatsappNumber,
    tenant.phone,
    tenant.whatsappUrl,
    tenant.name,
    tenant.slug,
    item.name,
    item.slug,
    item.modifierGroups,
    selections,
    unitPrice,
  ]);

  const recommendations = item.details?.recommendations ?? [];
  const hasDetails = recommendations.length > 0;

  return {
    images,
    activeImageIndex: safeActiveIndex,
    setActiveImageIndex,
    currentPhoto,
    goPrevImage,
    goNextImage,
    lightboxSrc,
    setLightboxSrc,
    pricing,
    selections,
    toggleOption,
    missingRequiredGroup,
    isSelectionValid: !missingRequiredGroup,
    modifiersExtra,
    unitPrice,
    lineSubtotal,
    quantity,
    incrementQuantity,
    decrementQuantity,
    cart,
    setCart,
    totalItems,
    totalAmount,
    cartOpen,
    setCartOpen,
    handleAddToCart,
    copied,
    handleShare,
    directWhatsAppUrl,
    recommendations,
    hasDetails,
    formatCOP,
  };
}
