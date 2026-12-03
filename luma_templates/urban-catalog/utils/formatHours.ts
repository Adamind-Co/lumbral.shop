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
