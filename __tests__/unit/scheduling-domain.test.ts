import { describe, it, expect } from "vitest";
import {
  bookingDuration,
  computeAvailableSlots,
  effectiveWindows,
  isResourceFree,
  isWithinWindows,
  normalizeWindows,
} from "@/lib/modules/scheduling/domain/slots";
import { canTransition, isOverlapError } from "@/lib/modules/scheduling/domain/appointment.rules";
import {
  buildBusinessDigestMessage,
  buildCustomerReminderMessage,
  planReminders,
} from "@/lib/modules/scheduling/domain/reminders";
import {
  describeSubject,
  PET_PROFILE,
  sanitizeSubjectAttributes,
  subjectProfileFor,
} from "@/lib/modules/customers/domain/subject-profiles";
import { zonedTimeToUtc } from "@/lib/time/zoned";

const TZ = "America/Bogota";
const at = (day: string, time: string) => zonedTimeToUtc(day, time, TZ);
// Monday 2026-12-21, 07:00 Bogotá
const NOW = at("2026-12-21", "07:00");
const weekdays = [1, 2, 3, 4, 5].map((d) => ({ dayOfWeek: d, startTime: "09:00", endTime: "12:00" }));

const base = {
  timeZone: TZ,
  now: NOW,
  durationMin: 60,
  stepMin: 30,
  minNoticeMinutes: 0,
  maxAdvanceDays: 30,
  busy: [],
  blocks: [],
};

describe("computeAvailableSlots", () => {
  it("offers step-aligned slots that fit in the working window", () => {
    const [day] = computeAvailableSlots({
      ...base,
      from: "2026-12-22",
      to: "2026-12-22",
      resources: [{ id: "r1", windows: weekdays }],
    });
    expect(day.slots.map((s) => s.startsAt.toISOString())).toEqual([
      at("2026-12-22", "09:00").toISOString(),
      at("2026-12-22", "09:30").toISOString(),
      at("2026-12-22", "10:00").toISOString(),
      at("2026-12-22", "10:30").toISOString(),
      at("2026-12-22", "11:00").toISOString(),
    ]);
  });

  it("removes slots overlapping appointments and blocks, per resource", () => {
    const [day] = computeAvailableSlots({
      ...base,
      from: "2026-12-22",
      to: "2026-12-22",
      resources: [
        { id: "r1", windows: weekdays },
        { id: "r2", windows: weekdays },
      ],
      busy: [{ resourceId: "r1", startsAt: at("2026-12-22", "09:00"), endsAt: at("2026-12-22", "10:00") }],
      blocks: [{ resourceId: null, startsAt: at("2026-12-22", "11:00"), endsAt: at("2026-12-22", "12:00") }],
    });
    const nine = day.slots.find((s) => s.startsAt.getTime() === at("2026-12-22", "09:00").getTime());
    expect(nine?.resourceIds).toEqual(["r2"]);
    // 10:30 would end 11:30 -> blocked for both; 11:00 blocked
    expect(day.slots.some((s) => s.startsAt.getTime() === at("2026-12-22", "10:30").getTime())).toBe(false);
    expect(day.slots.some((s) => s.startsAt.getTime() === at("2026-12-22", "11:00").getTime())).toBe(false);
  });

  it("respects minimum notice, advance limit and closed days", () => {
    const days = computeAvailableSlots({
      ...base,
      now: at("2026-12-22", "09:10"),
      minNoticeMinutes: 60,
      maxAdvanceDays: 5,
      from: "2026-12-20",
      to: "2027-01-31",
      resources: [{ id: "r1", windows: weekdays }],
    });
    expect(days[0].date).toBe("2026-12-22");
    expect(days.at(-1)?.date).toBe("2026-12-27");
    expect(days[0].slots[0].startsAt.toISOString()).toBe(at("2026-12-22", "10:30").toISOString());
    const sunday = days.find((d) => d.date === "2026-12-27");
    expect(sunday?.slots).toEqual([]);
  });
});

describe("availability helpers", () => {
  it("falls back from resource rules to store rules to business hours", () => {
    const store = [{ dayOfWeek: 1, startTime: "08:00", endTime: "17:00" }];
    const hours = [{ dayOfWeek: 2, startTime: "10:00", endTime: "14:00" }];
    expect(effectiveWindows([], store, hours)).toBe(store);
    expect(effectiveWindows([], [], hours)).toBe(hours);
  });

  it("rejects overlapping or inverted windows", () => {
    expect(() => normalizeWindows([{ dayOfWeek: 1, startTime: "10:00", endTime: "09:00" }])).toThrow();
    expect(() =>
      normalizeWindows([
        { dayOfWeek: 1, startTime: "09:00", endTime: "12:00" },
        { dayOfWeek: 1, startTime: "11:00", endTime: "13:00" },
      ])
    ).toThrow();
    expect(normalizeWindows([
      { dayOfWeek: 1, startTime: "14:00", endTime: "18:00" },
      { dayOfWeek: 1, startTime: "08:00", endTime: "12:00" },
    ])[0].startTime).toBe("08:00");
  });

  it("checks a range against windows and busy time", () => {
    const range = { startsAt: at("2026-12-22", "11:00"), endsAt: at("2026-12-22", "12:00") };
    expect(isWithinWindows(range, weekdays, TZ)).toBe(true);
    expect(isWithinWindows({ ...range, endsAt: at("2026-12-22", "12:30") }, weekdays, TZ)).toBe(false);
    expect(
      isResourceFree({
        resourceId: "r1",
        range,
        busy: [{ resourceId: "r1", startsAt: at("2026-12-22", "12:00"), endsAt: at("2026-12-22", "13:00") }],
        blocks: [],
      })
    ).toBe(true);
  });

  it("sums service durations with the largest buffer", () => {
    expect(bookingDuration([{ durationMin: 60, bufferAfterMin: 10 }, { durationMin: 30, bufferAfterMin: 15 }])).toBe(105);
    expect(bookingDuration([])).toBe(0);
  });
});

describe("appointment rules", () => {
  it("allows only sensible status transitions", () => {
    expect(canTransition("PENDING", "CONFIRMED")).toBe(true);
    expect(canTransition("PENDING", "COMPLETED")).toBe(false);
    expect(canTransition("CANCELLED", "CONFIRMED")).toBe(true);
  });

  it("detects the exclusion-constraint error", () => {
    expect(isOverlapError({ code: "23P01" })).toBe(true);
    expect(isOverlapError({ message: 'conflicting key value violates exclusion constraint "Appointment_no_overlap"' })).toBe(true);
    expect(isOverlapError(new Error("other"))).toBe(false);
  });
});

describe("reminder planning", () => {
  const settings = { timeZone: TZ, reminderHour: 8, customerReminder: "DAY_BEFORE" as const, businessDigest: "NEXT_DAY" as const };

  it("does nothing outside the configured local hour", () => {
    const plan = planReminders({ ...settings, now: at("2026-12-21", "07:59") });
    expect(plan.isReminderHour).toBe(false);
    expect(plan.customerWindow).toBeNull();
    expect(plan.digestWindow).toBeNull();
  });

  it("targets tomorrow at the local reminder hour", () => {
    const plan = planReminders({ ...settings, now: at("2026-12-21", "08:20") });
    expect(plan.customerWindow?.from).toBe("2026-12-22");
    expect(plan.customerWindow?.start.toISOString()).toBe("2026-12-22T05:00:00.000Z");
    expect(plan.digestWindow?.from).toBe("2026-12-22");
  });

  it("sends the weekly digest only on Mondays", () => {
    const monday = planReminders({ ...settings, businessDigest: "WEEK", now: at("2026-12-21", "08:05") });
    expect(monday.digestWindow).toMatchObject({ from: "2026-12-21", to: "2026-12-27" });
    const tuesday = planReminders({ ...settings, businessDigest: "WEEK", now: at("2026-12-22", "08:05") });
    expect(tuesday.digestWindow).toBeNull();
  });

  it("builds readable messages in Spanish", () => {
    const appointment = {
      startsAt: at("2026-12-22", "09:30"),
      customerName: "Laura Gómez",
      subjectName: "Toby",
      services: ["Baño", "Corte de uñas"],
      status: "CONFIRMED",
    };
    const msg = buildCustomerReminderMessage({ storeName: "Puerto Peludos", timeZone: TZ, appointment });
    expect(msg).toContain("Hola Laura");
    expect(msg).toContain("Toby");
    expect(msg).toContain("martes, 22 de diciembre");
    const digest = buildBusinessDigestMessage({
      storeName: "Puerto Peludos",
      timeZone: TZ,
      window: { from: "2026-12-22", to: "2026-12-22" },
      appointments: [appointment],
    });
    expect(digest).toContain("1 cita(s)");
    expect(digest).toContain("Toby (Laura Gómez)");
  });
});

describe("pet subject profile", () => {
  it("resolves pet stores and sanitizes attributes", () => {
    expect(subjectProfileFor("PET_SHOP")?.kind).toBe("PET");
    expect(subjectProfileFor("GENERAL")).toBeNull();
    const attrs = sanitizeSubjectAttributes(PET_PROFILE, {
      species: "DOG",
      breed: "  Schnauzer ",
      size: "HUGE",
      weightKg: "8.456",
      hacker: "<script>",
    });
    expect(attrs).toEqual({ species: "DOG", breed: "Schnauzer", weightKg: 8.46 });
    expect(describeSubject(PET_PROFILE, attrs)).toBe("Perro · Schnauzer");
  });
});
