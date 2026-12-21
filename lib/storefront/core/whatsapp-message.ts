import type { StorefrontCartItem, StorefrontOrderType } from "./types";

export function formatCOP(amount: number): string {
  const rounded = Math.round(Number.isFinite(amount) ? amount : 0);
  return `$ ${rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
}

/**
 * Normalizes a WhatsApp phone number to digits-only international format (CO default for 10-digit mobile 3xx).
 * Returns null if no valid phone number is configured.
 */
export function normalizeWhatsAppPhone(rawPhone: string | null | undefined): string | null {
  if (!rawPhone) return null;
  let clean = rawPhone.replace(/\D/g, "");
  if (clean.length < 7) return null;
  if (clean.length === 10 && clean.startsWith("3")) {
    clean = `57${clean}`;
  }
  return clean;
}

export function getCartItemModifiersText(item: StorefrontCartItem): string {
  const parts: string[] = [];
  if (item.menuItem.modifierGroups) {
    for (const group of item.menuItem.modifierGroups) {
      const selected = item.selections[group.id] || [];
      if (selected.length > 0) {
        const optNames = selected
          .map((optId) => group.options.find((o) => o.id === optId)?.name)
          .filter(Boolean);
        if (optNames.length > 0) {
          parts.push(`${group.name}: ${optNames.join(", ")}`);
        }
      }
    }
  }
  return parts.join(" | ");
}

export interface WhatsAppOrderPayload {
  orderType: StorefrontOrderType;
  customerName: string;
  customerPhone?: string;
  deliveryAddress?: string;
  deliverySchedule?: string;
  orderNotes?: string;
  items: StorefrontCartItem[];
}

/**
 * Pure builder for the formatted WhatsApp order message.
 */
export function buildWhatsAppOrderMessage(payload: WhatsAppOrderPayload): string {
  const typeLabel = payload.orderType === "DELIVERY" ? "DOMICILIO" : "PARA RECOGER";
  const totalAmount = payload.items.reduce((acc, item) => acc + item.subtotal, 0);

  let text = `🛒 *NUEVO PEDIDO (${typeLabel})*\n`;
  if (payload.customerName.trim()) {
    text += `👤 Nombre: ${payload.customerName.trim()}\n`;
  }
  if (payload.orderType === "DELIVERY" && payload.deliveryAddress?.trim()) {
    text += `🏠 Dirección: ${payload.deliveryAddress.trim()}\n`;
  }
  if (payload.deliverySchedule?.trim()) {
    text += `📅 Entrega programada: ${payload.deliverySchedule.trim()}\n`;
  }
  if (payload.customerPhone?.trim()) {
    text += `📞 Teléfono: ${payload.customerPhone.trim()}\n`;
  }
  if (payload.orderNotes?.trim()) {
    text += `📝 Nota: ${payload.orderNotes.trim()}\n`;
  }

  text += `\n*PRODUCTOS:*\n`;
  for (const item of payload.items) {
    text += `• ${item.quantity}x ${item.menuItem.name} — ${formatCOP(item.subtotal)}\n`;
    const mods = getCartItemModifiersText(item);
    if (mods) {
      text += `   _${mods}_\n`;
    }
    if (item.suggestedSlot) {
      text += `   📅 Horario sugerido: ${item.suggestedSlot} _(por confirmar según disponibilidad)_\n`;
    }
  }

  text += `\n💰 *TOTAL: ${formatCOP(totalAmount)}*`;
  return text;
}

/**
 * Builds the `https://api.whatsapp.com/send` URL, or null if the store has no valid WhatsApp phone.
 */
export function buildWhatsAppOrderUrl(
  rawPhone: string | null | undefined,
  payload: WhatsAppOrderPayload
): string | null {
  const cleanPhone = normalizeWhatsAppPhone(rawPhone);
  if (!cleanPhone || payload.items.length === 0) return null;
  const message = buildWhatsAppOrderMessage(payload);
  return `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodeURIComponent(message)}`;
}
