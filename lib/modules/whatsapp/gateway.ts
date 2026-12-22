/**
 * Port for sending WhatsApp messages. The app and the workers depend on this
 * interface only, so the provider (WAHA today; Evolution API or a per-store
 * linked device later) can change without touching the reminder logic.
 *
 * No Meta Cloud API on purpose: stores keep their regular WhatsApp app and chat history.
 */
export interface WhatsAppGateway {
  readonly name: string;
  /** Resolves when the provider is connected and able to send. */
  isReady(): Promise<boolean>;
  /** `phone` must be digits with country code (e.g. 573001234567). */
  sendText(phone: string, text: string): Promise<{ id: string | null }>;
  /** WhatsApp calendar event message (the customer taps to add it). Optional per provider. */
  sendEvent?(phone: string, event: WhatsAppCalendarEvent): Promise<{ id: string | null }>;
}

export interface WhatsAppCalendarEvent {
  name: string;
  description: string;
  startsAt: Date;
  endsAt: Date | null;
  locationName: string | null;
}

export class WhatsAppSendError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean
  ) {
    super(message);
    this.name = "WhatsAppSendError";
  }
}

/** Gateway that only logs: used for --dry-run and local development. */
export class LoggingGateway implements WhatsAppGateway {
  readonly name = "dry-run";
  readonly sent: { phone: string; text: string }[] = [];
  readonly events: { phone: string; event: WhatsAppCalendarEvent }[] = [];
  async isReady() {
    return true;
  }
  async sendText(phone: string, text: string) {
    this.sent.push({ phone, text });
    console.log(`[dry-run] → ${maskPhone(phone)}\n${text}\n`);
    return { id: null };
  }
  async sendEvent(phone: string, event: WhatsAppCalendarEvent) {
    this.events.push({ phone, event });
    console.log(`[dry-run] evento → ${maskPhone(phone)}: ${event.name} (${event.startsAt.toISOString()})`);
    return { id: null };
  }
}

/** 573001234567 → 57300***4567, for logs. */
export function maskPhone(phone: string): string {
  return phone.length > 7 ? `${phone.slice(0, 5)}***${phone.slice(-4)}` : "***";
}
