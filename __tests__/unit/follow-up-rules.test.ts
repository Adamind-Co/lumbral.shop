import { describe, expect, it } from "vitest";
import {
  buildFollowUps,
  followUpMessage,
  type FollowUpActionRow,
  type FollowUpAppointment,
  type FollowUpCustomer,
  type FollowUpInput,
} from "@/lib/modules/followup/domain/follow-up.rules";

const NOW = new Date("2026-12-29T15:00:00Z");
const day = (n: number) => new Date(NOW.getTime() + n * 86_400_000);
let seq = 0;

function appt(daysFromNow: number, over: Partial<FollowUpAppointment> = {}): FollowUpAppointment {
  const startsAt = day(daysFromNow);
  return {
    id: `a${(seq += 1)}`,
    createdAt: day(daysFromNow - 2),
    startsAt,
    endsAt: new Date(startsAt.getTime() + 3_600_000),
    status: "COMPLETED",
    subjectId: "luna",
    totalPrice: 50_000,
    services: [{ productId: "bath", name: "Baño" }],
    ...over,
  };
}

function customer(appointments: FollowUpAppointment[], over: Partial<FollowUpCustomer> = {}): FollowUpCustomer {
  return {
    id: "ana",
    name: "Ana Ruiz",
    phone: "573001234567",
    hasDataConsent: true,
    hasFollowUpConsent: true,
    whatsappOptIn: true,
    subjects: [{ id: "luna", name: "Luna", care: [] }],
    appointments,
    ...over,
  };
}

const run = (customers: FollowUpCustomer[], over: Partial<FollowUpInput> = {}) =>
  buildFollowUps({
    now: NOW,
    today: "2026-12-29",
    customers,
    actions: [],
    waitlist: [],
    config: { defaultDays: 30, inactiveAfterDays: 90, serviceDays: new Map() },
    ...over,
  });
const kinds = (r: ReturnType<typeof run>) => r.items.map((i) => i.kind);
const action = (over: Partial<FollowUpActionRow>): FollowUpActionRow => ({
  key: "x",
  customerId: "ana",
  kind: "DUE",
  status: "CONTACTED",
  snoozeUntil: null,
  createdAt: day(-5),
  ...over,
});

describe("follow-up suggestions", () => {
  it("suggests a visit when the default or service interval has passed", () => {
    expect(kinds(run([customer([appt(-29)])]))).toEqual([]);
    expect(kinds(run([customer([appt(-31)])]))).toEqual(["DUE"]);
    const config = { defaultDays: 30, inactiveAfterDays: 90, serviceDays: new Map([["bath", 45]]) };
    expect(kinds(run([customer([appt(-31)])], { config }))).toEqual([]);
  });

  it("prefers the customer's own rhythm after three visits", () => {
    const item = run([customer([appt(-60), appt(-40), appt(-20)])]).items[0];
    expect(item).toMatchObject({ kind: "DUE", intervalDays: 20, isOwnRhythm: true, subjectName: "Luna" });
  });

  it("stays quiet when the pet already has an appointment, but not for the other pet", () => {
    const two = { subjects: [{ id: "luna", name: "Luna", care: [] }, { id: "max", name: "Max", care: [] }] };
    const list = [appt(-35), appt(-35, { subjectId: "max" }), appt(3, { status: "CONFIRMED" })];
    expect(run([customer(list, two)]).items.map((i) => i.subjectName)).toEqual(["Max"]);
  });

  it("counts a confirmed appointment that ended as a visit, never a cancelled one", () => {
    expect(kinds(run([customer([appt(-31, { status: "CONFIRMED" })])]))).toEqual(["DUE"]);
    expect(kinds(run([customer([appt(-31, { status: "CANCELLED" })])]))).toEqual([]);
  });

  it("marks inactive customers once and does not hurry the ones with a long rhythm", () => {
    expect(kinds(run([customer([appt(-120)])]))).toEqual(["INACTIVE"]);
    const slow = customer([appt(-460), appt(-280), appt(-100)]);
    expect(run([slow]).metrics.inactiveCustomers).toBe(0);
  });

  it("flags missed appointments and thanks recent visits", () => {
    expect(kinds(run([customer([appt(-35), appt(-2, { status: "NO_SHOW" })])]))).toEqual(["NO_SHOW"]);
    expect(kinds(run([customer([appt(-1)])]))).toEqual(["THANKS"]);
  });

  it("warns about care dates near or past due", () => {
    const care = (date: string) => customer([], { subjects: [{ id: "luna", name: "Luna", care: [{ label: "Próxima vacuna", date }] }] });
    expect(run([care("2027-01-05")]).items[0]).toMatchObject({ kind: "CARE", urgent: false });
    expect(run([care("2026-12-20")]).items[0]).toMatchObject({ kind: "CARE", urgent: true });
    expect(run([care("2027-03-01")]).items).toEqual([]);
  });

  it("shows waitlist requests until the day passes or they book", () => {
    const waitlist = [{ id: "w1", customerId: "ana", subjectName: "Luna", serviceName: "Baño", date: "2026-12-30", slotFreed: true }];
    expect(run([customer([])], { waitlist }).items[0]).toMatchObject({ kind: "WAITLIST", urgent: true });
    expect(run([customer([appt(2, { status: "CONFIRMED" })])], { waitlist }).items).toEqual([]);
    expect(run([customer([])], { waitlist: [{ ...waitlist[0], date: "2026-12-28" }] }).items).toEqual([]);
  });
});

describe("authorizations", () => {
  it("blocks invitations without the optional authorization, not service messages", () => {
    expect(run([customer([appt(-31)], { hasFollowUpConsent: false })]).items[0].blocked).toBe("NO_FOLLOW_UP_CONSENT");
    expect(run([customer([appt(-1)], { hasFollowUpConsent: false })]).items[0].blocked).toBeNull();
    expect(run([customer([appt(-1)], { hasDataConsent: false })]).items[0].blocked).toBe("NO_DATA_CONSENT");
    expect(run([customer([appt(-1)], { whatsappOptIn: false })]).items[0].blocked).toBe("WHATSAPP_OFF");
    const waitlist = [{ id: "w1", customerId: "ana", subjectName: null, serviceName: "Baño", date: "2026-12-30", slotFreed: true }];
    expect(run([customer([], { whatsappOptIn: false })], { waitlist }).items[0].blocked).toBeNull();
  });

  it("offers a way out in every invitation", () => {
    const ctx = { storeName: "Puerto Peludos", bookingUrl: "https://x.co/p/agendar", reviewUrl: null, dateLabel: null };
    const base = { customerName: "Ana Ruiz", subjectName: "Luna", serviceName: "Baño", careLabel: "Próxima vacuna" };
    for (const kind of ["DUE", "CARE", "INACTIVE"] as const) {
      expect(followUpMessage({ ...base, kind }, ctx)).toContain("no recibir estos avisos");
    }
    expect(followUpMessage({ ...base, kind: "DUE" }, ctx)).toContain("próxima cita de Luna (Baño)");
  });
});

describe("trace and metrics", () => {
  it("hides handled suggestions and brings snoozed ones back", () => {
    const c = customer([appt(-31)]);
    const key = run([c]).items[0].key;
    expect(run([c], { actions: [action({ key, status: "DISMISSED" })] }).items).toEqual([]);
    expect(run([c], { actions: [action({ key, status: "SNOOZED", snoozeUntil: day(2) })] }).items).toEqual([]);
    expect(run([c], { actions: [action({ key, status: "SNOOZED", snoozeUntil: day(-1) })] }).items).toHaveLength(1);
  });

  it("waits 14 days between invitations to the same person", () => {
    const c = customer([appt(-31)]);
    expect(run([c], { actions: [action({ createdAt: day(-10) })] }).items).toEqual([]);
    expect(run([c], { actions: [action({ createdAt: day(-15) })] }).items).toHaveLength(1);
  });

  it("counts a booking made after the contact once", () => {
    const c = customer([appt(-40), appt(2, { status: "CONFIRMED", createdAt: day(-4) })]);
    const actions = [action({ createdAt: day(-6) }), action({ createdAt: day(-5), kind: "NO_SHOW" })];
    expect(run([c], { actions }).metrics).toMatchObject({ contacted: 1, recovered: 1, recoveredValue: 50_000 });
  });

  it("does not claim bookings made before the contact, cancelled, or after a thank-you", () => {
    const before = customer([appt(2, { status: "CONFIRMED", createdAt: day(-8) })]);
    expect(run([before], { actions: [action({})] }).metrics.recovered).toBe(0);
    const cancelled = customer([appt(2, { status: "CANCELLED", createdAt: day(-3) })]);
    expect(run([cancelled], { actions: [action({})] }).metrics.recovered).toBe(0);
    const thanked = customer([appt(2, { status: "CONFIRMED", createdAt: day(-3) })]);
    expect(run([thanked], { actions: [action({ kind: "THANKS" })] }).metrics).toMatchObject({ contacted: 0, recovered: 0 });
  });
});
