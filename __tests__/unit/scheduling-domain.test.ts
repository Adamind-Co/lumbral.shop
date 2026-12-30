import { describe, it, expect } from "vitest";
import {
  bookingDuration,
  computeAvailableSlots,
  effectiveWindows,
  isResourceFree,
  isWithinWindows,
  normalizeWindows,
} from "@/lib/modules/scheduling/domain/slots";
import { renderAppointmentMessage } from "@/lib/modules/scheduling/domain/message-templates";
import { canCloseOn, canTransition, isOverlapError, isPastDay, needsClosing } from "@/lib/modules/scheduling/domain/appointment.rules";
import {
  buildBusinessDigestMessage,
  isCustomerReminderDue,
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
  const settings = { timeZone: TZ, reminderHour: 8, businessDigest: "NEXT_DAY" as const };

  it("does nothing outside the configured local hour", () => {
    const plan = planReminders({ ...settings, now: at("2026-12-21", "07:59") });
    expect(plan.digestWindow).toBeNull();
  });

  it("targets tomorrow at the local reminder hour", () => {
    const plan = planReminders({ ...settings, now: at("2026-12-21", "08:20") });
    expect(plan.digestWindow?.from).toBe("2026-12-22");
    expect(plan.digestWindow?.start.toISOString()).toBe("2026-12-22T05:00:00.000Z");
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
    const msg = renderAppointmentMessage("REMINDER", {}, {
      ...appointment,
      storeName: "Puerto Peludos",
      storeAddress: null,
      timeZone: TZ,
      isPending: false,
      manageUrl: null,
    });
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

describe("customer reminder timing", () => {
  type When = [day: string, time: string];
  /** First hourly run (minute 5) that would send the reminder, "MM-DD HH:mm" local; null = never */
  const firstRun = (booked: When, start: When, mode: "DAY_BEFORE" | "SAME_DAY" | "NONE" = "DAY_BEFORE") => {
    const createdAt = at(...booked);
    const startsAt = at(...start);
    let run = at(booked[0], `${booked[1].slice(0, 2)}:05`).getTime();
    for (; run < startsAt.getTime(); run += 3_600_000) {
      const now = new Date(run);
      if (now > createdAt && isCustomerReminderDue({ startsAt, createdAt, now, timeZone: TZ, mode })) {
        return new Date(run - 5 * 3_600_000).toISOString().slice(5, 16).replace("T", " ");
      }
    }
    return null;
  };

  it.each<[string, When, When, string | null]>([
    ["booked days ahead: 24 h before", ["2026-12-20", "10:00"], ["2026-12-29", "12:30"], "12-28 12:05"],
    ["booked today for today: 2 h before", ["2026-12-28", "10:00"], ["2026-12-28", "20:00"], "12-28 18:05"],
    ["booked tonight for tomorrow: 2 h before", ["2026-12-28", "20:08"], ["2026-12-29", "12:30"], "12-29 10:05"],
    ["2 h before is at night: 7:00", ["2026-12-28", "15:00"], ["2026-12-29", "08:30"], "12-29 07:05"],
    ["7:00 is too late: the evening before", ["2026-12-28", "15:00"], ["2026-12-29", "07:30"], "12-28 20:05"],
    ["24 h before is late at night: 20:00", ["2026-12-20", "10:00"], ["2026-12-29", "22:00"], "12-28 20:05"],
    ["booked less than 2 h ahead: none", ["2026-12-28", "10:30"], ["2026-12-28", "12:00"], null],
  ])("%s", (_name, booked, start, expected) => {
    expect(firstRun(booked, start)).toBe(expected);
  });

  it("follows the store's choice", () => {
    expect(firstRun(["2026-12-20", "10:00"], ["2026-12-29", "12:30"], "SAME_DAY")).toBe("12-29 10:05");
    expect(firstRun(["2026-12-20", "10:00"], ["2026-12-29", "12:30"], "NONE")).toBeNull();
  });

  it("stays due after a missed run, but not at night nor right before the appointment", () => {
    const base = { startsAt: at("2026-12-29", "12:30"), createdAt: at("2026-12-20", "10:00"), timeZone: TZ, mode: "DAY_BEFORE" as const };
    expect(isCustomerReminderDue({ ...base, now: at("2026-12-28", "17:05") })).toBe(true);
    expect(isCustomerReminderDue({ ...base, now: at("2026-12-29", "01:05") })).toBe(false);
    expect(isCustomerReminderDue({ ...base, now: at("2026-12-29", "09:05") })).toBe(true);
    expect(isCustomerReminderDue({ ...base, now: at("2026-12-29", "12:05") })).toBe(false);
  });
});

describe("past appointments", () => {
  it("changes day at local midnight, not at UTC midnight", () => {
    // 23:30 in Bogotá is already the next day in UTC
    const lateNight = at("2026-12-21", "23:30");
    expect(isPastDay(at("2026-12-21", "08:00"), lateNight, TZ)).toBe(false);
    expect(isPastDay(at("2026-12-21", "08:00"), at("2026-12-22", "00:00"), TZ)).toBe(true);
  });
  it("lets the team close an appointment from its own day on", () => {
    expect(canCloseOn("COMPLETED", at("2026-12-21", "10:00"), NOW, TZ)).toBe(true);
    expect(canCloseOn("NO_SHOW", at("2026-12-22", "10:00"), NOW, TZ)).toBe(false);
    expect(canCloseOn("CONFIRMED", at("2026-12-22", "10:00"), NOW, TZ)).toBe(true);
  });
  it("flags confirmed appointments whose time is over", () => {
    const endsAt = at("2026-12-21", "06:00").toISOString();
    expect(needsClosing({ status: "CONFIRMED", endsAt }, NOW)).toBe(true);
    expect(needsClosing({ status: "COMPLETED", endsAt }, NOW)).toBe(false);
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
