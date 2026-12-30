import { formatDateKeyLong, formatTimeLabel, toDateKey } from "@/lib/time/zoned";
import type { AppointmentView } from "@/lib/modules/scheduling/domain/scheduling.types";

/** Which status changes message the customer on their own, per store settings. */
export interface CustomerNotices {
  confirm: boolean;
  cancel: boolean;
}

export function isUpcoming(appointment: AppointmentView, now: Date): boolean {
  return new Date(appointment.startsAt).getTime() > now.getTime();
}

/** Mirrors the rules in notifyAppointmentEvent, so the screen says what will really happen. */
export function willNotify(
  appointment: AppointmentView,
  event: keyof CustomerNotices,
  notices: CustomerNotices,
  now: Date
): boolean {
  return notices[event] && appointment.customer.whatsappOptIn && isUpcoming(appointment, now);
}

/** WhatsApp chat with the text ready; the store decides whether to send it. */
export function customerWhatsAppUrl(
  appointment: AppointmentView,
  about: "appointment" | "moved" | "cancelled",
  { storeName, timeZone }: { storeName: string; timeZone: string }
): string {
  const start = new Date(appointment.startsAt);
  const when = `${formatDateKeyLong(toDateKey(start, timeZone))} a las ${formatTimeLabel(start, timeZone)}`;
  const greeting = `Hola ${appointment.customer.name.split(" ")[0]}, te escribimos de ${storeName}`;
  const text = {
    appointment: `${greeting} sobre tu cita del ${when}.`,
    moved: `${greeting}. Tu cita quedó para el ${when}. ¿Te queda bien?`,
    cancelled: `${greeting}. Tu cita del ${when} fue cancelada. ¿Quieres que busquemos otra fecha?`,
  }[about];
  return `https://wa.me/${appointment.customer.phone}?text=${encodeURIComponent(text)}`;
}

export function openCustomerWhatsApp(...args: Parameters<typeof customerWhatsAppUrl>) {
  window.open(customerWhatsAppUrl(...args), "_blank", "noopener,noreferrer");
}
