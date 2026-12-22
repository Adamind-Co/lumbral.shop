import { withPlatformAdmin } from "@/lib/db/rls";
import { resolveEnabledModules } from "@/lib/access/policy";
import { buildCatalogFullUrl } from "@/lib/config/catalog-url";
import { normalizeWhatsAppPhone } from "@/lib/storefront/core/whatsapp-message";
import { getZonedParts, resolveTimeZone } from "@/lib/time/zoned";
import {
  buildBusinessDigestMessage,
  buildCustomerReminderMessage,
  customerReminderKey,
  digestKey,
  planReminders,
  type ReminderAppointment,
} from "@/lib/modules/scheduling/domain/reminders";
import type { BusinessDigestMode, CustomerReminderMode } from "@/lib/modules/scheduling/domain/scheduling.types";
import { maskPhone, WhatsAppSendError, type WhatsAppGateway } from "@/lib/modules/whatsapp/gateway";

/**
 * Hourly reminders job. For every store whose local time is its configured
 * reminder hour it sends:
 *  - one reminder per appointment to customers who accepted WhatsApp, and
 *  - one summary to the business (today, tomorrow or the week).
 *
 * Idempotent: every message has a NotificationLog row keyed by `dedupeKey`, so
 * re-running within the same hour (Railway retry, manual run) never double-sends.
 * Only stores with BOTH the agenda and WhatsApp modules enabled are processed;
 * a superadmin blocking either module stops the messages on the next run.
 */

export const MAX_ATTEMPTS = 3;
const ACTIVE = ["PENDING", "CONFIRMED"];

export interface JobOptions {
  now: Date;
  gateway: WhatsAppGateway;
  /** Milliseconds to wait between messages (anti-spam pacing). */
  delayMs: () => number;
  /** Process only this tenant (manual runs). */
  tenantId?: string | null;
  /** Ignore the configured hour (manual runs / testing). */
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
  kind: "CUSTOMER_REMINDER" | "BUSINESS_DIGEST";
  dedupeKey: string;
  appointmentId: string | null;
  phone: string;
  text: string;
}

export type ClaimDecision = "send" | "skip";

/** Pure: decide whether a previously logged message should be (re)tried. */
export function claimDecision(existing: { status: string; attempts: number; updatedAt: Date } | null, now: Date): ClaimDecision {
  if (!existing) return "send";
  if (existing.status === "SENT" || existing.status === "SKIPPED") return "skip";
  if (existing.attempts >= MAX_ATTEMPTS) return "skip";
  // PENDING means another run is (or was) sending it; retry only if it looks abandoned
  if (existing.status === "PENDING" && now.getTime() - existing.updatedAt.getTime() < 10 * 60_000) return "skip";
  return "send";
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function loadCandidateStores(tenantId: string | null | undefined) {
  return withPlatformAdmin((tx) =>
    tx.schedulingSettings.findMany({
      where: {
        ...(tenantId ? { tenantId } : {}),
        OR: [{ customerReminder: { not: "NONE" } }, { businessDigest: { not: "NONE" } }],
        tenant: { isActive: true },
      },
      select: {
        tenantId: true,
        bookingMode: true,
        customerReminder: true,
        businessDigest: true,
        reminderHour: true,
        digestPhone: true,
        tenant: {
          select: {
            name: true,
            slug: true,
            timezone: true,
            whatsappNumber: true,
            phone: true,
            modules: { select: { moduleKey: true, enabled: true } },
          },
        },
      },
    })
  );
}

async function loadAppointments(tenantId: string, start: Date, end: Date, onlyOptedIn: boolean) {
  return withPlatformAdmin((tx) =>
    tx.appointment.findMany({
      where: {
        tenantId,
        status: { in: ACTIVE },
        startsAt: { gte: start, lt: end },
        ...(onlyOptedIn ? { customer: { whatsappOptIn: true, deletedAt: null } } : {}),
      },
      orderBy: { startsAt: "asc" },
      select: {
        id: true,
        startsAt: true,
        status: true,
        publicToken: true,
        customer: { select: { name: true, phone: true } },
        subject: { select: { name: true } },
        items: { select: { name: true }, orderBy: { id: "asc" } },
      },
    })
  );
}

type AppointmentRow = Awaited<ReturnType<typeof loadAppointments>>[number];

function toReminder(a: AppointmentRow): ReminderAppointment {
  return {
    startsAt: a.startsAt,
    customerName: a.customer.name,
    subjectName: a.subject?.name ?? null,
    services: a.items.map((i) => i.name),
    status: a.status,
  };
}

async function claim(message: Outgoing, now: Date): Promise<boolean> {
  return withPlatformAdmin(async (tx) => {
    const existing = await tx.notificationLog.findUnique({
      where: { dedupeKey: message.dedupeKey },
      select: { status: true, attempts: true, updatedAt: true },
    });
    if (claimDecision(existing, now) === "skip") return false;
    await tx.notificationLog.upsert({
      where: { dedupeKey: message.dedupeKey },
      create: {
        tenantId: message.tenantId,
        kind: message.kind,
        dedupeKey: message.dedupeKey,
        appointmentId: message.appointmentId,
        recipient: message.phone,
        status: "PENDING",
        attempts: 1,
      },
      update: { status: "PENDING", attempts: { increment: 1 }, error: null, recipient: message.phone },
    });
    return true;
  });
}

async function markResult(dedupeKey: string, result: { ok: true } | { ok: false; error: string; final: boolean }) {
  await withPlatformAdmin((tx) =>
    tx.notificationLog.update({
      where: { dedupeKey },
      data: result.ok
        ? { status: "SENT", sentAt: new Date(), error: null }
        : { status: result.final ? "SKIPPED" : "FAILED", error: result.error.slice(0, 500) },
    })
  );
}

export async function runRemindersJob(options: JobOptions): Promise<JobSummary> {
  const log = options.log ?? ((line: string) => console.log(line));
  const summary: JobSummary = { tenantsChecked: 0, tenantsDue: 0, sent: 0, skipped: 0, failed: 0 };
  const stores = await loadCandidateStores(options.tenantId);
  const queue: Outgoing[] = [];

  for (const store of stores) {
    summary.tenantsChecked += 1;
    const modules = resolveEnabledModules(store.tenant.modules);
    if (!modules.includes("scheduling") || !modules.includes("whatsapp")) continue;

    const timeZone = resolveTimeZone(store.tenant.timezone);
    const plan = planReminders({
      now: options.now,
      timeZone,
      reminderHour: options.force ? getZonedParts(options.now, timeZone).hour : store.reminderHour,
      customerReminder: store.customerReminder as CustomerReminderMode,
      businessDigest: store.businessDigest as BusinessDigestMode,
    });
    if (!plan.isReminderHour) continue;
    summary.tenantsDue += 1;
    const manageBase = store.bookingMode === "PUBLIC" ? `${buildCatalogFullUrl(store.tenant.slug)}/cita/` : null;

    if (plan.customerWindow) {
      const rows = await loadAppointments(store.tenantId, plan.customerWindow.start, plan.customerWindow.end, true);
      for (const a of rows) {
        const phone = normalizeWhatsAppPhone(a.customer.phone);
        if (!phone) continue;
        queue.push({
          tenantId: store.tenantId,
          kind: "CUSTOMER_REMINDER",
          dedupeKey: customerReminderKey(a.id, plan.localDate),
          appointmentId: a.id,
          phone,
          text: buildCustomerReminderMessage({
            storeName: store.tenant.name,
            timeZone,
            appointment: toReminder(a),
            manageUrl: manageBase ? `${manageBase}${a.publicToken}` : null,
          }),
        });
      }
    }

    if (plan.digestWindow) {
      const phone = normalizeWhatsAppPhone(store.digestPhone || store.tenant.whatsappNumber || store.tenant.phone);
      if (phone) {
        const rows = await loadAppointments(store.tenantId, plan.digestWindow.start, plan.digestWindow.end, false);
        queue.push({
          tenantId: store.tenantId,
          kind: "BUSINESS_DIGEST",
          dedupeKey: digestKey(store.tenantId, plan.localDate),
          appointmentId: null,
          phone,
          text: buildBusinessDigestMessage({
            storeName: store.tenant.name,
            timeZone,
            window: plan.digestWindow,
            appointments: rows.map(toReminder),
          }),
        });
      } else {
        log(`[reminders] ${store.tenant.slug}: sin número para el resumen, se omite`);
      }
    }
  }

  if (queue.length === 0) {
    log(`[reminders] nada que enviar (${summary.tenantsChecked} tiendas revisadas, ${summary.tenantsDue} en su hora)`);
    return summary;
  }

  if (!(await options.gateway.isReady())) {
    // Leave nothing claimed: the next hourly run is outside the store's hour, so
    // log loudly; the operator can rerun with --force once WAHA is paired again.
    log(`[reminders] ERROR: el gateway ${options.gateway.name} no está conectado; ${queue.length} mensajes pendientes`);
    summary.failed = queue.length;
    return summary;
  }

  if (options.dryRun) {
    for (const message of queue) await options.gateway.sendText(message.phone, message.text);
    log(`[reminders] modo prueba: ${queue.length} mensajes generados`);
    return summary;
  }

  let first = true;
  for (const message of queue) {
    if (!(await claim(message, options.now))) {
      summary.skipped += 1;
      continue;
    }
    if (!first) await sleep(options.delayMs());
    first = false;
    try {
      await options.gateway.sendText(message.phone, message.text);
      await markResult(message.dedupeKey, { ok: true });
      summary.sent += 1;
      log(`[reminders] ✓ ${message.kind} → ${maskPhone(message.phone)}`);
    } catch (error) {
      const retryable = error instanceof WhatsAppSendError ? error.retryable : true;
      await markResult(message.dedupeKey, { ok: false, error: (error as Error).message, final: !retryable });
      summary.failed += 1;
      log(`[reminders] ✗ ${message.kind} → ${maskPhone(message.phone)}: ${(error as Error).message}`);
    }
  }

  log(
    `[reminders] listo: ${summary.sent} enviados, ${summary.skipped} ya enviados, ${summary.failed} fallidos ` +
      `(${summary.tenantsDue}/${summary.tenantsChecked} tiendas en su hora)`
  );
  return summary;
}
