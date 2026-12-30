import {
  addDays,
  formatDateKeyLong,
  formatTimeLabel,
  getZonedParts,
  localDaysRange,
  startOfWeek,
  toDateKey,
  zonedTimeToUtc,
  type DateKey,
} from "@/lib/time/zoned";
import type { BusinessDigestMode, CustomerReminderMode } from "./scheduling.types";

/**
 * Pure planning for the hourly reminders worker. The business digest goes out at the
 * store's configured local hour; customer reminders depend on each appointment
 * (see isCustomerReminderDue). NotificationLog dedupe keys prevent repeats.
 */

export interface ReminderPlanInput {
  now: Date;
  timeZone: string;
  reminderHour: number;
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

  return { localDate, digestWindow };
}

const HOUR_MS = 60 * 60_000;
/** Local hours in which customers may be messaged: runs from 7:00 to 20:59 */
export const FIRST_SEND_HOUR = 7;
export const LAST_SEND_HOUR = 20;
/** No reminder can be due earlier than this before its appointment (24 h, moved back out of the night) */
export const REMINDER_LOOKAHEAD_MS = 30 * HOUR_MS;

export interface CustomerReminderInput {
  startsAt: Date;
  /** When the appointment was booked */
  createdAt: Date;
  now: Date;
  timeZone: string;
  mode: CustomerReminderMode;
}

/**
 * True from the moment a customer's reminder should go out until shortly before the
 * appointment, so a run missed or failed is made up by the next one:
 *  - booked 24 h ahead or more: 24 h before;
 *  - booked later than that (or mode SAME_DAY): 2 h before;
 *  - booked less than 2 h ahead: never, the customer has just booked.
 * Times that fall at night move to 7:00, or to 20:00 the evening before when 7:00 is too late.
 */
export function isCustomerReminderDue({ startsAt, createdAt, now, timeZone, mode }: CustomerReminderInput): boolean {
  if (mode === "NONE") return false;
  const nowHour = getZonedParts(now, timeZone).hour;
  if (nowHour < FIRST_SEND_HOUR || nowHour > LAST_SEND_HOUR) return false;
  const start = startsAt.getTime();
  if (now.getTime() > start - HOUR_MS / 2) return false;

  const bookedAhead = start - createdAt.getTime();
  if (bookedAhead < 2 * HOUR_MS) return false;
  const lead = mode === "DAY_BEFORE" && bookedAhead >= 24 * HOUR_MS ? 24 * HOUR_MS : 2 * HOUR_MS;

  let due = start - lead;
  const day = toDateKey(new Date(due), timeZone);
  const hour = getZonedParts(new Date(due), timeZone).hour;
  if (hour > LAST_SEND_HOUR) {
    due = zonedTimeToUtc(day, "20:00", timeZone).getTime();
  } else if (hour < FIRST_SEND_HOUR) {
    const morning = zonedTimeToUtc(day, "07:00", timeZone).getTime();
    due = morning <= start - HOUR_MS ? morning : zonedTimeToUtc(addDays(day, -1), "20:00", timeZone).getTime();
  }
  // The worker runs hourly: pick the run closest to the due time instead of the one after it
  return now.getTime() + HOUR_MS / 2 >= due;
}

/** One reminder per appointment and time: a rescheduled appointment is reminded again. */
export function customerReminderKey(appointmentId: string, startsAt: Date): string {
  return `reminder:${appointmentId}:${startsAt.toISOString()}`;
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
