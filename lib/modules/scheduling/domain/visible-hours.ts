import { minutesOfDay } from "@/lib/time/zoned";

/** Widens the grid so appointments booked outside working hours are never hidden. */
export function visibleHours(
  appointments: { startsAt: string; endsAt: string }[],
  timeZone: string,
  base: { startHour: number; endHour: number }
): { startHour: number; endHour: number } {
  let { startHour, endHour } = base;
  for (const a of appointments) {
    const start = minutesOfDay(new Date(a.startsAt), timeZone);
    const end = start + (new Date(a.endsAt).getTime() - new Date(a.startsAt).getTime()) / 60000;
    startHour = Math.min(startHour, Math.floor(start / 60));
    endHour = Math.max(endHour, Math.min(24, Math.ceil(end / 60)));
  }
  return { startHour, endHour };
}
