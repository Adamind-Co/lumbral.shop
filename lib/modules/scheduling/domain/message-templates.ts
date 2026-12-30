import { formatDateKeyLong, formatTimeLabel, toDateKey } from "@/lib/time/zoned";
import { cleanValue, renderTemplate, templateError, type TemplateValues } from "@/lib/modules/messaging/template-engine";

/**
 * The customer messages a store can rewrite, and the only data they can use.
 * To offer a new variable: add it here and fill it in `buildTemplateValues`.
 * Never expose ids, tokens, internal notes or other customers' data.
 */

export const MESSAGE_TEMPLATE_KEYS = ["REQUESTED", "CONFIRMED", "CANCELLED", "REMINDER"] as const;
export type MessageTemplateKey = (typeof MESSAGE_TEMPLATE_KEYS)[number];
/** Only customized messages are stored; a missing key uses the default text. */
export type MessageTemplates = Partial<Record<MessageTemplateKey, string>>;

export interface TemplateVariable {
  key: string;
  label: string;
  /** Only useful for stores that keep files of what they serve (pets) */
  needsSubject?: boolean;
  aliases?: string[];
}

export const TEMPLATE_VARIABLES: TemplateVariable[] = [
  { key: "cliente.nombre", label: "Nombre del cliente", aliases: ["cliente.name"] },
  { key: "cliente.nombre_completo", label: "Nombre completo" },
  { key: "mascota.nombre", label: "Mascota", needsSubject: true, aliases: ["mascota.name", "dog.name"] },
  { key: "tienda.nombre", label: "Tu negocio", aliases: ["tienda.name", "store.name"] },
  { key: "tienda.direccion", label: "Dirección" },
  { key: "cita.fecha", label: "Fecha" },
  { key: "cita.hora", label: "Hora" },
  { key: "cita.servicios", label: "Servicios" },
  { key: "cita.detalle", label: "Resumen de la cita" },
  { key: "cita.cancelacion", label: "Cómo cancelar" },
  { key: "cita.aviso_pendiente", label: "Aviso si falta confirmar" },
];

const VARIABLE_INDEX = new Map(TEMPLATE_VARIABLES.flatMap((v) => [v.key, ...(v.aliases ?? [])].map((name) => [name, v.key] as const)));

export const resolveVariable = (name: string): string | null => VARIABLE_INDEX.get(name) ?? null;

export const DEFAULT_MESSAGE_TEMPLATES: Record<MessageTemplateKey, string> = {
  REQUESTED: [
    "Hola {{cliente.nombre}}, recibimos tu solicitud de cita en *{{tienda.nombre}}*.",
    "{{cita.detalle}}",
    "Está en revisión: te escribimos por aquí apenas la confirmemos.",
  ].join("\n"),
  CONFIRMED: [
    "Hola {{cliente.nombre}}, tu cita en *{{tienda.nombre}}* está confirmada.",
    "",
    "{{cita.detalle}}",
    "Dirección: {{tienda.direccion}}",
    "",
    "Te recomendamos llegar 5 minutos antes.",
    "Si no puedes asistir, {{cita.cancelacion}}",
  ].join("\n"),
  CANCELLED: [
    "Hola {{cliente.nombre}}, tu cita en *{{tienda.nombre}}* del {{cita.fecha}}, {{cita.hora}} fue cancelada.",
    "Si quieres otra hora, respóndenos este mensaje.",
  ].join("\n"),
  REMINDER: [
    "Hola {{cliente.nombre}} 👋",
    "Te recordamos tu cita en *{{tienda.nombre}}*:",
    "🗓️ {{cita.detalle}}",
    "{{cita.aviso_pendiente}}",
    "Si no puedes asistir, {{cita.cancelacion}}",
  ].join("\n"),
};

export interface AppointmentMessageData {
  storeName: string;
  storeAddress: string | null;
  timeZone: string;
  customerName: string;
  subjectName: string | null;
  services: string[];
  startsAt: Date;
  /** Appointment still waiting for the store's approval */
  isPending: boolean;
  manageUrl: string | null;
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name.trim();
}

export function buildTemplateValues(data: AppointmentMessageData): TemplateValues {
  const customer = cleanValue(data.customerName);
  const subject = cleanValue(data.subjectName);
  const services = data.services.map(cleanValue).filter(Boolean).join(", ") || null;
  const date = formatDateKeyLong(toDateKey(data.startsAt, data.timeZone));
  const time = formatTimeLabel(data.startsAt, data.timeZone);
  const what = [services, subject ? `para ${subject}` : null].filter(Boolean).join(" ");
  return new Map<string, string | null>([
    ["cliente.nombre", customer ? firstName(customer) : null],
    ["cliente.nombre_completo", customer],
    ["mascota.nombre", subject ?? "tu mascota"],
    ["tienda.nombre", cleanValue(data.storeName)],
    ["tienda.direccion", cleanValue(data.storeAddress)],
    ["cita.fecha", date],
    ["cita.hora", time],
    ["cita.servicios", services ?? "tu cita"],
    ["cita.detalle", [what, `${date}, ${time}`].filter(Boolean).join(" · ")],
    ["cita.cancelacion", data.manageUrl ? `cancélala aquí: ${data.manageUrl}` : "respóndenos este mensaje."],
    ["cita.aviso_pendiente", data.isPending ? "Tu cita aún está por confirmar; te avisaremos." : null],
  ]);
}

/** Final text for the customer; falls back to the default if the store's version renders empty. */
export function renderAppointmentMessage(
  key: MessageTemplateKey,
  templates: MessageTemplates,
  data: AppointmentMessageData
): string {
  const values = buildTemplateValues(data);
  const custom = templates[key];
  return (
    (custom ? renderTemplate(custom, values, resolveVariable) : "") ||
    renderTemplate(DEFAULT_MESSAGE_TEMPLATES[key], values, resolveVariable)
  );
}

/** Reads the stored JSON: known messages with non-empty text only. */
export function parseMessageTemplates(raw: unknown): MessageTemplates {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: MessageTemplates = {};
  for (const key of MESSAGE_TEMPLATE_KEYS) {
    const text = (raw as Record<string, unknown>)[key];
    if (typeof text === "string" && text.trim()) out[key] = text;
  }
  return out;
}

/** Validates what the store owner typed. Empty or unchanged messages are not stored. */
export function sanitizeMessageTemplates(
  raw: unknown
): { ok: true; templates: MessageTemplates } | { ok: false; error: string } {
  const templates: MessageTemplates = {};
  for (const [key, text] of Object.entries(parseMessageTemplates(raw)) as [MessageTemplateKey, string][]) {
    const clean = text.replace(/\r\n?/g, "\n").trim();
    const error = templateError(clean, resolveVariable);
    if (error) return { ok: false, error };
    if (clean !== DEFAULT_MESSAGE_TEMPLATES[key]) templates[key] = clean;
  }
  return { ok: true, templates };
}
