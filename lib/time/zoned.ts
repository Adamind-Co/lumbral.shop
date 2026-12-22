/**
 * Wall-clock helpers bound to an IANA timezone (default: America/Bogota).
 *
 * Rules for calendar code:
 * - Instants (appointment start/end) are stored as UTC `Date`s.
 * - Recurring availability and business hours are stored as local wall-clock
 *   strings ("09:30") plus a local weekday or a local date key ("2026-12-24").
 * - Every conversion between the two goes through this file. Never use the
 *   server's or browser's local time (`getHours()`, `new Date(y, m, d)`) for
 *   calendar logic, and never hardcode the -05:00 offset.
 */

export const DEFAULT_TIMEZONE = "America/Bogota";
export const DEFAULT_LOCALE = "es-CO";

/** Local calendar date, "YYYY-MM-DD" */
export type DateKey = string;

export interface ZonedParts {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number; // 0-23
  minute: number;
  second: number;
  weekday: number; // 0 = Sunday .. 6 = Saturday
}

const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatterCache.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      weekday: "short",
    });
    formatterCache.set(timeZone, formatter);
  }
  return formatter;
}

const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

/** Returns a valid IANA timezone, falling back to Bogotá for empty or unknown values. */
export function resolveTimeZone(timeZone?: string | null): string {
  const candidate = timeZone?.trim();
  if (!candidate) return DEFAULT_TIMEZONE;
  try {
    partsFormatter(candidate);
    return candidate;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

/** Wall-clock parts of an instant as seen in `timeZone`. */
export function getZonedParts(instant: Date, timeZone: string = DEFAULT_TIMEZONE): ZonedParts {
  const parts = partsFormatter(timeZone).formatToParts(instant);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    hour: Number(get("hour")),
    minute: Number(get("minute")),
    second: Number(get("second")),
    weekday: WEEKDAY_INDEX[get("weekday")] ?? 0,
  };
}

/** Offset of `timeZone` from UTC at `instant`, in minutes (Bogotá = -300). */
export function getTimeZoneOffsetMinutes(instant: Date, timeZone: string = DEFAULT_TIMEZONE): number {
  const p = getZonedParts(instant, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const truncated = Math.floor(instant.getTime() / 1000) * 1000;
  return Math.round((asUtc - truncated) / 60000);
}

export function isDateKey(value: unknown): value is DateKey {
  if (typeof value !== "string") return false;
  const match = DATE_KEY_RE.exec(value);
  if (!match) return false;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const probe = new Date(Date.UTC(y, m - 1, d));
  return probe.getUTCFullYear() === y && probe.getUTCMonth() === m - 1 && probe.getUTCDate() === d;
}

function parseDateKey(key: DateKey): { year: number; month: number; day: number } {
  if (!isDateKey(key)) throw new RangeError(`Invalid date key: ${key}`);
  const match = DATE_KEY_RE.exec(key)!;
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

function pad(value: number, size = 2): string {
  return String(value).padStart(size, "0");
}

export function isTimeOfDay(value: unknown): value is string {
  return typeof value === "string" && TIME_RE.test(value);
}

/** "09:30" -> 570. Accepts "24:00" as end-of-day (1440). */
export function timeToMinutes(value: string): number {
  if (value === "24:00") return 1440;
  const match = TIME_RE.exec(value);
  if (!match) throw new RangeError(`Invalid time of day: ${value}`);
  return Number(match[1]) * 60 + Number(match[2]);
}

/** 570 -> "09:30". 1440 -> "24:00". */
export function minutesToTime(totalMinutes: number): string {
  if (!Number.isInteger(totalMinutes) || totalMinutes < 0 || totalMinutes > 1440) {
    throw new RangeError(`Minutes out of range: ${totalMinutes}`);
  }
  return `${pad(Math.floor(totalMinutes / 60))}:${pad(totalMinutes % 60)}`;
}

/** Local calendar date of an instant, e.g. "2026-12-21". */
export function toDateKey(instant: Date, timeZone: string = DEFAULT_TIMEZONE): DateKey {
  const p = getZonedParts(instant, timeZone);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** Calendar arithmetic on date keys (timezone independent). */
export function addDays(key: DateKey, days: number): DateKey {
  const { year, month, day } = parseDateKey(key);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/** Weekday of a local date, 0 = Sunday .. 6 = Saturday. */
export function weekdayOf(key: DateKey): number {
  const { year, month, day } = parseDateKey(key);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function diffDays(from: DateKey, to: DateKey): number {
  const a = parseDateKey(from);
  const b = parseDateKey(to);
  return Math.round((Date.UTC(b.year, b.month - 1, b.day) - Date.UTC(a.year, a.month - 1, a.day)) / 86400000);
}

/** Monday-based start of the week that contains `key`. */
export function startOfWeek(key: DateKey, weekStartsOn: 0 | 1 = 1): DateKey {
  const offset = (weekdayOf(key) - weekStartsOn + 7) % 7;
  return addDays(key, -offset);
}

/**
 * The UTC instant at which the wall clock in `timeZone` shows `key` + `time`.
 * Wall times skipped by a DST jump resolve forward; Colombia has no DST.
 */
export function zonedTimeToUtc(key: DateKey, time: string, timeZone: string = DEFAULT_TIMEZONE): Date {
  const { year, month, day } = parseDateKey(key);
  const minutes = timeToMinutes(time);
  const wallAsUtc = Date.UTC(year, month - 1, day, 0, minutes);
  // Two passes converge for every real-world zone, including around DST transitions.
  let guess = wallAsUtc - getTimeZoneOffsetMinutes(new Date(wallAsUtc), timeZone) * 60000;
  guess = wallAsUtc - getTimeZoneOffsetMinutes(new Date(guess), timeZone) * 60000;
  return new Date(guess);
}

/** UTC instant of local midnight for `key`. */
export function startOfLocalDay(key: DateKey, timeZone: string = DEFAULT_TIMEZONE): Date {
  return zonedTimeToUtc(key, "00:00", timeZone);
}

/** Half-open UTC range [start, end) covering local days `from`..`to` inclusive. */
export function localDaysRange(
  from: DateKey,
  to: DateKey,
  timeZone: string = DEFAULT_TIMEZONE
): { start: Date; end: Date } {
  return { start: startOfLocalDay(from, timeZone), end: startOfLocalDay(addDays(to, 1), timeZone) };
}

/** Minutes since local midnight for an instant (0..1439). */
export function minutesOfDay(instant: Date, timeZone: string = DEFAULT_TIMEZONE): number {
  const p = getZonedParts(instant, timeZone);
  return p.hour * 60 + p.minute;
}

/** Locale formatting in the business timezone. */
export function formatInZone(
  instant: Date,
  options: Intl.DateTimeFormatOptions,
  timeZone: string = DEFAULT_TIMEZONE,
  locale: string = DEFAULT_LOCALE
): string {
  return new Intl.DateTimeFormat(locale, { ...options, timeZone }).format(instant);
}

/** "9:30 a. m." style time label in the business timezone. */
export function formatTimeLabel(instant: Date, timeZone: string = DEFAULT_TIMEZONE): string {
  return formatInZone(instant, { hour: "numeric", minute: "2-digit", hour12: true }, timeZone);
}

/** "lunes 22 de diciembre" for a local date key (rendered at noon to stay on the same day). */
export function formatDateKeyLong(key: DateKey, locale: string = DEFAULT_LOCALE): string {
  const { year, month, day } = parseDateKey(key);
  return new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day, 12)));
}
