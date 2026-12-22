import {
  addDays,
  formatDateKeyLong,
  formatTimeLabel,
  getZonedParts,
  localDaysRange,
  startOfWeek,
  toDateKey,
  type DateKey,
} from "@/lib/time/zoned";
import type { BusinessDigestMode, CustomerReminderMode } from "./scheduling.types";

/**
 * Pure planning for the hourly reminders worker: given the store settings and
 * "now", decide which local days to remind about. The worker runs every hour;
 * a store is processed only at its configured local hour, and NotificationLog
 * dedupe keys make retries within that hour safe.
 */

export interface ReminderPlanInput {
  now: Date;
  timeZone: string;
  reminderHour: number;
  customerReminder: CustomerReminderMode;
  businessDigest: BusinessDigestMode;
}

export interface DayWindow {
  from: DateKey;
  to: DateKey;
  start: Date;
  end: Date;
}

export interface ReminderPlan {
  localDate: DateKey;
  isReminderHour: boolean;
  customerWindow: DayWindow | null;
  digestWindow: DayWindow | null;
}

function windowFor(from: DateKey, to: DateKey, timeZone: string): DayWindow {
  const { start, end } = localDaysRange(from, to, timeZone);
  return { from, to, start, end };
}

export function planReminders(input: ReminderPlanInput): ReminderPlan {
  const { now, timeZone } = input;
  const localDate = toDateKey(now, timeZone);
  const isReminderHour = getZonedParts(now, timeZone).hour === input.reminderHour;

  let customerWindow: DayWindow | null = null;
  if (isReminderHour && input.customerReminder !== "NONE") {
    const day = input.customerReminder === "SAME_DAY" ? localDate : addDays(localDate, 1);
    customerWindow = windowFor(day, day, timeZone);
  }

  let digestWindow: DayWindow | null = null;
  if (isReminderHour) {
    if (input.businessDigest === "TODAY") {
      digestWindow = windowFor(localDate, localDate, timeZone);
    } else if (input.businessDigest === "NEXT_DAY") {
      const day = addDays(localDate, 1);
      digestWindow = windowFor(day, day, timeZone);
    } else if (input.businessDigest === "WEEK" && startOfWeek(localDate) === localDate) {
      digestWindow = windowFor(localDate, addDays(localDate, 6), timeZone);
    }
  }

  return { localDate, isReminderHour, customerWindow, digestWindow };
}

export function customerReminderKey(appointmentId: string, localDate: DateKey): string {
  return `reminder:${appointmentId}:${localDate}`;
}

export function digestKey(tenantId: string, localDate: DateKey): string {
  return `digest:${tenantId}:${localDate}`;
}

export interface ReminderAppointment {
  startsAt: Date;
  customerName: string;
  subjectName: string | null;
  services: string[];
  status: string;
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name.trim();
}

export function buildCustomerReminderMessage(input: {
  storeName: string;
  timeZone: string;
  appointment: ReminderAppointment;
  manageUrl?: string | null;
}): string {
  const { appointment: a, timeZone } = input;
  const day = formatDateKeyLong(toDateKey(a.startsAt, timeZone));
  const time = formatTimeLabel(a.startsAt, timeZone);
  const who = a.subjectName ? ` de ${a.subjectName}` : "";
  const services = a.services.length ? ` (${a.services.join(", ")})` : "";
  const lines = [
    `Hola ${firstName(a.customerName)} 👋`,
    `Te recordamos la cita${who} en *${input.storeName}*${services}:`,
    `🗓️ ${day}, ${time}`,
  ];
  if (a.status === "PENDING") lines.push("Tu cita aún está por confirmar; te avisaremos.");
  if (input.manageUrl) lines.push(`Si no puedes asistir, cancélala aquí: ${input.manageUrl}`);
  else lines.push("Si no puedes asistir, respóndenos este mensaje.");
  return lines.join("\n");
}

export function buildBusinessDigestMessage(input: {
  storeName: string;
  timeZone: string;
  window: { from: DateKey; to: DateKey };
  appointments: ReminderAppointment[];
}): string {
  const { timeZone, window } = input;
  const single = window.from === window.to;
  const title = single
    ? `Agenda del ${formatDateKeyLong(window.from)}`
    : `Agenda de la semana (${formatDateKeyLong(window.from)} – ${formatDateKeyLong(window.to)})`;

  if (input.appointments.length === 0) {
    return `*${input.storeName}* · ${title}\nNo hay citas agendadas.`;
  }

  const lines = [`*${input.storeName}* · ${title}`, `${input.appointments.length} cita(s):`];
  let currentDay = "";
  const sorted = [...input.appointments].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  for (const a of sorted) {
    const day = toDateKey(a.startsAt, timeZone);
    if (!single && day !== currentDay) {
      currentDay = day;
      lines.push("", `*${formatDateKeyLong(day)}*`);
    }
    const who = a.subjectName ? `${a.subjectName} (${a.customerName})` : a.customerName;
    const pending = a.status === "PENDING" ? " · por confirmar" : "";
    const services = a.services.length ? ` — ${a.services.join(", ")}` : "";
    lines.push(`• ${formatTimeLabel(a.startsAt, timeZone)} ${who}${services}${pending}`);
  }
  return lines.join("\n");
}
