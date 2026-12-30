import { toDateKey } from "@/lib/time/zoned";
import type { AppointmentStatus } from "./scheduling.types";

/** Expected business-rule failure; its message is safe to show to the user. */
export class SchedulingDomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SchedulingDomainError";
  }
}

const TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["COMPLETED", "NO_SHOW", "CANCELLED", "PENDING"],
  COMPLETED: ["CONFIRMED"],
  NO_SHOW: ["CONFIRMED", "COMPLETED"],
  // Undoing a cancellation returns a request to "por confirmar", never approves it
  CANCELLED: ["CONFIRMED", "PENDING"],
};

export function canTransition(from: AppointmentStatus, to: AppointmentStatus): boolean {
  return from === to || TRANSITIONS[from].includes(to);
}

/** The instant falls on a local day before today. */
export function isPastDay(instant: Date, now: Date, timeZone: string): boolean {
  return toDateKey(instant, timeZone) < toDateKey(now, timeZone);
}

/** "Atendida" and "No asistió" only make sense from the day of the appointment on. */
export function canCloseOn(status: AppointmentStatus, startsAt: Date, now: Date, timeZone: string): boolean {
  if (status !== "COMPLETED" && status !== "NO_SHOW") return true;
  return toDateKey(startsAt, timeZone) <= toDateKey(now, timeZone);
}

/** Its time is over but nobody recorded whether the customer came. */
export function needsClosing(appointment: { status: AppointmentStatus; endsAt: string }, now: Date): boolean {
  return appointment.status === "CONFIRMED" && new Date(appointment.endsAt).getTime() <= now.getTime();
}

export const PAST_DAY_MESSAGE = "Ese día ya pasó. Elige hoy o una fecha futura.";

/** Error codes that mean "the slot is taken" (exclusion constraint). */
export function isOverlapError(error: unknown): boolean {
  const e = error as { code?: string; message?: string; meta?: { code?: string } } | null;
  const message = String(e?.message ?? "");
  return (
    e?.code === "23P01" ||
    e?.meta?.code === "23P01" ||
    message.includes("Appointment_no_overlap") ||
    message.includes("exclusion constraint")
  );
}

export const OVERLAP_MESSAGE = "Ese horario ya está ocupado. Elige otra hora u otro profesional.";
