import { addDays, isDateKey, localDaysRange, resolveTimeZone, toDateKey, type DateKey } from "@/lib/time/zoned";
import { OVERLAP_MESSAGE, PAST_DAY_MESSAGE, canCloseOn, canTransition, isOverlapError, isPastDay } from "./domain/appointment.rules";
import {
  bookingDuration,
  computeAvailableSlots,
  effectiveWindows,
  isResourceFree,
  isWithinWindows,
} from "./domain/slots";
import type {
  AppointmentStatus,
  AppointmentView,
  DaySlots,
  ResourceAvailability,
  ServiceOption,
} from "./domain/scheduling.types";
import { SchedulingDomainError, schedulingRepository, type RegisterCustomer } from "./scheduling.repository";

export interface ServiceSelection {
  productId: string;
  variantId?: string | null;
}

export interface ResolvedService {
  productId: string;
  variantId: string | null;
  name: string;
  durationMin: number;
  bufferAfterMin: number;
  unitPrice: number;
  resourceIds: string[];
  bookableOnline: boolean;
}

/** Maps the chosen services to durations, prices and allowed resources. */
export function resolveServices(catalog: ServiceOption[], selections: ServiceSelection[]): ResolvedService[] {
  if (selections.length === 0) throw new SchedulingDomainError("Elige al menos un servicio");
  if (selections.length > 6) throw new SchedulingDomainError("Máximo 6 servicios por cita");
  return selections.map((sel) => {
    const service = catalog.find((s) => s.productId === sel.productId);
    if (!service) throw new SchedulingDomainError("Uno de los servicios ya no está disponible");
    const variant = sel.variantId ? service.variants.find((v) => v.id === sel.variantId) : undefined;
    if (sel.variantId && !variant) throw new SchedulingDomainError(`Opción no válida para ${service.name}`);
    return {
      productId: service.productId,
      variantId: variant?.id ?? null,
      name: variant ? `${service.name} · ${variant.name}` : service.name,
      durationMin: (variant && service.variantDurations[variant.id]) || service.durationMin,
      bufferAfterMin: service.bufferAfterMin,
      unitPrice: variant?.price ?? service.price,
      resourceIds: service.resourceIds,
      bookableOnline: service.bookableOnline,
    };
  });
}

/** Resources allowed to perform every chosen service, in display order. */
export function eligibleResourceIds(activeIds: string[], services: ResolvedService[]): string[] {
  return activeIds.filter((id) => services.every((s) => s.resourceIds.length === 0 || s.resourceIds.includes(id)));
}

async function loadAvailability(tenantId: string) {
  const [resources, inputs, settings] = await Promise.all([
    schedulingRepository.ensureDefaultResource(tenantId),
    schedulingRepository.getAvailabilityInputs(tenantId),
    schedulingRepository.getSettings(tenantId),
  ]);
  const timeZone = resolveTimeZone(inputs.tenant?.timezone);
  const windowsFor = (resourceId: string) =>
    effectiveWindows(inputs.byResource.get(resourceId) ?? [], inputs.storeRules, inputs.businessHours);
  return { resources, inputs, settings, timeZone, windowsFor };
}

export const schedulingService = {
  async getAvailableSlots(
    tenantId: string,
    input: {
      services: ServiceSelection[];
      from: DateKey;
      to: DateKey;
      resourceId?: string | null;
      /** Public booking applies notice/advance limits and online-only services */
      isPublic: boolean;
      now?: Date;
    }
  ): Promise<{ days: DaySlots[]; durationMin: number; timeZone: string }> {
    if (!isDateKey(input.from) || !isDateKey(input.to)) throw new SchedulingDomainError("Fechas inválidas");
    const { resources, settings, timeZone, windowsFor } = await loadAvailability(tenantId);
    const catalog = await schedulingRepository.listServices(tenantId);
    const services = resolveServices(catalog, input.services);
    if (input.isPublic && services.some((s) => !s.bookableOnline)) {
      throw new SchedulingDomainError("Este servicio se agenda directamente con el negocio");
    }
    const durationMin = bookingDuration(services);
    let ids = eligibleResourceIds(resources.map((r) => r.id), services);
    if (input.resourceId) ids = ids.filter((id) => id === input.resourceId);

    const availability: ResourceAvailability[] = ids.map((id) => ({ id, windows: windowsFor(id) }));
    const range = localDaysRange(input.from, input.to, timeZone);
    const { busy, blocks } = await schedulingRepository.busyAndBlocks(tenantId, range);
    const now = input.now ?? new Date();

    const days = computeAvailableSlots({
      timeZone,
      from: input.from,
      to: input.to,
      now,
      durationMin,
      stepMin: settings.slotStepMin,
      minNoticeMinutes: input.isPublic ? settings.minNoticeMinutes : 0,
      maxAdvanceDays: input.isPublic ? settings.maxAdvanceDays : 366,
      resources: availability,
      busy,
      blocks,
    });
    return { days, durationMin, timeZone };
  },

  /**
   * Books an appointment. Public bookings must fit working hours, blocks and
   * notice rules; the team may book outside hours but never on top of another
   * active appointment (enforced by the DB exclusion constraint).
   */
  async book(
    tenantId: string,
    input: {
      /** An existing customer, or how to register a new one together with the appointment */
      customerId: string | RegisterCustomer;
      subjectId?: string | null;
      services: ServiceSelection[];
      startsAt: Date;
      resourceId?: string | null;
      customerNotes?: string | null;
      internalNotes?: string | null;
      source: "INTERNAL" | "PUBLIC";
      status?: AppointmentStatus;
      createdByUserId?: string | null;
      now?: Date;
    }
  ): Promise<AppointmentView> {
    if (Number.isNaN(input.startsAt.getTime())) throw new SchedulingDomainError("Hora inválida");
    const isPublic = input.source === "PUBLIC";
    const { resources, settings, timeZone, windowsFor } = await loadAvailability(tenantId);
    const catalog = await schedulingRepository.listServices(tenantId);
    const services = resolveServices(catalog, input.services);
    if (isPublic && services.some((s) => !s.bookableOnline)) {
      throw new SchedulingDomainError("Este servicio se agenda directamente con el negocio");
    }

    const durationMin = bookingDuration(services);
    const startsAt = input.startsAt;
    const endsAt = new Date(startsAt.getTime() + durationMin * 60000);
    const range = { startsAt, endsAt };
    const now = input.now ?? new Date();

    // Earlier today is fine for the team (walk-ins recorded after the fact); past days are not
    if (isPastDay(startsAt, now, timeZone)) throw new SchedulingDomainError(PAST_DAY_MESSAGE);

    if (isPublic) {
      if (settings.bookingMode !== "PUBLIC") throw new SchedulingDomainError("Este negocio no recibe reservas en línea");
      if (startsAt.getTime() < now.getTime() + settings.minNoticeMinutes * 60000) {
        throw new SchedulingDomainError("Esa hora ya no está disponible; elige una más adelante");
      }
      const lastDay = addDays(toDateKey(now, timeZone), settings.maxAdvanceDays);
      if (toDateKey(startsAt, timeZone) > lastDay) {
        throw new SchedulingDomainError("Esa fecha aún no está abierta para reservas");
      }
    }

    const eligible = eligibleResourceIds(resources.map((r) => r.id), services);
    if (input.resourceId && !eligible.includes(input.resourceId)) {
      throw new SchedulingDomainError("Ese profesional no presta todos los servicios elegidos");
    }
    const candidates = input.resourceId ? [input.resourceId] : eligible;
    const { busy, blocks } = await schedulingRepository.busyAndBlocks(tenantId, { start: startsAt, end: endsAt });

    const resourceId = candidates.find((id) => {
      if (!isResourceFree({ resourceId: id, range, busy, blocks: isPublic ? blocks : [] })) return false;
      return !isPublic || isWithinWindows(range, windowsFor(id), timeZone);
    });
    if (!resourceId) throw new SchedulingDomainError(OVERLAP_MESSAGE);

    const status: AppointmentStatus =
      input.status ?? (isPublic && settings.publicConfirmation === "REQUEST" ? "PENDING" : "CONFIRMED");

    try {
      const row = {
        resourceId,
        startsAt,
        endsAt,
        status,
        source: input.source,
        customerNotes: input.customerNotes?.trim().slice(0, 500) || null,
        internalNotes: input.internalNotes?.trim().slice(0, 1000) || null,
        totalPrice: services.reduce((sum, s) => sum + s.unitPrice, 0),
        createdByUserId: input.createdByUserId ?? null,
        items: services.map((s) => ({
          productId: s.productId,
          variantId: s.variantId,
          name: s.name,
          durationMin: s.durationMin,
          unitPrice: s.unitPrice,
        })),
      };
      if (typeof input.customerId === "function") {
        return await schedulingRepository.createAppointmentWithCustomer(tenantId, row, input.customerId);
      }
      return await schedulingRepository.createAppointment(tenantId, {
        ...row,
        customerId: input.customerId,
        subjectId: input.subjectId ?? null,
      });
    } catch (error) {
      if (isOverlapError(error)) throw new SchedulingDomainError(OVERLAP_MESSAGE);
      throw error;
    }
  },

  /** Moves or resizes an appointment (drag in the agenda). */
  async reschedule(
    tenantId: string,
    id: string,
    input: { startsAt: Date; endsAt?: Date; resourceId?: string; now?: Date }
  ): Promise<AppointmentView> {
    const current = await schedulingRepository.getAppointment(tenantId, id);
    if (!current) throw new SchedulingDomainError("Cita no encontrada");
    const { tenant } = await schedulingRepository.getAvailabilityInputs(tenantId);
    const timeZone = resolveTimeZone(tenant?.timezone);
    // An old appointment may be adjusted within its own day, never moved to another past day
    const sameDay = toDateKey(new Date(current.startsAt), timeZone) === toDateKey(input.startsAt, timeZone);
    if (!sameDay && isPastDay(input.startsAt, input.now ?? new Date(), timeZone)) {
      throw new SchedulingDomainError(PAST_DAY_MESSAGE);
    }
    const duration = new Date(current.endsAt).getTime() - new Date(current.startsAt).getTime();
    const endsAt = input.endsAt ?? new Date(input.startsAt.getTime() + duration);
    if (endsAt.getTime() <= input.startsAt.getTime()) throw new SchedulingDomainError("La cita debe durar al menos unos minutos");
    if (endsAt.getTime() - input.startsAt.getTime() > 12 * 3600000) throw new SchedulingDomainError("Una cita no puede durar más de 12 horas");
    try {
      return await schedulingRepository.updateAppointment(tenantId, id, {
        startsAt: input.startsAt,
        endsAt,
        ...(input.resourceId ? { resourceId: input.resourceId } : {}),
      });
    } catch (error) {
      if (isOverlapError(error)) throw new SchedulingDomainError(OVERLAP_MESSAGE);
      throw error;
    }
  },

  async setStatus(tenantId: string, id: string, status: AppointmentStatus, reason?: string | null, now = new Date()) {
    const current = await schedulingRepository.getAppointment(tenantId, id);
    if (!current) throw new SchedulingDomainError("Cita no encontrada");
    if (!canTransition(current.status, status)) throw new SchedulingDomainError("Ese cambio de estado no es posible");
    if (status === "COMPLETED" || status === "NO_SHOW") {
      const { tenant } = await schedulingRepository.getAvailabilityInputs(tenantId);
      if (!canCloseOn(status, new Date(current.startsAt), now, resolveTimeZone(tenant?.timezone))) {
        throw new SchedulingDomainError("Esta cita todavía no llega; podrás cerrarla ese día");
      }
    }
    try {
      return await schedulingRepository.updateAppointment(tenantId, id, {
        status,
        cancelledAt: status === "CANCELLED" ? new Date() : null,
        cancelReason: status === "CANCELLED" ? reason?.trim().slice(0, 300) || null : null,
      });
    } catch (error) {
      // Re-activating a cancelled appointment whose slot was taken meanwhile
      if (isOverlapError(error)) throw new SchedulingDomainError(OVERLAP_MESSAGE);
      throw error;
    }
  },
};
