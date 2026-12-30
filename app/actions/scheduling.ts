"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { notifyAppointmentEvent } from "@/lib/modules/scheduling/notifications";
import { resolveSubjectLabel } from "@/lib/modules/scheduling/agenda-data";
import { revalidateTenantAccessCache, revalidateTenantCache } from "@/lib/cache";
import { requireTenantPermission } from "@/lib/access/server";
import { can } from "@/lib/access/policy";
import { isDateKey, isTimeOfDay, localDaysRange, resolveTimeZone, zonedTimeToUtc } from "@/lib/time/zoned";
import { CustomerDomainError, customerRepository } from "@/lib/modules/customers/customer.repository";
import { SchedulingDomainError, schedulingRepository, type RegisterCustomer } from "@/lib/modules/scheduling/scheduling.repository";
import { schedulingService, type ServiceSelection } from "@/lib/modules/scheduling/scheduling.service";
import { sanitizeMessageTemplates } from "@/lib/modules/scheduling/domain/message-templates";
import { normalizeWindows } from "@/lib/modules/scheduling/domain/slots";
import {
  APPOINTMENT_STATUSES,
  type AppointmentStatus,
  type AppointmentView,
  type DaySlots,
  type SchedulingSettingsData,
  type WeeklyWindow,
} from "@/lib/modules/scheduling/domain/scheduling.types";

type Result<T> = { success: true; data: T } | { success: false; message: string };

function fail(error: unknown, fallback: string): { success: false; message: string } {
  if (error instanceof SchedulingDomainError || error instanceof CustomerDomainError) {
    return { success: false, message: error.message };
  }
  if (error instanceof RangeError) return { success: false, message: "Fecha u hora inválida" };
  console.error(`[scheduling] ${fallback}`, error);
  return { success: false, message: fallback };
}

/** Longer than the agenda's undo toast (8 s) */
const CANCEL_NOTICE_DELAY_MS = 12_000;

function revalidateAgenda() {
  revalidatePath("/dashboard/agenda");
}

function parseInstant(value: string): Date {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new SchedulingDomainError("Fecha u hora inválida");
  return date;
}

function sanitizeSelections(raw: unknown): ServiceSelection[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((s): s is { productId: string; variantId?: string | null } => Boolean(s && typeof s.productId === "string"))
    .map((s) => ({ productId: s.productId, variantId: typeof s.variantId === "string" ? s.variantId : null }));
}

async function tenantTimeZone(tenantId: string): Promise<string> {
  const inputs = await schedulingRepository.getAvailabilityInputs(tenantId);
  return resolveTimeZone(inputs.tenant?.timezone);
}

// ─── Agenda ────────────────────────────────────────────────────────────────────

export async function getAgendaRangeAction(from: string, to: string): Promise<
  Result<{ appointments: AppointmentView[]; blocks: { id: string; resourceId: string | null; startsAt: string; endsAt: string; reason: string | null }[] }>
> {
  const guard = await requireTenantPermission("scheduling.view");
  if (!guard.ok) return { success: false, message: guard.error };
  try {
    if (!isDateKey(from) || !isDateKey(to)) throw new SchedulingDomainError("Fechas inválidas");
    const tenantId = guard.session.tenantId;
    const range = localDaysRange(from, to, await tenantTimeZone(tenantId));
    const [appointments, blocks] = await Promise.all([
      schedulingRepository.listAppointments(tenantId, range),
      schedulingRepository.listBlocks(tenantId, range),
    ]);
    return {
      success: true,
      data: {
        appointments,
        blocks: blocks.map((b) => ({ ...b, startsAt: b.startsAt.toISOString(), endsAt: b.endsAt.toISOString() })),
      },
    };
  } catch (error) {
    return fail(error, "No se pudo cargar la agenda");
  }
}

export async function getSlotsAction(input: {
  services: ServiceSelection[];
  from: string;
  to: string;
  resourceId?: string | null;
}): Promise<Result<{ days: { date: string; slots: { startsAt: string; resourceIds: string[] }[] }[]; durationMin: number }>> {
  const guard = await requireTenantPermission("scheduling.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  try {
    const result = await schedulingService.getAvailableSlots(guard.session.tenantId, {
      services: sanitizeSelections(input.services),
      from: input.from,
      to: input.to,
      resourceId: input.resourceId ?? null,
      isPublic: false,
    });
    return { success: true, data: { days: serializeDays(result.days), durationMin: result.durationMin } };
  } catch (error) {
    return fail(error, "No se pudo calcular la disponibilidad");
  }
}

function serializeDays(days: DaySlots[]) {
  return days.map((d) => ({
    date: d.date,
    slots: d.slots.map((s) => ({ startsAt: s.startsAt.toISOString(), resourceIds: s.resourceIds })),
  }));
}

export async function createAppointmentAction(input: {
  customerId?: string | null;
  newCustomer?: { name: string; phone: string; subjectName?: string | null; subjectAttributes?: unknown } | null;
  subjectId?: string | null;
  services: ServiceSelection[];
  startsAt: string;
  resourceId?: string | null;
  internalNotes?: string | null;
}): Promise<Result<AppointmentView>> {
  const guard = await requireTenantPermission("scheduling.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  try {
    const tenantId = guard.session.tenantId;
    let customer: string | RegisterCustomer | null = input.customerId || null;

    const newCustomer = input.newCustomer;
    if (!customer && newCustomer) {
      if (!can(guard.access, "customers.manage")) {
        return { success: false, message: "No tienes permiso para crear clientes" };
      }
      const subjectName = newCustomer.subjectName?.trim();
      let subjectKind = "PET";
      if (subjectName) {
        const [settings, inputs] = await Promise.all([
          schedulingRepository.getSettings(tenantId),
          schedulingRepository.getAvailabilityInputs(tenantId),
        ]);
        const profile = resolveSubjectLabel(
          settings.subjectKind,
          inputs.tenant?.businessCategory,
          inputs.tenant?.landingConfig?.templateId
        );
        subjectKind = profile?.kind ?? "PET";
      }
      // Saved with the appointment: a taken slot must not leave the customer behind and block the retry
      customer = async (tx) => {
        const created = await customerRepository.create(
          tenantId,
          { name: newCustomer.name, phone: newCustomer.phone },
          "INTERNAL",
          tx
        );
        if (!subjectName) return { customerId: created.id, subjectId: null };
        const subject = await customerRepository.addSubject(
          tenantId,
          created.id,
          { kind: subjectKind, name: subjectName, attributes: newCustomer.subjectAttributes },
          tx
        );
        return { customerId: created.id, subjectId: subject.id };
      };
    }
    if (!customer) throw new SchedulingDomainError("Elige o crea un cliente");

    const appointment = await schedulingService.book(tenantId, {
      customerId: customer,
      subjectId: input.subjectId ?? null,
      services: sanitizeSelections(input.services),
      startsAt: parseInstant(input.startsAt),
      resourceId: input.resourceId ?? null,
      internalNotes: input.internalNotes ?? null,
      source: "INTERNAL",
      createdByUserId: guard.session.userId,
    });
    revalidateAgenda();
    return { success: true, data: appointment };
  } catch (error) {
    return fail(error, "No se pudo agendar la cita");
  }
}

export async function rescheduleAppointmentAction(input: {
  id: string;
  startsAt: string;
  endsAt?: string | null;
  resourceId?: string | null;
}): Promise<Result<AppointmentView>> {
  const guard = await requireTenantPermission("scheduling.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  try {
    const appointment = await schedulingService.reschedule(guard.session.tenantId, input.id, {
      startsAt: parseInstant(input.startsAt),
      endsAt: input.endsAt ? parseInstant(input.endsAt) : undefined,
      resourceId: input.resourceId ?? undefined,
    });
    revalidateAgenda();
    return { success: true, data: appointment };
  } catch (error) {
    return fail(error, "No se pudo mover la cita");
  }
}

export async function setAppointmentStatusAction(
  id: string,
  status: string,
  reason?: string | null
): Promise<Result<AppointmentView>> {
  const guard = await requireTenantPermission("scheduling.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  try {
    if (!APPOINTMENT_STATUSES.includes(status as AppointmentStatus)) {
      throw new SchedulingDomainError("Estado inválido");
    }
    const tenantId = guard.session.tenantId;
    const previous = await schedulingRepository.getAppointmentStatus(tenantId, id);
    const appointment = await schedulingService.setStatus(tenantId, id, status as AppointmentStatus, reason);
    revalidateAgenda();
    // Tell the customer when a request is approved or the store cancels (per store settings)
    const event =
      previous === "PENDING" && status === "CONFIRMED"
        ? "CONFIRMED"
        : status === "CANCELLED" && (previous === "PENDING" || previous === "CONFIRMED")
          ? "CANCELLED"
          : null;
    if (event) {
      after(async () => {
        // Wait out the "Deshacer" of the agenda; the notice is skipped if the appointment is active again
        if (event === "CANCELLED") await new Promise((resolve) => setTimeout(resolve, CANCEL_NOTICE_DELAY_MS));
        await notifyAppointmentEvent(tenantId, id, event);
      });
    }
    return { success: true, data: appointment };
  } catch (error) {
    return fail(error, "No se pudo actualizar la cita");
  }
}

/** Puts a cancelled appointment back as it was and says whether the customer already got the notice. */
export async function undoCancellationAction(
  id: string,
  previous: string
): Promise<Result<{ appointment: AppointmentView; customerNotified: boolean }>> {
  const guard = await requireTenantPermission("scheduling.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  try {
    if (previous !== "PENDING" && previous !== "CONFIRMED") throw new SchedulingDomainError("Estado inválido");
    const tenantId = guard.session.tenantId;
    const cancelledAt = await schedulingRepository.getCancelledAt(tenantId, id);
    if (!cancelledAt) throw new SchedulingDomainError("Esta cita ya no está cancelada");
    const appointment = await schedulingService.setStatus(tenantId, id, previous);
    const customerNotified = await schedulingRepository.wasCancellationAnnounced(tenantId, id, cancelledAt);
    revalidateAgenda();
    return { success: true, data: { appointment, customerNotified } };
  } catch (error) {
    return fail(error, "No se pudo deshacer la cancelación");
  }
}

export async function updateAppointmentNotesAction(id: string, internalNotes: string): Promise<Result<AppointmentView>> {
  const guard = await requireTenantPermission("scheduling.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  try {
    const appointment = await schedulingRepository.updateAppointment(guard.session.tenantId, id, {
      internalNotes: internalNotes.trim().slice(0, 1000) || null,
    });
    return { success: true, data: appointment };
  } catch (error) {
    return fail(error, "No se pudieron guardar las notas");
  }
}

// ─── Settings ──────────────────────────────────────────────────────────────────

const pickEnum = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

const clampInt = (value: unknown, min: number, max: number, fallback: number) => {
  const n = Number(value);
  return Number.isInteger(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

export async function saveSchedulingSettingsAction(
  input: Partial<SchedulingSettingsData> & { subjectKind?: string | null }
): Promise<Result<null>> {
  const guard = await requireTenantPermission("scheduling.settings");
  if (!guard.ok) return { success: false, message: guard.error };
  try {
    const tenantId = guard.session.tenantId;
    const current = await schedulingRepository.getSettings(tenantId);
    const step = clampInt(input.slotStepMin, 5, 120, current.slotStepMin);
    const digestPhoneRaw = input.digestPhone === undefined ? current.digestPhone : input.digestPhone;
    const digestPhone = digestPhoneRaw?.replace(/\D/g, "") || null;
    if (digestPhone && (digestPhone.length < 10 || digestPhone.length > 15)) {
      throw new SchedulingDomainError("El celular para el resumen no es válido");
    }
    let messageTemplates = current.messageTemplates;
    if (input.messageTemplates !== undefined) {
      const checked = sanitizeMessageTemplates(input.messageTemplates);
      if (!checked.ok) throw new SchedulingDomainError(checked.error);
      messageTemplates = checked.templates;
    }
    await schedulingRepository.saveSettings(tenantId, {
      bookingMode: pickEnum(input.bookingMode, ["INTERNAL", "PUBLIC"] as const, current.bookingMode),
      publicConfirmation: pickEnum(input.publicConfirmation, ["INSTANT", "REQUEST"] as const, current.publicConfirmation),
      slotStepMin: [5, 10, 15, 20, 30, 45, 60, 90, 120].includes(step) ? step : current.slotStepMin,
      minNoticeMinutes: clampInt(input.minNoticeMinutes, 0, 60 * 24 * 14, current.minNoticeMinutes),
      maxAdvanceDays: clampInt(input.maxAdvanceDays, 1, 365, current.maxAdvanceDays),
      publicNote: input.publicNote === undefined ? current.publicNote : input.publicNote?.trim().slice(0, 300) || null,
      customerReminder: pickEnum(input.customerReminder, ["NONE", "DAY_BEFORE", "SAME_DAY"] as const, current.customerReminder),
      businessDigest: pickEnum(input.businessDigest, ["NONE", "TODAY", "NEXT_DAY", "WEEK"] as const, current.businessDigest),
      reminderHour: clampInt(input.reminderHour, 5, 21, current.reminderHour),
      digestPhone,
      notifyOnRequest: typeof input.notifyOnRequest === "boolean" ? input.notifyOnRequest : current.notifyOnRequest,
      notifyOnConfirm: typeof input.notifyOnConfirm === "boolean" ? input.notifyOnConfirm : current.notifyOnConfirm,
      notifyOnCancel: typeof input.notifyOnCancel === "boolean" ? input.notifyOnCancel : current.notifyOnCancel,
      messageTemplates,
      subjectKind:
        input.subjectKind === undefined ? current.subjectKind : input.subjectKind === "PET" ? "PET" : null,
    });
    revalidatePath("/dashboard/agenda", "layout");
    // Storefront shows or hides the "Reservar" button
    revalidateTenantAccessCache(tenantId);
    revalidateTenantCache(guard.tenant.slug);
    return { success: true, data: null };
  } catch (error) {
    return fail(error, "No se pudo guardar la configuración");
  }
}

export async function saveAvailabilityRulesAction(
  resourceId: string | null,
  windows: WeeklyWindow[]
): Promise<Result<null>> {
  const guard = await requireTenantPermission("scheduling.settings");
  if (!guard.ok) return { success: false, message: guard.error };
  try {
    if (!Array.isArray(windows) || windows.length > 70) throw new SchedulingDomainError("Demasiadas franjas");
    for (const w of windows) {
      if (!isTimeOfDay(w.startTime) || !(isTimeOfDay(w.endTime) || w.endTime === "24:00")) {
        throw new SchedulingDomainError("Usa horas en formato 24 h, por ejemplo 08:30");
      }
    }
    await schedulingRepository.replaceRules(guard.session.tenantId, resourceId, normalizeWindows(windows));
    revalidatePath("/dashboard/agenda", "layout");
    return { success: true, data: null };
  } catch (error) {
    return fail(error, "No se pudieron guardar los horarios");
  }
}

/** Blocks local time: whole days (from..to) or a time range on one day. */
export async function createBlockAction(input: {
  resourceId?: string | null;
  fromDate: string;
  toDate?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  reason?: string | null;
}): Promise<Result<null>> {
  const guard = await requireTenantPermission("scheduling.settings");
  if (!guard.ok) return { success: false, message: guard.error };
  try {
    const tenantId = guard.session.tenantId;
    const tz = await tenantTimeZone(tenantId);
    const toDate = input.toDate || input.fromDate;
    if (!isDateKey(input.fromDate) || !isDateKey(toDate) || toDate < input.fromDate) {
      throw new SchedulingDomainError("Revisa las fechas del bloqueo");
    }
    let startsAt: Date;
    let endsAt: Date;
    if (input.startTime && input.endTime) {
      if (!isTimeOfDay(input.startTime) || !isTimeOfDay(input.endTime) || input.endTime <= input.startTime) {
        throw new SchedulingDomainError("Revisa las horas del bloqueo");
      }
      startsAt = zonedTimeToUtc(input.fromDate, input.startTime, tz);
      endsAt = zonedTimeToUtc(toDate, input.endTime, tz);
    } else {
      const range = localDaysRange(input.fromDate, toDate, tz);
      startsAt = range.start;
      endsAt = range.end;
    }
    if (endsAt.getTime() - startsAt.getTime() > 366 * 86400000) {
      throw new SchedulingDomainError("Un bloqueo no puede durar más de un año");
    }
    await schedulingRepository.createBlock(tenantId, {
      resourceId: input.resourceId || null,
      startsAt,
      endsAt,
      reason: input.reason?.trim().slice(0, 120) || null,
    });
    revalidatePath("/dashboard/agenda", "layout");
    return { success: true, data: null };
  } catch (error) {
    return fail(error, "No se pudo crear el bloqueo");
  }
}

export async function deleteBlockAction(id: string): Promise<Result<null>> {
  const guard = await requireTenantPermission("scheduling.settings");
  if (!guard.ok) return { success: false, message: guard.error };
  try {
    await schedulingRepository.deleteBlock(guard.session.tenantId, id);
    revalidatePath("/dashboard/agenda", "layout");
    return { success: true, data: null };
  } catch (error) {
    return fail(error, "No se pudo eliminar el bloqueo");
  }
}

const COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export async function saveResourceAction(input: {
  id?: string | null;
  name: string;
  kind?: string;
  color?: string;
  isActive?: boolean;
  sortOrder?: number;
}): Promise<Result<null>> {
  const guard = await requireTenantPermission("scheduling.settings");
  if (!guard.ok) return { success: false, message: guard.error };
  try {
    const name = input.name?.trim() ?? "";
    if (name.length < 2 || name.length > 60) throw new SchedulingDomainError("El nombre debe tener entre 2 y 60 caracteres");
    await schedulingRepository.saveResource(guard.session.tenantId, {
      id: input.id || undefined,
      name,
      kind: pickEnum(input.kind, ["STAFF", "ROOM", "EQUIPMENT"] as const, "STAFF"),
      color: input.color && COLOR_RE.test(input.color) ? input.color : "#0F3D24",
      isActive: input.isActive ?? true,
      sortOrder: clampInt(input.sortOrder, 0, 999, 0),
    });
    revalidatePath("/dashboard/agenda", "layout");
    return { success: true, data: null };
  } catch (error) {
    return fail(error, "No se pudo guardar");
  }
}

export async function saveServiceProfileAction(input: {
  productId: string;
  durationMin: number;
  bufferAfterMin?: number;
  bookableOnline?: boolean;
  resourceIds?: string[];
  variantDurations?: Record<string, number>;
}): Promise<Result<null>> {
  const guard = await requireTenantPermission("scheduling.settings");
  if (!guard.ok) return { success: false, message: guard.error };
  try {
    const variantDurations: Record<string, number> = {};
    for (const [k, v] of Object.entries(input.variantDurations ?? {})) {
      const n = clampInt(v, 5, 720, 0);
      if (n > 0) variantDurations[k] = n;
    }
    await schedulingRepository.saveServiceProfile(guard.session.tenantId, input.productId, {
      durationMin: clampInt(input.durationMin, 5, 720, 60),
      bufferAfterMin: clampInt(input.bufferAfterMin, 0, 240, 0),
      bookableOnline: input.bookableOnline ?? true,
      resourceIds: Array.isArray(input.resourceIds) ? input.resourceIds.filter((id) => typeof id === "string").slice(0, 50) : [],
      variantDurations,
    });
    revalidatePath("/dashboard/agenda", "layout");
    return { success: true, data: null };
  } catch (error) {
    return fail(error, "No se pudo guardar el servicio");
  }
}
