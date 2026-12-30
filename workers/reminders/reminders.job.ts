import { resolveEnabledModules } from "@/lib/access/policy";
import { buildCatalogFullUrl } from "@/lib/config/catalog-url";
import { normalizeWhatsAppPhone } from "@/lib/storefront/core/whatsapp-message";
import { getZonedParts, resolveTimeZone } from "@/lib/time/zoned";
import {
  buildBusinessDigestMessage,
  customerReminderKey,
  isCustomerReminderDue,
  REMINDER_LOOKAHEAD_MS,
  digestKey,
  planReminders,
  type ReminderAppointment,
} from "@/lib/modules/scheduling/domain/reminders";
import { parseMessageTemplates, renderAppointmentMessage } from "@/lib/modules/scheduling/domain/message-templates";
import type { BusinessDigestMode, CustomerReminderMode } from "@/lib/modules/scheduling/domain/scheduling.types";
import { maskPhone, WhatsAppSendError, type WhatsAppGateway } from "@/lib/modules/whatsapp/gateway";
import type { AppointmentRow, LoggedMessage, RemindersStore } from "./reminders.store";

/**
 * Hourly reminders job. For every store it sends:
 *  - one reminder per appointment to customers who accepted WhatsApp, 24 h or 2 h
 *    before it (isCustomerReminderDue), and
 *  - one summary to the business (today, tomorrow or the week) at its configured hour.
 *
 * Idempotent: every message has a NotificationLog row keyed by `dedupeKey`, so
 * re-running within the same hour (Railway retry, manual run) never double-sends.
 * Only stores with BOTH the agenda and WhatsApp modules enabled are processed;
 * a superadmin blocking either module stops the messages on the next run.
 */

export const MAX_ATTEMPTS = 3;

export type MessageKind = "CUSTOMER_REMINDER" | "BUSINESS_DIGEST";

export interface JobOptions {
  store: RemindersStore;
  now: Date;
  /** Gateway for a store's WAHA session (null = the platform's). Called once per session. */
  gatewayFor: (session: string | null) => WhatsAppGateway;
  /** Milliseconds to wait between messages (anti-spam pacing). */
  delayMs: () => number;
  /** Process only this tenant (manual runs). */
  tenantId?: string | null;
  /** Send now the digest and the reminders of the next 24 h (manual runs / testing). */
  force?: boolean;
  /** Build and print messages without sending or writing NotificationLog. */
  dryRun?: boolean;
  log?: (line: string) => void;
}

export interface JobSummary {
  tenantsChecked: number;
  tenantsDue: number;
  sent: number;
  skipped: number;
  failed: number;
}

interface Outgoing {
  tenantId: string;
  session: string | null;
  kind: MessageKind;
  dedupeKey: string;
  appointmentId: string | null;
  phone: string;
  text: string;
}

export type ClaimDecision = "send" | "skip";

/** Pure: decide whether a previously logged message should be (re)tried. */
export function claimDecision(existing: LoggedMessage | null, now: Date): ClaimDecision {
  if (!existing) return "send";
  if (existing.status === "SENT" || existing.status === "SKIPPED") return "skip";
  if (existing.attempts >= MAX_ATTEMPTS) return "skip";
  // PENDING means another run is (or was) sending it; retry only if it looks abandoned
  if (existing.status === "PENDING" && now.getTime() - existing.updatedAt.getTime() < 10 * 60_000) return "skip";
  return "send";
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function toReminder(a: AppointmentRow): ReminderAppointment {
  return {
    startsAt: a.startsAt,
    customerName: a.customerName,
    subjectName: a.subjectName,
    services: a.services,
    status: a.status,
  };
}

export async function runRemindersJob(options: JobOptions): Promise<JobSummary> {
  const log = options.log ?? ((line: string) => console.log(line));
  const summary: JobSummary = { tenantsChecked: 0, tenantsDue: 0, sent: 0, skipped: 0, failed: 0 };
  const db = options.store;
  const stores = await db.loadStores(options.tenantId ?? null);
  const queue: Outgoing[] = [];

  for (const store of stores) {
    summary.tenantsChecked += 1;
    const modules = resolveEnabledModules(store.modules);
    if (!modules.includes("scheduling") || !modules.includes("whatsapp")) continue;

    const timeZone = resolveTimeZone(store.timezone);
    const plan = planReminders({
      now: options.now,
      timeZone,
      reminderHour: options.force ? getZonedParts(options.now, timeZone).hour : store.reminderHour,
      businessDigest: store.businessDigest as BusinessDigestMode,
    });
    const queuedBefore = queue.length;
    const manageBase = store.bookingMode === "PUBLIC" ? `${buildCatalogFullUrl(store.slug)}/cita/` : null;

    const mode = store.customerReminder as CustomerReminderMode;
    if (mode !== "NONE") {
      const templates = parseMessageTemplates(store.messageTemplates);
      const storeAddress = [store.address, store.city].filter(Boolean).join(", ") || null;
      const until = new Date(options.now.getTime() + (options.force ? 24 * 60 * 60_000 : REMINDER_LOOKAHEAD_MS));
      const rows = await db.loadAppointments(store.tenantId, options.now, until, true);
      for (const a of rows) {
        const { startsAt, createdAt } = a;
        if (!options.force && !isCustomerReminderDue({ startsAt, createdAt, now: options.now, timeZone, mode })) continue;
        const phone = normalizeWhatsAppPhone(a.customerPhone);
        if (!phone) continue;
        queue.push({
          tenantId: store.tenantId,
          session: store.whatsappSession,
          kind: "CUSTOMER_REMINDER",
          dedupeKey: customerReminderKey(a.id, startsAt),
          appointmentId: a.id,
          phone,
          text: renderAppointmentMessage("REMINDER", templates, {
            ...toReminder(a),
            storeName: store.name,
            storeAddress,
            timeZone,
            isPending: a.status === "PENDING",
            manageUrl: manageBase ? `${manageBase}${a.publicToken}` : null,
          }),
        });
      }
    }

    if (plan.digestWindow) {
      const phone = normalizeWhatsAppPhone(store.digestPhone || store.whatsappNumber || store.phone);
      if (phone) {
        const rows = await db.loadAppointments(store.tenantId, plan.digestWindow.start, plan.digestWindow.end, false);
        queue.push({
          tenantId: store.tenantId,
          session: store.whatsappSession,
          kind: "BUSINESS_DIGEST",
          dedupeKey: digestKey(store.tenantId, plan.localDate),
          appointmentId: null,
          phone,
          text: buildBusinessDigestMessage({
            storeName: store.name,
            timeZone,
            window: plan.digestWindow,
            appointments: rows.map(toReminder),
          }),
        });
      } else {
        log(`[reminders] ${store.slug}: sin número para el resumen, se omite`);
      }
    }
    if (queue.length > queuedBefore) summary.tenantsDue += 1;
  }

  if (queue.length === 0) {
    log(`[reminders] nada que enviar (${summary.tenantsChecked} tiendas revisadas)`);
    return summary;
  }

  // One disconnected session must not stop the stores that use another one
  const gateways = new Map<string | null, WhatsAppGateway>();
  for (const session of new Set(queue.map((m) => m.session))) {
    const gateway = options.gatewayFor(session);
    if (await gateway.isReady()) {
      gateways.set(session, gateway);
      continue;
    }
    // Leave nothing claimed: later runs still send the customer reminders, but the digest
    // is lost unless someone reruns with --force once WAHA is paired again.
    const waiting = queue.filter((m) => m.session === session).length;
    log(`[reminders] ERROR: la sesión ${session ?? "general"} de ${gateway.name} no está conectada; ${waiting} mensajes pendientes`);
    summary.failed += waiting;
  }

  if (options.dryRun) {
    for (const message of queue) await gateways.get(message.session)?.sendText(message.phone, message.text);
    log(`[reminders] modo prueba: ${queue.length} mensajes generados`);
    return summary;
  }

  let first = true;
  for (const message of queue) {
    const gateway = gateways.get(message.session);
    if (!gateway) continue;
    if (!(await db.claim(message, (existing) => claimDecision(existing, options.now) === "send"))) {
      summary.skipped += 1;
      continue;
    }
    if (!first) await sleep(options.delayMs());
    first = false;
    try {
      await gateway.sendText(message.phone, message.text);
      await db.markResult(message.dedupeKey, { ok: true });
      summary.sent += 1;
      log(`[reminders] ✓ ${message.kind} → ${maskPhone(message.phone)}`);
    } catch (error) {
      const retryable = error instanceof WhatsAppSendError ? error.retryable : true;
      await db.markResult(message.dedupeKey, { ok: false, error: (error as Error).message, final: !retryable });
      summary.failed += 1;
      log(`[reminders] ✗ ${message.kind} → ${maskPhone(message.phone)}: ${(error as Error).message}`);
    }
  }

  log(
    `[reminders] listo: ${summary.sent} enviados, ${summary.skipped} ya enviados, ${summary.failed} fallidos ` +
      `(${summary.tenantsDue}/${summary.tenantsChecked} tiendas con mensajes)`
  );
  return summary;
}
