import { describe, it, expect } from "vitest";
import {
  addDays,
  diffDays,
  formatDateKeyLong,
  getTimeZoneOffsetMinutes,
  isDateKey,
  localDaysRange,
  minutesOfDay,
  minutesToTime,
  resolveTimeZone,
  startOfLocalDay,
  startOfWeek,
  timeToMinutes,
  toDateKey,
  weekdayOf,
  zonedTimeToUtc,
} from "@/lib/time/zoned";

describe("zoned time helpers (America/Bogota)", () => {
  it("uses a fixed -05:00 offset for Bogotá", () => {
    expect(getTimeZoneOffsetMinutes(new Date("2026-06-15T12:00:00Z"))).toBe(-300);
    expect(getTimeZoneOffsetMinutes(new Date("2026-12-15T12:00:00Z"))).toBe(-300);
  });

  it("converts local wall time to UTC", () => {
    expect(zonedTimeToUtc("2026-12-22", "09:30").toISOString()).toBe("2026-12-22T14:30:00.000Z");
    expect(zonedTimeToUtc("2026-12-22", "21:00").toISOString()).toBe("2026-12-23T02:00:00.000Z");
  });

  it("reads the local date of a late-evening instant as the same local day", () => {
    // 23:30 in Bogotá is already the next day in UTC
    const instant = new Date("2026-12-23T04:30:00Z");
    expect(toDateKey(instant)).toBe("2026-12-22");
    expect(minutesOfDay(instant)).toBe(23 * 60 + 30);
  });

  it("builds half-open ranges of local days", () => {
    const { start, end } = localDaysRange("2026-12-21", "2026-12-27");
    expect(start.toISOString()).toBe("2026-12-21T05:00:00.000Z");
    expect(end.toISOString()).toBe("2026-12-28T05:00:00.000Z");
    expect(startOfLocalDay("2026-12-31").toISOString()).toBe("2026-12-31T05:00:00.000Z");
  });

  it("does date-key arithmetic across month and year boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
    expect(diffDays("2026-12-21", "2027-01-04")).toBe(14);
    expect(weekdayOf("2026-12-21")).toBe(1); // Monday
    expect(startOfWeek("2026-12-27")).toBe("2026-12-21");
    expect(startOfWeek("2026-12-27", 0)).toBe("2026-12-27");
  });

  it("validates date keys and times", () => {
    expect(isDateKey("2026-02-29")).toBe(false);
    expect(isDateKey("2028-02-29")).toBe(true);
    expect(isDateKey("2026-1-01")).toBe(false);
    expect(timeToMinutes("09:30")).toBe(570);
    expect(timeToMinutes("24:00")).toBe(1440);
    expect(minutesToTime(570)).toBe("09:30");
    expect(() => timeToMinutes("25:00")).toThrow();
  });

  it("handles other zones with DST without hardcoded offsets", () => {
    // New York in summer is UTC-4
    expect(zonedTimeToUtc("2026-07-01", "09:00", "America/New_York").toISOString()).toBe(
      "2026-07-01T13:00:00.000Z"
    );
  });

  it("falls back to Bogotá for unknown zones", () => {
    expect(resolveTimeZone("Not/AZone")).toBe("America/Bogota");
    expect(resolveTimeZone(null)).toBe("America/Bogota");
    expect(resolveTimeZone("America/Lima")).toBe("America/Lima");
  });

  it("formats a local date in Spanish", () => {
    expect(formatDateKeyLong("2026-12-22")).toBe("martes, 22 de diciembre");
  });
});
