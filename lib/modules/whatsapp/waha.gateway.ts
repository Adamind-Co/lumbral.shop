import { WhatsAppSendError, type WhatsAppGateway } from "./gateway";

export interface WahaConfig {
  /** Private URL, e.g. http://waha.railway.internal:3000. Never expose WAHA publicly. */
  baseUrl: string;
  apiKey?: string;
  session: string;
  timeoutMs?: number;
}

/**
 * WAHA (WhatsApp HTTP API) adapter. WAHA Core runs one session ("default") per
 * container, linked to one phone as a WhatsApp Web device.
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

  async sendText(phone: string, text: string): Promise<{ id: string | null }> {
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 8) throw new WhatsAppSendError("Número inválido", false);
    let res: Response;
    try {
      res = await this.request("/api/sendText", {
        method: "POST",
        body: JSON.stringify({ session: this.config.session, chatId: `${digits}@c.us`, text }),
      });
    } catch (error) {
      throw new WhatsAppSendError(`WAHA no responde: ${(error as Error).message}`, true);
    }
    if (!res.ok) {
      const detail = (await res.text().catch(() => "")).slice(0, 300);
      // 4xx (bad number, unauthorized) will not fix itself on retry; 5xx might
      throw new WhatsAppSendError(`WAHA ${res.status}: ${detail}`, res.status >= 500 || res.status === 429);
    }
    const body = (await res.json().catch(() => ({}))) as { id?: string | { _serialized?: string } };
    const id = typeof body.id === "string" ? body.id : body.id?._serialized ?? null;
    return { id };
  }
}
