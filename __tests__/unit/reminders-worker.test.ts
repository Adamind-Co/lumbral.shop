import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db/rls", () => ({ withPlatformAdmin: vi.fn() }));

import { claimDecision, MAX_ATTEMPTS } from "@/workers/reminders/reminders.job";
import { maskPhone } from "@/lib/modules/whatsapp/gateway";
import { WahaGateway } from "@/lib/modules/whatsapp/waha.gateway";

const now = new Date("2026-12-22T13:05:00Z");

describe("claimDecision", () => {
  it("sends new messages", () => {
    expect(claimDecision(null, now)).toBe("send");
  });
  it("never resends sent or skipped messages", () => {
    expect(claimDecision({ status: "SENT", attempts: 1, updatedAt: now }, now)).toBe("skip");
    expect(claimDecision({ status: "SKIPPED", attempts: 1, updatedAt: now }, now)).toBe("skip");
  });
  it("retries failures up to the limit", () => {
    expect(claimDecision({ status: "FAILED", attempts: 1, updatedAt: now }, now)).toBe("send");
    expect(claimDecision({ status: "FAILED", attempts: MAX_ATTEMPTS, updatedAt: now }, now)).toBe("skip");
  });
  it("leaves recent in-flight messages alone but recovers abandoned ones", () => {
    expect(claimDecision({ status: "PENDING", attempts: 1, updatedAt: new Date(now.getTime() - 60_000) }, now)).toBe("skip");
    expect(claimDecision({ status: "PENDING", attempts: 1, updatedAt: new Date(now.getTime() - 20 * 60_000) }, now)).toBe("send");
  });
});

describe("WahaGateway", () => {
  it("posts to sendText with the session, chat id and api key", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "abc" }), { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    const gw = new WahaGateway({ baseUrl: "http://waha.internal:3000/", apiKey: "k", session: "default" });
    await expect(gw.sendText("573001234567", "hola")).resolves.toEqual({ id: "abc" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://waha.internal:3000/api/sendText");
    expect(JSON.parse(init.body)).toEqual({ session: "default", chatId: "573001234567@c.us", text: "hola" });
    expect(init.headers["X-Api-Key"]).toBe("k");
    vi.unstubAllGlobals();
  });

  it("posts calendar events to /api/{session}/events in unix seconds", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "evt" }), { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    const gw = new WahaGateway({ baseUrl: "http://waha:3000", session: "adamind_test" });
    await gw.sendEvent("573001234567", {
      name: "Baño de Toby",
      description: "Hola",
      startsAt: new Date("2026-12-23T14:00:00Z"),
      endsAt: new Date("2026-12-23T15:00:00Z"),
      locationName: "Puerto Peludos",
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://waha:3000/api/adamind_test/events");
    expect(JSON.parse(init.body)).toEqual({
      chatId: "573001234567@c.us",
      reply_to: null,
      event: {
        name: "Baño de Toby",
        description: "Hola",
        startTime: 1798034400,
        endTime: 1798038000,
        location: { name: "Puerto Peludos" },
        extraGuestsAllowed: false,
      },
    });
    vi.unstubAllGlobals();
  });

  it("marks 4xx as not retryable and 5xx as retryable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("bad", { status: 422 })));
    const gw = new WahaGateway({ baseUrl: "http://w", session: "default" });
    await expect(gw.sendText("573001234567", "x")).rejects.toMatchObject({ retryable: false });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("down", { status: 503 })));
    await expect(gw.sendText("573001234567", "x")).rejects.toMatchObject({ retryable: true });
    vi.unstubAllGlobals();
  });
});

it("masks phones in logs", () => {
  expect(maskPhone("573001234567")).toBe("57300***4567");
});
