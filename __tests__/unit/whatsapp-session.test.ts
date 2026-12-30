import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ admin: true, set: vi.fn(async () => [] as string[]) }));
vi.mock("@/lib/session", () => ({ getSession: vi.fn(async () => ({ userId: "u" })) }));
vi.mock("@/lib/admin-auth", () => ({ isSuperAdmin: () => h.admin }));
vi.mock("@/lib/repositories/access.repository", () => ({
  accessRepository: { getWhatsAppSession: vi.fn(async () => null), setWhatsAppSession: h.set },
}));

import { getTenantWhatsAppSessionAction, setTenantWhatsAppSessionAction } from "@/app/actions/whatsapp-session";
import { LoggingGateway } from "@/lib/modules/whatsapp/gateway";
import { WahaGateway } from "@/lib/modules/whatsapp/waha.gateway";
import { runRemindersJob } from "@/workers/reminders/reminders.job";
import type { RemindersStore } from "@/workers/reminders/reminders.store";

beforeEach(() => {
  h.admin = true;
  h.set.mockClear();
});
afterEach(() => vi.unstubAllGlobals());

describe("superadmin session actions", () => {
  it("rejects anyone who is not superadmin", async () => {
    h.admin = false;
    expect((await getTenantWhatsAppSessionAction("t1")).success).toBe(false);
    expect((await setTenantWhatsAppSessionAction("t1", "otra_tienda")).success).toBe(false);
    expect(h.set).not.toHaveBeenCalled();
  });
  it("saves a valid name and clears it when empty", async () => {
    await setTenantWhatsAppSessionAction("t1", " puerto_peludos ");
    expect(h.set).toHaveBeenLastCalledWith("t1", "puerto_peludos");
    await setTenantWhatsAppSessionAction("t1", "  ");
    expect(h.set).toHaveBeenLastCalledWith("t1", null);
  });
  it.each(["..", "a/b", "a b", "x?all=true"])("rejects %s, which could alter the WAHA URL", async (name) => {
    expect((await setTenantWhatsAppSessionAction("t1", name)).success).toBe(false);
    expect(h.set).not.toHaveBeenCalled();
  });
});

it("lists WAHA sessions with their linked number", async () => {
  const body = [
    { name: "a", status: "WORKING", me: { id: "573001234567@c.us" } },
    { name: "b", status: "STOPPED", me: null },
  ];
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body))));
  const gw = new WahaGateway({ baseUrl: "http://w", session: "a" });
  expect(await gw.listSessions()).toEqual([
    { name: "a", status: "WORKING", phone: "573001234567" },
    { name: "b", status: "STOPPED", phone: null },
  ]);
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")));
  expect(await gw.listSessions()).toBeNull();
});

it("sends each store's reminders from its session, even if another one is down", async () => {
  const store = (id: string, whatsappSession: string | null) => ({
    tenantId: id,
    bookingMode: "INTERNAL",
    customerReminder: "NONE",
    businessDigest: "TODAY",
    reminderHour: 8,
    digestPhone: "3001234567",
    messageTemplates: {},
    name: id,
    slug: id,
    timezone: "America/Bogota",
    whatsappNumber: null,
    phone: null,
    address: null,
    city: null,
    whatsappSession,
    modules: ["scheduling", "customers", "whatsapp"].map((moduleKey) => ({ moduleKey, enabled: true })),
  });
  const db: RemindersStore = {
    loadStores: async () => [store("t1", "uno"), store("t2", "caida"), store("t3", null)],
    loadAppointments: async () => [],
    claim: async (_message, shouldSend) => shouldSend(null),
    markResult: async () => {},
  };
  const gateways = new Map<string | null, LoggingGateway>();
  const summary = await runRemindersJob({
    store: db,
    now: new Date("2026-12-22T13:05:00Z"),
    delayMs: () => 0,
    log: () => {},
    gatewayFor: (session) => {
      const gw = new LoggingGateway();
      if (session === "caida") gw.isReady = async () => false;
      gateways.set(session, gw);
      return gw;
    },
  });
  expect(summary).toMatchObject({ sent: 2, failed: 1 });
  expect(gateways.get("uno")!.sent[0].text).toContain("t1");
  expect(gateways.get("caida")!.sent).toHaveLength(0);
  expect(gateways.get(null)!.sent[0].text).toContain("t3");
});
