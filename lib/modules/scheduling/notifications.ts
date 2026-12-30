import "server-only";
import { withTenant } from "@/lib/db/rls";
import { accessRepository } from "@/lib/repositories/access.repository";
import { resolveEnabledModules } from "@/lib/access/policy";
import { buildCatalogFullUrl } from "@/lib/config/catalog-url";
import { normalizeWhatsAppPhone } from "@/lib/storefront/core/whatsapp-message";
import { resolveTimeZone } from "@/lib/time/zoned";
import { maskPhone, WhatsAppSendError, type WhatsAppGateway } from "@/lib/modules/whatsapp/gateway";
import { whatsappGatewayFromEnv } from "@/lib/modules/whatsapp/factory";
import { buildConfirmedCalendarEvent, EVENT_RULES, type AppointmentEvent } from "./domain/messages";
import { renderAppointmentMessage, type AppointmentMessageData } from "./domain/message-templates";
import { schedulingRepository } from "./scheduling.repository";

export type NotifyResult = "sent" | "skipped" | "failed";

/**
 * Sends the customer a short WhatsApp message about a booking event.
 * Call it inside `after()` so the booking response never waits on WhatsApp.
 * Never throws: a failed message is recorded in NotificationLog and logged.
 */
export async function notifyAppointmentEvent(
  tenantId: string,
  appointmentId: string,
  event: AppointmentEvent,
  /** Tests only; by default the gateway uses the store's own session */
  gatewayOverride?: WhatsAppGateway | null
): Promise<NotifyResult> {
  try {
    const rule = EVENT_RULES[event];
    const [rows, settings] = await Promise.all([
      accessRepository.findAccessRows(tenantId, null),
      schedulingRepository.getSettings(tenantId),
    ]);
    if (!resolveEnabledModules(rows.overrides).includes("whatsapp")) return "skipped";
    if (!settings[rule.setting]) return "skipped";

    const appt = await withTenant(tenantId, (tx) =>
      tx.appointment.findFirst({
        where: { id: appointmentId, tenantId },
        select: {
          status: true,
          startsAt: true,
          endsAt: true,
          updatedAt: true,
          publicToken: true,
          customer: { select: { name: true, phone: true, whatsappOptIn: true, deletedAt: true } },
          subject: { select: { name: true } },
          items: { select: { name: true }, orderBy: { id: "asc" } },
          tenant: { select: { name: true, slug: true, timezone: true, address: true, city: true, whatsappSession: true } },
        },
      })
    );
    // The status may have changed again before this ran (e.g. confirmed then cancelled)
    if (!appt || appt.status !== rule.status) return "skipped";
    if (!appt.customer.whatsappOptIn || appt.customer.deletedAt) return "skipped";
    // Nothing to announce about an appointment that already happened
    if (appt.startsAt.getTime() < Date.now()) return "skipped";
    const phone = normalizeWhatsAppPhone(appt.customer.phone);
    if (!phone) return "skipped";

    const gateway = gatewayOverride === undefined ? whatsappGatewayFromEnv(appt.tenant.whatsappSession) : gatewayOverride;
    if (!gateway) return "skipped";

    // One message per event and state change; a later re-confirmation sends again
    const dedupeKey = `${event.toLowerCase()}:${appointmentId}:${appt.updatedAt.getTime()}`;
    const claimed = await withTenant(tenantId, async (tx) => {
      const existing = await tx.notificationLog.findUnique({ where: { dedupeKey }, select: { id: true } });
      if (existing) return false;
      await tx.notificationLog.create({
        data: { tenantId, kind: `APPOINTMENT_${event}`, dedupeKey, appointmentId, recipient: phone, status: "PENDING", attempts: 1 },
      });
      return true;
    });
    if (!claimed) return "skipped";

    const data: AppointmentMessageData = {
      storeName: appt.tenant.name,
      storeAddress: [appt.tenant.address, appt.tenant.city].filter(Boolean).join(", ") || null,
      timeZone: resolveTimeZone(appt.tenant.timezone),
      customerName: appt.customer.name,
      subjectName: appt.subject?.name ?? null,
      services: appt.items.map((i) => i.name),
      startsAt: appt.startsAt,
      isPending: appt.status === "PENDING",
      manageUrl: settings.bookingMode === "PUBLIC" ? `${buildCatalogFullUrl(appt.tenant.slug)}/cita/${appt.publicToken}` : null,
    };
    const text = renderAppointmentMessage(event, settings.messageTemplates, data);

    try {
      await gateway.sendText(phone, text);
      await withTenant(tenantId, (tx) =>
        tx.notificationLog.update({ where: { dedupeKey }, data: { status: "SENT", sentAt: new Date() } })
      );
    } catch (error) {
      const retryable = error instanceof WhatsAppSendError ? error.retryable : true;
      await withTenant(tenantId, (tx) =>
        tx.notificationLog.update({
          where: { dedupeKey },
          data: { status: retryable ? "FAILED" : "SKIPPED", error: (error as Error).message.slice(0, 500) },
        })
      );
      console.error(`[whatsapp] ${event} → ${maskPhone(phone)} falló: ${(error as Error).message}`);
      return "failed";
    }

    // After the confirmation text, a calendar event the customer can add as a reminder.
    // It is an extra: if the provider refuses it, the customer already has the confirmation.
    if (event === "CONFIRMED" && gateway.sendEvent) {
      try {
        await gateway.sendEvent(phone, buildConfirmedCalendarEvent({ ...data, endsAt: appt.endsAt }));
      } catch (error) {
        console.warn(`[whatsapp] evento de calendario → ${maskPhone(phone)} falló: ${(error as Error).message}`);
      }
    }
    return "sent";
  } catch (error) {
    console.error(`[whatsapp] ${event} ${appointmentId}:`, error);
    return "failed";
  }
}
