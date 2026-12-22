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
  CANCELLED: ["CONFIRMED"],
};

export function canTransition(from: AppointmentStatus, to: AppointmentStatus): boolean {
  return from === to || TRANSITIONS[from].includes(to);
}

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
