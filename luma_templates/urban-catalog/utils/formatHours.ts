import type { LumaBusinessHour } from "../../contracts";

const DAY_NAMES_SHORT = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

export interface FormattedHourRow {
  dayLabel: string;
  hoursLabel: string;
  isClosed: boolean;
}

export function formatBusinessHoursList(hours: LumaBusinessHour[]): FormattedHourRow[] {
  if (!Array.isArray(hours) || hours.length === 0) return [];
  return [...hours]
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek)
    .map((h) => ({
      dayLabel: DAY_NAMES_SHORT[h.dayOfWeek] ?? `Día ${h.dayOfWeek}`,
      hoursLabel: h.isClosed ? "Cerrado" : `${h.openTime} – ${h.closeTime}`,
      isClosed: Boolean(h.isClosed),
    }));
}

export { getStoreStatusSummary, type StoreStatusSummary } from "../../shared/storeStatus";

/**
 * Formatea un teléfono colombiano (ej. 573193035676 o 3193035676) a "+57 319 303 5676"
 * y devuelve el href `tel:` limpio.
 */
export function formatPhoneForDisplay(rawPhone: string): {
  display: string;
  telHref: string;
} {
  const digits = rawPhone.replace(/\D/g, "");
  if (!digits) {
    return { display: rawPhone.trim(), telHref: `tel:${rawPhone.trim()}` };
  }

  let local10 = digits;
  if (digits.startsWith("57") && digits.length === 12) {
    local10 = digits.slice(2);
  }

  if (local10.length === 10) {
    const display = `+57 ${local10.slice(0, 3)} ${local10.slice(3, 6)} ${local10.slice(6)}`;
    return { display, telHref: `tel:+57${local10}` };
  }

  const prefixed = digits.startsWith("57") ? `+${digits}` : `+${digits}`;
  return { display: prefixed, telHref: `tel:${prefixed}` };
}

export function buildGoogleMapsUrl(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}
