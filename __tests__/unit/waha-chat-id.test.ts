import { afterEach, describe, expect, it, vi } from "vitest";
import { WahaGateway } from "@/lib/modules/whatsapp/waha.gateway";

const gateway = new WahaGateway({ baseUrl: "http://waha", session: "s" });
const sentTo = (mock: ReturnType<typeof vi.fn>) => JSON.parse(mock.mock.calls.at(-1)![1].body).chatId;

describe("WAHA chat id", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("uses the id WhatsApp reports for Mexico and Brazil", async () => {
    const mock = vi.fn(async (url: string) =>
      Response.json(url.includes("check-exists") ? { numberExists: true, chatId: "5215512345678@c.us" } : { id: "1" })
    );
    vi.stubGlobal("fetch", mock);
    await gateway.sendText("525512345678", "hola");
    expect(sentTo(mock)).toBe("5215512345678@c.us");
  });

  it("falls back to the typed number and skips the lookup elsewhere", async () => {
    const failing = vi.fn(async (url: string) => (url.includes("check-exists") ? new Response("", { status: 500 }) : Response.json({ id: "1" })));
    vi.stubGlobal("fetch", failing);
    await gateway.sendText("5511912345678", "hola");
    expect(sentTo(failing)).toBe("5511912345678@c.us");
    failing.mockClear();
    await gateway.sendText("573001234567", "hola");
    expect(failing).toHaveBeenCalledTimes(1);
  });
});
