import { formatDateKeyLong, formatTimeLabel, toDateKey } from "@/lib/time/zoned";

/**
 * Short transactional WhatsApp messages sent right after a booking event.
 * Plain, one idea each; the store name in bold so the customer knows who writes.
 */

export type AppointmentEvent = "REQUESTED" | "CONFIRMED" | "CANCELLED";

export interface EventMessageInput {
  event: AppointmentEvent;
  storeName: string;
  timeZone: string;
  customerName: string;
  subjectName: string | null;
  services: string[];
  startsAt: Date;
  manageUrl: string | null;
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name.trim();
}

export function buildAppointmentEventMessage(input: EventMessageInput): string {
  const when = `${formatDateKeyLong(toDateKey(input.startsAt, input.timeZone))}, ${formatTimeLabel(input.startsAt, input.timeZone)}`;
  const what = [input.services.join(", "), input.subjectName ? `para ${input.subjectName}` : ""].filter(Boolean).join(" ");
  const detail = what ? `${what} · ${when}` : when;
  const hello = `Hola ${firstName(input.customerName)}`;

  switch (input.event) {
    case "REQUESTED":
      return [
        `${hello}, recibimos tu solicitud de cita en *${input.storeName}*.`,
        detail,
        "Está en revisión: te escribimos por aquí apenas la confirmemos.",
      ].join("\n");
    case "CONFIRMED":
      return [
        `${hello}, tu cita en *${input.storeName}* está confirmada.`,
        detail,
        input.manageUrl ? `Si no puedes asistir, cancélala aquí: ${input.manageUrl}` : "Si no puedes asistir, respóndenos este mensaje.",
      ].join("\n");
    case "CANCELLED":
      return [
        `${hello}, tu cita en *${input.storeName}* del ${when} fue cancelada.`,
        "Si quieres otra hora, respóndenos este mensaje.",
      ].join("\n");
  }
}

/** Which setting enables each event, and which status the appointment must still have. */
export const EVENT_RULES: Record<AppointmentEvent, { setting: "notifyOnRequest" | "notifyOnConfirm" | "notifyOnCancel"; status: string }> = {
  REQUESTED: { setting: "notifyOnRequest", status: "PENDING" },
  CONFIRMED: { setting: "notifyOnConfirm", status: "CONFIRMED" },
  CANCELLED: { setting: "notifyOnCancel", status: "CANCELLED" },
};
