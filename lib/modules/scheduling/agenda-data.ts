import "server-only";
import { addDays, localDaysRange, resolveTimeZone, startOfWeek, timeToMinutes, toDateKey } from "@/lib/time/zoned";
import { subjectProfileByKind, subjectProfileFor } from "@/lib/modules/customers/domain/subject-profiles";
import { effectiveWindows } from "./domain/slots";
import type { WeeklyWindow } from "./domain/scheduling.types";
import { schedulingRepository } from "./scheduling.repository";

/** Subject label for the store ("Mascota") or null when customers are the subject themselves. */
export function resolveSubjectLabel(subjectKind: string | null, businessCategory?: string | null, templateId?: string | null) {
  const profile =
    (subjectKind ? subjectProfileByKind(subjectKind) : null) ??
    subjectProfileFor(businessCategory) ??
    (templateId === "pet-market" ? subjectProfileByKind("PET") : null);
  return profile;
}

/** Everything the agenda screen needs on first paint. */
export async function loadAgendaData(tenantId: string, now = new Date()) {
  const [resources, inputs, settings, services] = await Promise.all([
    schedulingRepository.ensureDefaultResource(tenantId),
    schedulingRepository.getAvailabilityInputs(tenantId),
    schedulingRepository.getSettings(tenantId),
    schedulingRepository.listServices(tenantId),
  ]);
  const timeZone = resolveTimeZone(inputs.tenant?.timezone);
  const today = toDateKey(now, timeZone);
  const from = startOfWeek(today);
  const to = addDays(from, 6);
  const range = localDaysRange(from, to, timeZone);
  const [appointments, blocks, pending] = await Promise.all([
    schedulingRepository.listAppointments(tenantId, range),
    schedulingRepository.listBlocks(tenantId, range),
    schedulingRepository.listUpcomingPending(tenantId, now),
  ]);

  const windowsByResource: Record<string, WeeklyWindow[]> = {};
  for (const r of resources) {
    windowsByResource[r.id] = effectiveWindows(inputs.byResource.get(r.id) ?? [], inputs.storeRules, inputs.businessHours);
  }

  // Visible hours: opening..closing across resources, padded, default 7–20
  const all = Object.values(windowsByResource).flat();
  const minStart = all.length ? Math.min(...all.map((w) => timeToMinutes(w.startTime))) : 8 * 60;
  const maxEnd = all.length ? Math.max(...all.map((w) => timeToMinutes(w.endTime))) : 19 * 60;
  const startHour = Math.max(0, Math.min(7, Math.floor(minStart / 60) - 1));
  const endHour = Math.min(24, Math.max(20, Math.ceil(maxEnd / 60) + 1));

  return {
    timeZone,
    today,
    resources,
    services,
    settings,
    windowsByResource,
    storeName: inputs.tenant?.name ?? "",
    subjectProfile: resolveSubjectLabel(
      settings.subjectKind,
      inputs.tenant?.businessCategory,
      inputs.tenant?.landingConfig?.templateId
    ),
    slug: inputs.tenant?.slug ?? "",
    initialFrom: from,
    initialTo: to,
    appointments,
    pending,
    blocks: blocks.map((b) => ({ ...b, startsAt: b.startsAt.toISOString(), endsAt: b.endsAt.toISOString() })),
    startHour,
    endHour,
  };
}
