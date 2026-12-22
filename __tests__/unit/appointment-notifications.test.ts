import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const state = vi.hoisted(() => ({
  modules: [{ moduleKey: "scheduling", enabled: true }, { moduleKey: "customers", enabled: true }, { moduleKey: "whatsapp", enabled: true }],
  settings: { notifyOnRequest: true, notifyOnConfirm: true, notifyOnCancel: false, bookingMode: "PUBLIC" } as Record<string, unknown>,
  appointment: null as Record<string, unknown> | null,
  logs: new Map<string, Record<string, unknown>>(),
}));

vi.mock("@/lib/repositories/access.repository", () => ({
  accessRepository: { findAccessRows: vi.fn(async () => ({ overrides: state.modules, role: null })) },
}));
vi.mock("@/lib/modules/scheduling/scheduling.repository", () => ({
  schedulingRepository: { getSettings: vi.fn(async () => state.settings) },
}));
vi.mock("@/lib/db/rls", () => ({
  withTenant: vi.fn(async (_tenantId: string, fn: (tx: unknown) => unknown) =>
    fn({
      appointment: { findFirst: async () => state.appointment },
      notificationLog: {
        findUnique: async ({ where }: { where: { dedupeKey: string } }) => state.logs.get(where.dedupeKey) ?? null,
        create: async ({ data }: { data: Record<string, unknown> }) => state.logs.set(data.dedupeKey as string, data),
        update: async ({ where, data }: { where: { dedupeKey: string }; data: Record<string, unknown> }) =>
          state.logs.set(where.dedupeKey, { ...state.logs.get(where.dedupeKey), ...data }),
      },
    })
  ),
}));

import { notifyAppointmentEvent } from "@/lib/modules/scheduling/notifications";
import { buildAppointmentEventMessage } from "@/lib/modules/scheduling/domain/messages";
import { LoggingGateway } from "@/lib/modules/whatsapp/gateway";
import { whatsappGatewayFromEnv } from "@/lib/modules/whatsapp/factory";

const future = new Date(Date.now() + 3 * 86400_000);

function appointment(status: string, optIn = true) {
  return {
    status,
    startsAt: future,
    endsAt: new Date(future.getTime() + 3600_000),
    updatedAt: new Date("2026-12-22T10:00:00Z"),
    publicToken: "tok_abcdefghijklmnop",
    customer: { name: "Laura Gómez", phone: "3001234567", whatsappOptIn: optIn, deletedAt: null },
    subject: { name: "Toby" },
    items: [{ name: "Baño" }],
    tenant: { name: "Puerto Peludos", slug: "puerto-peludos", timezone: "America/Bogota", address: "Calle 10 # 5-20", city: "Cartagena" },
  };
}

beforeEach(() => {
  state.logs.clear();
  state.settings = { notifyOnRequest: true, notifyOnConfirm: true, notifyOnCancel: false, bookingMode: "PUBLIC" };
  state.modules = [{ moduleKey: "scheduling", enabled: true }, { moduleKey: "customers", enabled: true }, { moduleKey: "whatsapp", enabled: true }];
});

describe("notifyAppointmentEvent", () => {
  it("tells the customer their request is under review", async () => {
    state.appointment = appointment("PENDING");
    const gw = new LoggingGateway();
    await expect(notifyAppointmentEvent("t1", "a1", "REQUESTED", gw)).resolves.toBe("sent");
    expect(gw.sent[0].phone).toBe("573001234567");
    expect(gw.sent[0].text).toContain("recibimos tu solicitud");
    expect(gw.sent[0].text).toContain("Toby");
  });

  it("sends the confirmation as a calendar event with the cancel link", async () => {
    state.appointment = appointment("CONFIRMED");
    const gw = new LoggingGateway();
    await expect(notifyAppointmentEvent("t1", "a1", "CONFIRMED", gw)).resolves.toBe("sent");
    expect(gw.sent).toHaveLength(0);
    const { event } = gw.events[0];
    expect(event.name).toBe("Baño de Toby · Puerto Peludos");
    expect(event.startsAt).toEqual(future);
    expect(event.locationName).toContain("Calle 10");
    expect(event.description).toContain("está confirmada");
    expect(event.description).toContain("/cita/tok_abcdefghijklmnop");
  });

  it("falls back to text when the provider rejects the event", async () => {
    state.appointment = appointment("CONFIRMED");
    const gw = new LoggingGateway();
    gw.sendEvent = async () => {
      throw new Error("WAHA 422: not supported");
    };
    await expect(notifyAppointmentEvent("t1", "a1", "CONFIRMED", gw)).resolves.toBe("sent");
    expect(gw.sent[0].text).toContain("está confirmada");
  });

  it("never sends the same event twice", async () => {
    state.appointment = appointment("CONFIRMED");
    const gw = new LoggingGateway();
    await notifyAppointmentEvent("t1", "a1", "CONFIRMED", gw);
    await expect(notifyAppointmentEvent("t1", "a1", "CONFIRMED", gw)).resolves.toBe("skipped");
    expect(gw.events).toHaveLength(1);
  });

  it("respects the module, the store setting, opt-in and the current status", async () => {
    const gw = new LoggingGateway();
    state.appointment = appointment("CANCELLED");
    await expect(notifyAppointmentEvent("t1", "a1", "CANCELLED", gw)).resolves.toBe("skipped"); // notifyOnCancel off

    state.appointment = appointment("CONFIRMED", false);
    await expect(notifyAppointmentEvent("t1", "a1", "CONFIRMED", gw)).resolves.toBe("skipped"); // no opt-in

    state.appointment = appointment("CANCELLED");
    await expect(notifyAppointmentEvent("t1", "a1", "CONFIRMED", gw)).resolves.toBe("skipped"); // status moved on

    state.modules = state.modules.filter((m) => m.moduleKey !== "whatsapp");
    state.appointment = appointment("PENDING");
    await expect(notifyAppointmentEvent("t1", "a1", "REQUESTED", gw)).resolves.toBe("skipped"); // module blocked
    expect(gw.sent).toHaveLength(0);
    expect(gw.events).toHaveLength(0);
  });

  it("skips quietly when WhatsApp is not configured", async () => {
    state.appointment = appointment("PENDING");
    await expect(notifyAppointmentEvent("t1", "a1", "REQUESTED", null)).resolves.toBe("skipped");
  });
});

describe("messages and gateway config", () => {
  it("builds a short cancellation message", () => {
    const text = buildAppointmentEventMessage({
      event: "CANCELLED",
      storeName: "Puerto Peludos",
      timeZone: "America/Bogota",
      customerName: "Laura Gómez",
      subjectName: null,
      services: [],
      startsAt: new Date("2026-12-23T14:00:00Z"),
      manageUrl: null,
    });
    expect(text).toContain("Hola Laura");
    expect(text).toContain("fue cancelada");
    expect(text).toContain("9:00");
  });

  it("builds the WAHA gateway only when WAHA_URL is set", () => {
    expect(whatsappGatewayFromEnv({} as NodeJS.ProcessEnv)).toBeNull();
    expect(whatsappGatewayFromEnv({ WAHA_URL: "http://waha:3000", WAHA_SESSION: "adamind_test" } as unknown as NodeJS.ProcessEnv)?.name).toBe("waha");
  });
});
