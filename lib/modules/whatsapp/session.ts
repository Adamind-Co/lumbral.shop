/** A WhatsApp number linked to WAHA. */
export interface WhatsAppSession {
  name: string;
  status: string;
  /** Digits of the linked number; null until it is paired */
  phone: string | null;
}

// The name becomes part of WAHA's URLs, so no dots or slashes
const SESSION_NAME_RE = /^[A-Za-z0-9_-]{1,64}$/;

export function isSessionName(value: string): boolean {
  return SESSION_NAME_RE.test(value);
}

const STATUS_LABELS: Record<string, string> = {
  WORKING: "Conectada",
  STARTING: "Iniciando",
  SCAN_QR_CODE: "Falta escanear el QR",
  PASSKEY_REQUIRED: "Falta terminar de vincular",
  PASSKEY_CONFIRMATION_REQUIRED: "Falta terminar de vincular",
  STOPPED: "Detenida",
  FAILED: "Con error",
};

export function sessionStatusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status;
}
