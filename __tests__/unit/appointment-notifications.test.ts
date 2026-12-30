import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const state = vi.hoisted(() => ({
  modules: [{ moduleKey: "scheduling", enabled: true }, { moduleKey: "customers", enabled: true }, { moduleKey: "whatsapp", enabled: true }],
  settings: { notifyOnRequest: true, notifyOnConfirm: true, notifyOnCancel: false, bookingMode: "PUBLIC", messageTemplates: {} } as Record<string, unknown>,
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
import { renderAppointmentMessage } from "@/lib/modules/scheduling/domain/message-templates";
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
  state.settings = { notifyOnRequest: true, notifyOnConfirm: true, notifyOnCancel: false, bookingMode: "PUBLIC", messageTemplates: {} };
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

  it("sends the confirmation message first and then the calendar event", async () => {
    state.appointment = appointment("CONFIRMED");
    const gw = new LoggingGateway();
    const text = vi.spyOn(gw, "sendText");
    const calendar = vi.spyOn(gw, "sendEvent");
    await expect(notifyAppointmentEvent("t1", "a1", "CONFIRMED", gw)).resolves.toBe("sent");
    expect(text.mock.invocationCallOrder[0]).toBeLessThan(calendar.mock.invocationCallOrder[0]);
    expect(gw.sent).toHaveLength(1);
    expect(gw.sent[0].text).toContain("está confirmada");
    expect(gw.sent[0].text).toContain("/cita/tok_abcdefghijklmnop");
    const { event } = gw.events[0];
    expect(event.name).toBe("Baño de Toby · Puerto Peludos");
    expect(event.startsAt).toEqual(future);
    expect(event.locationName).toContain("Calle 10");
    expect(event.description).toContain("calendario");
  });

  it("still counts as sent when the provider rejects the event", async () => {
    state.appointment = appointment("CONFIRMED");
    const gw = new LoggingGateway();
    gw.sendEvent = async () => {
      throw new Error("WAHA 422: not supported");
    };
    await expect(notifyAppointmentEvent("t1", "a1", "CONFIRMED", gw)).resolves.toBe("sent");
    expect(gw.sent).toHaveLength(1);
    expect([...state.logs.values()][0].status).toBe("SENT");
  });

  it("does not send the event when the confirmation message fails", async () => {
    state.appointment = appointment("CONFIRMED");
    const gw = new LoggingGateway();
    gw.sendText = async () => {
      throw new Error("WAHA 503");
    };
    await expect(notifyAppointmentEvent("t1", "a1", "CONFIRMED", gw)).resolves.toBe("failed");
    expect(gw.events).toHaveLength(0);
  });

  it("uses the store's own text in the confirmation", async () => {
    state.appointment = appointment("CONFIRMED");
    state.settings.messageTemplates = { CONFIRMED: "¡{{mascota.nombre}} ya tiene cita en {{tienda.nombre}}!" };
    const gw = new LoggingGateway();
    await notifyAppointmentEvent("t1", "a1", "CONFIRMED", gw);
    expect(gw.sent[0].text).toBe("¡Toby ya tiene cita en Puerto Peludos!");
  });

  it("stays silent when an appointment that already happened is cancelled", async () => {
    state.settings.notifyOnCancel = true;
    state.appointment = { ...appointment("CANCELLED"), startsAt: new Date(Date.now() - 86400_000) };
    const gw = new LoggingGateway();
    await expect(notifyAppointmentEvent("t1", "a1", "CANCELLED", gw)).resolves.toBe("skipped");
    expect(gw.sent).toHaveLength(0);
  });

  it("never sends the same event twice", async () => {
    state.appointment = appointment("CONFIRMED");
    const gw = new LoggingGateway();
    await notifyAppointmentEvent("t1", "a1", "CONFIRMED", gw);
    await expect(notifyAppointmentEvent("t1", "a1", "CONFIRMED", gw)).resolves.toBe("skipped");
    expect(gw.sent).toHaveLength(1);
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

describe("store session", () => {
  const sessionsUsed = async (whatsappSession: string | null) => {
    vi.stubEnv("WAHA_URL", "http://waha:3000");
    vi.stubEnv("WAHA_SESSION", "general");
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response("{}", { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    const appt = appointment("CONFIRMED");
    state.appointment = { ...appt, tenant: { ...appt.tenant, whatsappSession } };
    await expect(notifyAppointmentEvent("t1", "a1", "CONFIRMED")).resolves.toBe("sent");
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    const [text, event] = fetchMock.mock.calls;
    return [JSON.parse(String(text[1].body)).session, event[0]];
  };

  it("sends both messages from the store's own session", async () => {
    expect(await sessionsUsed("puerto_peludos")).toEqual(["puerto_peludos", "http://waha:3000/api/puerto_peludos/events"]);
  });
  it("uses the platform session when the store has none", async () => {
    expect(await sessionsUsed(null)).toEqual(["general", "http://waha:3000/api/general/events"]);
  });
});

describe("messages and gateway config", () => {
  it("builds a short cancellation message", () => {
    const text = renderAppointmentMessage("CANCELLED", {}, {
      storeName: "Puerto Peludos",
      storeAddress: null,
      isPending: false,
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
    expect(whatsappGatewayFromEnv(null, {} as NodeJS.ProcessEnv)).toBeNull();
    expect(whatsappGatewayFromEnv(null, { WAHA_URL: "http://waha:3000", WAHA_SESSION: "adamind_test" } as unknown as NodeJS.ProcessEnv)?.name).toBe("waha");
  });
});
