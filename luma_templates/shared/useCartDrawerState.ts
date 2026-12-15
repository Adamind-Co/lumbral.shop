"use client";

import { useState } from "react";
import type React from "react";
import { toast } from "sonner";
import type { StorefrontCartItem } from "@/lib/storefront/core/types";
import {
  buildWhatsAppOrderUrl,
  normalizeWhatsAppPhone,
} from "@/lib/storefront/core/whatsapp-message";

export interface UseCartDrawerStateArgs {
  cart: StorefrontCartItem[];
  setCart: React.Dispatch<React.SetStateAction<StorefrontCartItem[]>>;
  onClose: () => void;
  allowDelivery?: boolean;
  allowWhatsAppOrdering?: boolean;
  whatsappNumber?: string | null;
}

/**
 * Estado y lógica compartida de checkout por WhatsApp para el CartDrawer por defecto
 * y cualquier CartDrawer personalizado por plantilla.
 */
export function useCartDrawerState({
  cart,
  setCart,
  onClose,
  allowDelivery = true,
  allowWhatsAppOrdering = true,
  whatsappNumber = null,
}: UseCartDrawerStateArgs) {
  const initialType: "TAKEOUT" | "DELIVERY" = allowDelivery ? "DELIVERY" : "TAKEOUT";
  const [orderType, setOrderType] = useState<"TAKEOUT" | "DELIVERY">(initialType);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [deliverySchedule, setDeliverySchedule] = useState("");
  const [orderNotes, setOrderNotes] = useState("");
  const [awaitingWhatsAppConfirm, setAwaitingWhatsAppConfirm] = useState(false);

  const totalAmount = cart.reduce((acc, item) => acc + item.subtotal, 0);
  const hasValidWhatsApp = Boolean(normalizeWhatsAppPhone(whatsappNumber));

  const updateQuantity = (id: string, delta: number) => {
    setCart((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          const newQty = Math.max(1, item.quantity + delta);
          return {
            ...item,
            quantity: newQty,
            subtotal: (item.subtotal / item.quantity) * newQty,
          };
        }
        return item;
      })
    );
  };

  const removeItem = (id: string) => {
    setCart((prev) => prev.filter((item) => item.id !== id));
  };

  const validateCheckoutData = (): boolean => {
    if (!hasValidWhatsApp) {
      toast.error("Esta tienda aún no tiene configurado un número de WhatsApp para recibir pedidos.");
      return false;
    }

    if (!customerName.trim()) {
      toast.error(
        orderType === "DELIVERY"
          ? "Ingresa tu nombre completo para la entrega"
          : "Ingresa tu nombre para identificar tu pedido al recoger"
      );
      return false;
    }

    if (orderType === "DELIVERY" && !deliveryAddress.trim()) {
      toast.error("Ingresa la dirección exacta de entrega a domicilio");
      return false;
    }

    return true;
  };

  const handleCheckout = () => {
    if (cart.length === 0 || !allowWhatsAppOrdering) return;
    if (!validateCheckoutData()) return;

    const waUrl = buildWhatsAppOrderUrl(whatsappNumber, {
      orderType,
      customerName,
      customerPhone,
      deliveryAddress,
      deliverySchedule,
      orderNotes,
      items: cart,
    });

    if (!waUrl) {
      toast.error("No se pudo generar el enlace de WhatsApp.");
      return;
    }

    const popup = window.open(waUrl, "_blank", "noopener,noreferrer");
    if (!popup) {
      window.location.assign(waUrl);
    }
    setAwaitingWhatsAppConfirm(true);
    toast.success("Abrimos WhatsApp con tu pedido. Confirma aquí cuando lo hayas enviado.");
  };

  const handleConfirmSent = () => {
    setCart([]);
    setAwaitingWhatsAppConfirm(false);
    onClose();
  };

  return {
    orderType,
    setOrderType,
    customerName,
    setCustomerName,
    customerPhone,
    setCustomerPhone,
    deliveryAddress,
    setDeliveryAddress,
    deliverySchedule,
    setDeliverySchedule,
    orderNotes,
    setOrderNotes,
    awaitingWhatsAppConfirm,
    setAwaitingWhatsAppConfirm,
    totalAmount,
    hasValidWhatsApp,
    updateQuantity,
    removeItem,
    handleCheckout,
    handleConfirmSent,
  };
}
