import { cleanValue } from "@/lib/modules/messaging/template-engine";
import { firstName, type AppointmentMessageData } from "./message-templates";

/** Booking events that message the customer right away. Texts live in message-templates.ts. */
export type AppointmentEvent = "REQUESTED" | "CONFIRMED" | "CANCELLED";

/** Which setting enables each event, and which status the appointment must still have. */
export const EVENT_RULES: Record<AppointmentEvent, { setting: "notifyOnRequest" | "notifyOnConfirm" | "notifyOnCancel"; status: string }> = {
  REQUESTED: { setting: "notifyOnRequest", status: "PENDING" },
  CONFIRMED: { setting: "notifyOnConfirm", status: "CONFIRMED" },
  CANCELLED: { setting: "notifyOnCancel", status: "CANCELLED" },
};

/**
 * Calendar event sent right after the confirmation message: the customer sees a
 * card with date and time and can add it to their calendar. The details are in
 * the confirmation, so the description stays short.
 */
export function buildConfirmedCalendarEvent(
  data: AppointmentMessageData & { endsAt: Date }
): { name: string; description: string; startsAt: Date; endsAt: Date; locationName: string } {
  const service = cleanValue(data.services[0]) ?? "Cita";
  const who = cleanValue(data.subjectName) ?? firstName(cleanValue(data.customerName) ?? "");
  return {
    name: `${service}${who ? ` de ${who}` : ""} · ${data.storeName}`.slice(0, 100),
    description: "Añade esta cita a tu calendario para que te la recuerde.",
    startsAt: data.startsAt,
    endsAt: data.endsAt,
    locationName: data.storeAddress ? `${data.storeName} · ${data.storeAddress}`.slice(0, 120) : data.storeName,
  };
}
