import type { MessageTemplates } from "./message-templates";

export const APPOINTMENT_STATUSES = ["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED", "NO_SHOW"] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

/** Statuses that occupy the calendar (mirrors the DB exclusion constraint). */
export const ACTIVE_STATUSES: readonly AppointmentStatus[] = ["PENDING", "CONFIRMED"];

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  PENDING: "Por confirmar",
  CONFIRMED: "Confirmada",
  COMPLETED: "Atendida",
  CANCELLED: "Cancelada",
  NO_SHOW: "No asistió",
};

export type AppointmentSource = "INTERNAL" | "PUBLIC";
export type BookingMode = "INTERNAL" | "PUBLIC";
export type PublicConfirmation = "INSTANT" | "REQUEST";
export type CustomerReminderMode = "NONE" | "DAY_BEFORE" | "SAME_DAY";
export type BusinessDigestMode = "NONE" | "TODAY" | "NEXT_DAY" | "WEEK";

export interface SchedulingSettingsData {
  bookingMode: BookingMode;
  publicConfirmation: PublicConfirmation;
  slotStepMin: number;
  minNoticeMinutes: number;
  maxAdvanceDays: number;
  publicNote: string | null;
  customerReminder: CustomerReminderMode;
  businessDigest: BusinessDigestMode;
  reminderHour: number;
  digestPhone: string | null;
  notifyOnRequest: boolean;
  notifyOnConfirm: boolean;
  notifyOnCancel: boolean;
  messageTemplates: MessageTemplates;
}

export const DEFAULT_SCHEDULING_SETTINGS: SchedulingSettingsData = {
  bookingMode: "INTERNAL",
  publicConfirmation: "REQUEST",
  slotStepMin: 30,
  minNoticeMinutes: 120,
  maxAdvanceDays: 30,
  publicNote: null,
  customerReminder: "DAY_BEFORE",
  businessDigest: "NEXT_DAY",
  reminderHour: 8,
  digestPhone: null,
  notifyOnRequest: true,
  notifyOnConfirm: true,
  notifyOnCancel: false,
  messageTemplates: {},
};

/** Weekly window in local wall-clock time. */
export interface WeeklyWindow {
  dayOfWeek: number; // 0 = Sunday
  startTime: string; // "08:00"
  endTime: string; // "18:00"
}

export interface TimeRange {
  startsAt: Date;
  endsAt: Date;
}

export interface BusyRange extends TimeRange {
  resourceId: string;
}

/** resourceId null = applies to every resource of the store. */
export interface BlockRange extends TimeRange {
  resourceId: string | null;
}

export interface ResourceAvailability {
  id: string;
  windows: WeeklyWindow[];
}

export interface SlotOption {
  startsAt: Date;
  endsAt: Date;
  /** Resources free for the whole slot, in priority order */
  resourceIds: string[];
}

export interface DaySlots {
  date: string; // DateKey
  slots: SlotOption[];
}

export interface ResourceSummary {
  id: string;
  name: string;
  kind: string;
  color: string;
  isActive: boolean;
  sortOrder: number;
}

export interface ServiceOption {
  productId: string;
  name: string;
  price: number;
  durationMin: number;
  bufferAfterMin: number;
  bookableOnline: boolean;
  resourceIds: string[];
  variantDurations: Record<string, number>;
  variants: { id: string; name: string; price: number }[];
  imageUrl: string | null;
}

export interface AppointmentView {
  id: string;
  startsAt: string; // ISO
  endsAt: string; // ISO
  status: AppointmentStatus;
  source: AppointmentSource;
  resourceId: string;
  customer: { id: string; name: string; phone: string; whatsappOptIn: boolean };
  subject: { id: string; name: string; kind: string } | null;
  items: { name: string; durationMin: number; unitPrice: number; quantity: number; productId: string | null }[];
  customerNotes: string | null;
  internalNotes: string | null;
  totalPrice: number;
}
