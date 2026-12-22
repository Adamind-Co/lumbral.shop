"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { notifyAppointmentEvent } from "@/lib/modules/scheduling/notifications";
import { checkRateLimit, extractClientIpFromHeaders } from "@/lib/rate-limit";
import { isDateKey, addDays, diffDays } from "@/lib/time/zoned";
import { resolvePublicBooking } from "@/lib/modules/scheduling/public-booking";
import { schedulingService, type ServiceSelection } from "@/lib/modules/scheduling/scheduling.service";
import { SchedulingDomainError, schedulingRepository } from "@/lib/modules/scheduling/scheduling.repository";
import { CustomerDomainError, customerRepository } from "@/lib/modules/customers/customer.repository";
import type { AppointmentStatus } from "@/lib/modules/scheduling/domain/scheduling.types";

type Result<T> = { success: true; data: T } | { success: false; message: string };

async function limit(namespace: string, max: number, windowMs: number): Promise<string | null> {
  const ip = extractClientIpFromHeaders(await headers());
  const res = checkRateLimit({ namespace, key: ip, limit: max, windowMs });
  return res.allowed ? null : `Demasiados intentos. Intenta de nuevo en ${Math.ceil(res.retryAfterSeconds / 60) || 1} min.`;
}

function sanitizeSelections(raw: unknown): ServiceSelection[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 6)
    .filter((s): s is { productId: string; variantId?: string | null } => Boolean(s && typeof s.productId === "string"))
    .map((s) => ({ productId: s.productId.slice(0, 40), variantId: typeof s.variantId === "string" ? s.variantId.slice(0, 40) : null }));
}

function fail(error: unknown, fallback: string): { success: false; message: string } {
  if (error instanceof SchedulingDomainError || error instanceof CustomerDomainError) {
    return { success: false, message: error.message };
  }
  console.error(`[public-booking] ${fallback}`, error);
  return { success: false, message: fallback };
}

export async function getPublicSlotsAction(
  slug: string,
  input: { services: ServiceSelection[]; from: string; to: string; resourceId?: string | null }
): Promise<Result<{ days: { date: string; slots: string[] }[] }>> {
  try {
    const limited = await limit("public-slots", 60, 60_000);
    if (limited) return { success: false, message: limited };
    const ctx = await resolvePublicBooking(String(slug));
    if (!ctx.ok) return { success: false, message: "Este negocio no recibe reservas en línea" };
    if (!isDateKey(input.from) || !isDateKey(input.to) || diffDays(input.from, input.to) > 31) {
      return { success: false, message: "Rango de fechas inválido" };
    }
    const to = diffDays(input.from, input.to) < 0 ? input.from : input.to;
    const result = await schedulingService.getAvailableSlots(ctx.tenant.id, {
      services: sanitizeSelections(input.services),
      from: input.from,
      to: to > addDays(input.from, 31) ? addDays(input.from, 31) : to,
      resourceId: input.resourceId ?? null,
      isPublic: true,
    });
    // Resource ids stay private: the customer only sees times
    return {
      success: true,
      data: { days: result.days.map((d) => ({ date: d.date, slots: d.slots.map((s) => s.startsAt.toISOString()) })) },
    };
  } catch (error) {
    return fail(error, "No se pudo consultar la disponibilidad");
  }
}

export async function createPublicBookingAction(
  slug: string,
  input: {
    services: ServiceSelection[];
    startsAt: string;
    resourceId?: string | null;
    name: string;
    phone: string;
    subjectName?: string | null;
    notes?: string | null;
    /** Honeypot: real people leave it empty */
    website?: string;
  }
): Promise<Result<{ status: AppointmentStatus; startsAt: string; endsAt: string; token: string }>> {
  try {
    if (input.website) return { success: false, message: "No se pudo completar la reserva" };
    const limited = await limit("public-booking", 5, 10 * 60_000);
    if (limited) return { success: false, message: limited };
    const ctx = await resolvePublicBooking(String(slug));
    if (!ctx.ok) return { success: false, message: "Este negocio no recibe reservas en línea" };

    const startsAt = new Date(input.startsAt);
    if (Number.isNaN(startsAt.getTime())) return { success: false, message: "Hora inválida" };

    const { customerId, subjectId } = await customerRepository.findOrCreateForBooking(ctx.tenant.id, {
      name: input.name,
      phone: input.phone,
      subjectName: ctx.subjectProfile ? input.subjectName : null,
      subjectKind: ctx.subjectProfile?.kind ?? null,
    });

    const appointment = await schedulingService.book(ctx.tenant.id, {
      customerId,
      subjectId,
      services: sanitizeSelections(input.services),
      startsAt,
      resourceId: input.resourceId ?? null,
      customerNotes: input.notes ?? null,
      source: "PUBLIC",
    });
    const stored = await schedulingRepository.getPublicToken(ctx.tenant.id, appointment.id);
    revalidatePath("/dashboard/agenda");
    const tenantId = ctx.tenant.id;
    after(() =>
      notifyAppointmentEvent(tenantId, appointment.id, appointment.status === "PENDING" ? "REQUESTED" : "CONFIRMED")
    );
    return {
      success: true,
      data: { status: appointment.status, startsAt: appointment.startsAt, endsAt: appointment.endsAt, token: stored ?? "" },
    };
  } catch (error) {
    return fail(error, "No se pudo completar la reserva");
  }
}

export async function cancelPublicAppointmentAction(slug: string, token: string): Promise<Result<null>> {
  try {
    const limited = await limit("public-cancel", 10, 10 * 60_000);
    if (limited) return { success: false, message: limited };
    const ctx = await resolvePublicBooking(String(slug));
    if (!ctx.ok) return { success: false, message: "No disponible" };
    const appointment = await schedulingRepository.findByPublicToken(ctx.tenant.id, String(token));
    if (!appointment) return { success: false, message: "Cita no encontrada" };
    if (appointment.status !== "PENDING" && appointment.status !== "CONFIRMED") {
      return { success: false, message: "Esta cita ya no se puede cancelar" };
    }
    if (new Date(appointment.startsAt).getTime() <= Date.now()) {
      return { success: false, message: "La cita ya pasó" };
    }
    await schedulingService.setStatus(ctx.tenant.id, appointment.id, "CANCELLED", "Cancelada por el cliente");
    revalidatePath("/dashboard/agenda");
    return { success: true, data: null };
  } catch (error) {
    return fail(error, "No se pudo cancelar la cita");
  }
}
