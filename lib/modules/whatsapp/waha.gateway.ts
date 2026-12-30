import type { WhatsAppSession } from "./session";
import { WhatsAppSendError, type WhatsAppCalendarEvent, type WhatsAppGateway } from "./gateway";

export interface WahaConfig {
  /** Private URL, e.g. http://waha.railway.internal:3000. Never expose WAHA publicly. */
  baseUrl: string;
  apiKey?: string;
  session: string;
  timeoutMs?: number;
}

/**
 * WAHA (WhatsApp HTTP API) adapter. Each session is one phone linked as a
 * WhatsApp Web device; `config.session` decides which number sends.
 * Docs: POST /api/sendText { session, chatId, text }; GET /api/sessions/{session}.
 */
export class WahaGateway implements WhatsAppGateway {
  readonly name = "waha";
  private readonly baseUrl: string;

  constructor(private readonly config: WahaConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, "");
  }

  private async request(path: string, init: RequestInit = {}): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs ?? 15_000);
    try {
      return await fetch(`${this.baseUrl}${path}`, {
        ...init,
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          ...(this.config.apiKey ? { "X-Api-Key": this.config.apiKey } : {}),
          ...init.headers,
        },
      });
    } finally {
      clearTimeout(timer);
    }
  }

  async isReady(): Promise<boolean> {
    try {
      const res = await this.request(`/api/sessions/${encodeURIComponent(this.config.session)}`);
      if (!res.ok) return false;
      const body = (await res.json()) as { status?: string };
      return body.status === "WORKING";
    } catch {
      return false;
    }
  }

  /** Every session in WAHA, stopped ones included; null when it cannot be reached. */
  async listSessions(): Promise<WhatsAppSession[] | null> {
    try {
      const res = await this.request("/api/sessions?all=true");
      if (!res.ok) return null;
      const body = (await res.json()) as { name: string; status: string; me?: { id?: string } | null }[];
      return body.map((s) => ({ name: s.name, status: s.status, phone: s.me?.id?.match(/^\d+/)?.[0] ?? null }));
    } catch {
      return null;
    }
  }

  async sendText(phone: string, text: string): Promise<{ id: string | null }> {
    return this.post("/api/sendText", phone, (chatId) => ({ session: this.config.session, chatId, text }));
  }

  /** POST /api/{session}/events — WhatsApp event message; times in unix seconds. */
  async sendEvent(phone: string, event: WhatsAppCalendarEvent): Promise<{ id: string | null }> {
    return this.post(`/api/${encodeURIComponent(this.config.session)}/events`, phone, (chatId) => ({
      chatId,
      reply_to: null,
      event: {
        name: event.name,
        description: event.description,
        startTime: Math.floor(event.startsAt.getTime() / 1000),
        endTime: event.endsAt ? Math.floor(event.endsAt.getTime() / 1000) : null,
        location: event.locationName ? { name: event.locationName } : null,
        extraGuestsAllowed: false,
      },
    }));
  }

  /**
   * Some Mexican and Brazilian accounts are registered under an older format of the
   * number (extra or missing digit), so ask WhatsApp for the real chat id.
   */
  private async chatIdFor(digits: string): Promise<string> {
    const fallback = `${digits}@c.us`;
    if (!/^5[25]/.test(digits)) return fallback;
    try {
      const query = new URLSearchParams({ phone: digits, session: this.config.session });
      const res = await this.request(`/api/contacts/check-exists?${query}`);
      if (!res.ok) return fallback;
      const body = (await res.json()) as { numberExists?: boolean; chatId?: string };
      return body.numberExists && body.chatId ? body.chatId : fallback;
    } catch {
      return fallback;
    }
  }

  private async post(path: string, phone: string, body: (chatId: string) => unknown): Promise<{ id: string | null }> {
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 8) throw new WhatsAppSendError("Número inválido", false);
    const chatId = await this.chatIdFor(digits);
    let res: Response;
    try {
      res = await this.request(path, { method: "POST", body: JSON.stringify(body(chatId)) });
    } catch (error) {
      throw new WhatsAppSendError(`WAHA no responde: ${(error as Error).message}`, true);
    }
    if (!res.ok) {
      const detail = (await res.text().catch(() => "")).slice(0, 300);
      // 4xx (bad number, unauthorized, unsupported) will not fix itself on retry; 5xx might
      throw new WhatsAppSendError(`WAHA ${res.status}: ${detail}`, res.status >= 500 || res.status === 429);
    }
    const data = (await res.json().catch(() => ({}))) as { id?: string | { _serialized?: string } };
    const id = typeof data.id === "string" ? data.id : data.id?._serialized ?? null;
    return { id };
  }
}
