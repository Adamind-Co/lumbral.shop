import {
  addDays,
  diffDays,
  minutesToTime,
  timeToMinutes,
  toDateKey,
  weekdayOf,
  zonedTimeToUtc,
  type DateKey,
} from "@/lib/time/zoned";
import type {
  BlockRange,
  BusyRange,
  DaySlots,
  ResourceAvailability,
  SlotOption,
  TimeRange,
  WeeklyWindow,
} from "./scheduling.types";
import { SchedulingDomainError } from "./appointment.rules";

export function rangesOverlap(a: TimeRange, b: TimeRange): boolean {
  return a.startsAt.getTime() < b.endsAt.getTime() && b.startsAt.getTime() < a.endsAt.getTime();
}

/**
 * Weekly windows that apply to a resource: its own rules, else the store-wide
 * rules, else the store's public business hours.
 */
export function effectiveWindows(
  resourceRules: WeeklyWindow[],
  storeRules: WeeklyWindow[],
  businessHours: WeeklyWindow[]
): WeeklyWindow[] {
  if (resourceRules.length > 0) return resourceRules;
  if (storeRules.length > 0) return storeRules;
  return businessHours;
}

/** Validates and normalizes weekly windows; throws a Spanish message on bad input. */
export function normalizeWindows(windows: WeeklyWindow[]): WeeklyWindow[] {
  const result: WeeklyWindow[] = [];
  for (const w of windows) {
    if (!Number.isInteger(w.dayOfWeek) || w.dayOfWeek < 0 || w.dayOfWeek > 6) {
      throw new SchedulingDomainError("Día de la semana inválido");
    }
    const start = timeToMinutes(w.startTime);
    const end = timeToMinutes(w.endTime);
    if (end <= start) throw new SchedulingDomainError(`La franja ${w.startTime}–${w.endTime} termina antes de empezar`);
    result.push({ dayOfWeek: w.dayOfWeek, startTime: w.startTime, endTime: w.endTime });
  }
  for (let day = 0; day < 7; day++) {
    const sameDay = result
      .filter((w) => w.dayOfWeek === day)
      .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
    for (let i = 1; i < sameDay.length; i++) {
      if (timeToMinutes(sameDay[i].startTime) < timeToMinutes(sameDay[i - 1].endTime)) {
        throw new SchedulingDomainError("Hay franjas que se cruzan en el mismo día");
      }
    }
  }
  return result.sort(
    (a, b) => a.dayOfWeek - b.dayOfWeek || timeToMinutes(a.startTime) - timeToMinutes(b.startTime)
  );
}

export interface FreeCheckInput {
  resourceId: string;
  range: TimeRange;
  busy: BusyRange[];
  blocks: BlockRange[];
}

/** True when the resource has no active appointment or block overlapping the range. */
export function isResourceFree({ resourceId, range, busy, blocks }: FreeCheckInput): boolean {
  for (const b of busy) {
    if (b.resourceId === resourceId && rangesOverlap(b, range)) return false;
  }
  for (const b of blocks) {
    if ((b.resourceId === null || b.resourceId === resourceId) && rangesOverlap(b, range)) return false;
  }
  return true;
}

/** True when the range sits entirely inside one of the resource's windows for that local day. */
export function isWithinWindows(range: TimeRange, windows: WeeklyWindow[], timeZone: string): boolean {
  const day = toDateKey(range.startsAt, timeZone);
  const weekday = weekdayOf(day);
  const startMs = range.startsAt.getTime();
  const endMs = range.endsAt.getTime();
  return windows.some((w) => {
    if (w.dayOfWeek !== weekday) return false;
    const ws = zonedTimeToUtc(day, w.startTime, timeZone).getTime();
    const we = zonedTimeToUtc(day, w.endTime, timeZone).getTime();
    return startMs >= ws && endMs <= we;
  });
}

export interface ComputeSlotsInput {
  timeZone: string;
  from: DateKey;
  to: DateKey;
  now: Date;
  /** Minutes the booking occupies (services + buffer) */
  durationMin: number;
  stepMin: number;
  minNoticeMinutes: number;
  maxAdvanceDays: number;
  resources: ResourceAvailability[];
  busy: BusyRange[];
  blocks: BlockRange[];
}

/**
 * Bookable start times per local day. A slot is offered when at least one
 * resource is working and free for the whole duration.
 */
export function computeAvailableSlots(input: ComputeSlotsInput): DaySlots[] {
  const { timeZone, now, durationMin, stepMin, resources, busy, blocks } = input;
  if (durationMin <= 0 || stepMin <= 0) return [];

  const today = toDateKey(now, timeZone);
  const lastDay = addDays(today, Math.max(0, input.maxAdvanceDays));
  const earliest = now.getTime() + Math.max(0, input.minNoticeMinutes) * 60000;
  const from = diffDays(today, input.from) < 0 ? today : input.from;
  const to = diffDays(lastDay, input.to) > 0 ? lastDay : input.to;

  const days: DaySlots[] = [];
  for (let day = from; diffDays(day, to) >= 0; day = addDays(day, 1)) {
    const weekday = weekdayOf(day);
    const byStart = new Map<number, SlotOption>();

    for (const resource of resources) {
      for (const w of resource.windows) {
        if (w.dayOfWeek !== weekday) continue;
        const windowStart = timeToMinutes(w.startTime);
        const windowEnd = timeToMinutes(w.endTime);
        // Align to the step grid from local midnight so slots read 9:00, 9:30...
        const first = Math.ceil(windowStart / stepMin) * stepMin;
        for (let m = first; m + durationMin <= windowEnd; m += stepMin) {
          const startsAt = zonedTimeToUtc(day, minutesToTime(m), timeZone);
          if (startsAt.getTime() < earliest) continue;
          const endsAt = new Date(startsAt.getTime() + durationMin * 60000);
          if (!isResourceFree({ resourceId: resource.id, range: { startsAt, endsAt }, busy, blocks })) continue;
          const key = startsAt.getTime();
          const existing = byStart.get(key);
          if (existing) existing.resourceIds.push(resource.id);
          else byStart.set(key, { startsAt, endsAt, resourceIds: [resource.id] });
        }
      }
    }

    const slots = [...byStart.values()].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
    days.push({ date: day, slots });
  }
  return days;
}

/** Total minutes a booking occupies. */
export function bookingDuration(services: { durationMin: number; bufferAfterMin?: number }[]): number {
  if (services.length === 0) return 0;
  const work = services.reduce((sum, s) => sum + Math.max(0, s.durationMin), 0);
  const buffer = Math.max(0, ...services.map((s) => s.bufferAfterMin ?? 0));
  return work + buffer;
}
