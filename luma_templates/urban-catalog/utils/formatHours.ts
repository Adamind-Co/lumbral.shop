import type { LumaBusinessHour } from "../../contracts";

const DAY_NAMES_SHORT = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const DAY_NAMES_FULL = [
  "domingo",
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
];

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

function parseTimeToMinutes(timeStr: string): number | null {
  const parts = timeStr.trim().split(":");
  if (parts.length < 2) return null;
  const h = Number.parseInt(parts[0], 10);
  const m = Number.parseInt(parts[1], 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

function formatDisplayTime(timeStr: string): string {
  const mins = parseTimeToMinutes(timeStr);
  if (mins === null) return timeStr;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}:${m.toString().padStart(2, "0")}`;
}

function getZonedDayAndMinutes(
  now: Date,
  timezone: string
): { dayOfWeek: number; currentMinutes: number } {
  try {
    const formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    const parts = formatter.formatToParts(now);
    const weekdayStr = parts.find((p) => p.type === "weekday")?.value ?? "Sun";
    const hourStr = parts.find((p) => p.type === "hour")?.value ?? "0";
    const minuteStr = parts.find((p) => p.type === "minute")?.value ?? "0";

    const dayMap: Record<string, number> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    };
    const dayOfWeek = dayMap[weekdayStr] ?? now.getDay();
    const hour = Number.parseInt(hourStr, 10) % 24;
    const minute = Number.parseInt(minuteStr, 10);
    return { dayOfWeek, currentMinutes: hour * 60 + minute };
  } catch {
    return {
      dayOfWeek: now.getDay(),
      currentMinutes: now.getHours() * 60 + now.getMinutes(),
    };
  }
}

export interface StoreStatusSummary {
  isOpen: boolean;
  label: string;
}

/**
 * Calcula estado actual y próxima apertura/cierre en la zona horaria del comercio
 * (por defecto `America/Bogota`), ej.: "Cerrado · Abre mañana a las 9:00".
 */
export function getStoreStatusSummary(
  hours: LumaBusinessHour[],
  fallbackIsOpen: boolean,
  timezone = "America/Bogota",
  now: Date = new Date()
): StoreStatusSummary {
  if (!Array.isArray(hours) || hours.length === 0) {
    return {
      isOpen: fallbackIsOpen,
      label: fallbackIsOpen ? "Abierto ahora" : "Cerrado",
    };
  }

  const { dayOfWeek, currentMinutes } = getZonedDayAndMinutes(now, timezone);
  const todayEntry = hours.find((h) => h.dayOfWeek === dayOfWeek);

  if (todayEntry && !todayEntry.isClosed) {
    const openMins = parseTimeToMinutes(todayEntry.openTime);
    const closeMins = parseTimeToMinutes(todayEntry.closeTime);
    if (openMins !== null && closeMins !== null) {
      if (currentMinutes >= openMins && currentMinutes < closeMins) {
        return {
          isOpen: true,
          label: `Abierto · Cierra a las ${formatDisplayTime(todayEntry.closeTime)}`,
        };
      }
      if (currentMinutes < openMins) {
        return {
          isOpen: false,
          label: `Cerrado · Abre hoy a las ${formatDisplayTime(todayEntry.openTime)}`,
        };
      }
    }
  }

  for (let offset = 1; offset <= 7; offset += 1) {
    const nextDay = (dayOfWeek + offset) % 7;
    const entry = hours.find((h) => h.dayOfWeek === nextDay && !h.isClosed);
    if (entry && parseTimeToMinutes(entry.openTime) !== null) {
      const dayText =
        offset === 1 ? "mañana" : `el ${DAY_NAMES_FULL[nextDay]}`;
      return {
        isOpen: false,
        label: `Cerrado · Abre ${dayText} a las ${formatDisplayTime(entry.openTime)}`,
      };
    }
  }

  return { isOpen: false, label: "Cerrado" };
}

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
