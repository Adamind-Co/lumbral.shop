import type { LumaBusinessHour } from "../contracts";

export interface StoreStatusSummary {
  isOpen: boolean;
  /** "Abierto · Cierra a las 19:00", "Cerrado · Abre mañana a las 9:00" */
  label: string;
  /** null when closed or when the store has no hours configured */
  minutesToClose: number | null;
}

const DAY_NAMES = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const WEEKDAY_INDEX: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
const DAY_MIN = 24 * 60;

function parseMinutes(value: string): number | null {
  const [h, m] = value.trim().split(":").map((part) => Number.parseInt(part, 10));
  return Number.isNaN(h) || m === undefined || Number.isNaN(m) ? null : h * 60 + m;
}

function formatClock(minutes: number): string {
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

function zonedClock(now: Date, timezone: string): { day: number; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return { day: WEEKDAY_INDEX[get("weekday")] ?? 0, minutes: Number(get("hour")) * 60 + Number(get("minute")) };
}

/**
 * Open/closed state and next change in the store's timezone. Supports several
 * blocks per day (closed at lunch) and blocks that end after midnight.
 */
export function getStoreStatusSummary(
  hours: LumaBusinessHour[],
  fallbackIsOpen: boolean,
  timezone = "America/Bogota",
  now: Date = new Date()
): StoreStatusSummary {
  if (!Array.isArray(hours) || hours.length === 0) {
    return { isOpen: fallbackIsOpen, label: fallbackIsOpen ? "Abierto ahora" : "Cerrado", minutesToClose: null };
  }

  const { day, minutes } = zonedClock(now, timezone);
  const blocksOf = (dayOfWeek: number) =>
    hours
      .filter((h) => h.dayOfWeek === dayOfWeek && !h.isClosed)
      .map((h) => ({ open: parseMinutes(h.openTime), close: parseMinutes(h.closeTime) }))
      .filter((b): b is { open: number; close: number } => b.open !== null && b.close !== null)
      .sort((a, b) => a.open - b.open);

  const today = blocksOf(day);
  const active = [
    ...today.map((b) => ({ ...b, end: b.close < b.open ? b.close + DAY_MIN : b.close })),
    // Yesterday's block may still be running after midnight
    ...blocksOf((day + 6) % 7)
      .filter((b) => b.close < b.open)
      .map((b) => ({ open: b.open - DAY_MIN, close: b.close, end: b.close })),
  ].find((b) => minutes >= b.open && minutes < b.end);
  if (active) {
    return {
      isOpen: true,
      label: `Abierto · Cierra a las ${formatClock(active.close)}`,
      minutesToClose: active.end - minutes,
    };
  }

  const closed = (label: string): StoreStatusSummary => ({ isOpen: false, label, minutesToClose: null });
  const later = today.find((b) => b.open > minutes);
  if (later) return closed(`Cerrado · Abre hoy a las ${formatClock(later.open)}`);
  for (let offset = 1; offset <= 7; offset += 1) {
    const nextDay = (day + offset) % 7;
    const first = blocksOf(nextDay)[0];
    if (first) {
      return closed(`Cerrado · Abre ${offset === 1 ? "mañana" : `el ${DAY_NAMES[nextDay]}`} a las ${formatClock(first.open)}`);
    }
  }
  return closed("Cerrado");
}
