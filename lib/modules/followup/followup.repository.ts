import "server-only";
import { withTenant } from "@/lib/db/rls";
import { resolveSubjectLabel } from "@/lib/modules/scheduling/agenda-data";
import { careDates, type SubjectProfile } from "@/lib/modules/customers/domain/subject-profiles";
import { buildCatalogFullUrl } from "@/lib/config/catalog-url";
import { formatDateKeyLong, resolveTimeZone, toDateKey } from "@/lib/time/zoned";
import {
  bookingAfterContact,
  buildFollowUps,
  followUpMessage,
  needsFollowUpConsent,
  type FollowUpAppointment,
  type FollowUpItem,
  type FollowUpKind,
  type FollowUpMetrics,
  type FollowUpStatus,
} from "./domain/follow-up.rules";

const HISTORY_MS = 730 * 86_400_000;

export class FollowUpError extends Error {}

export interface FollowUpView extends FollowUpItem {
  /** wa.me link with the message ready; null when the store may not write to them */
  whatsappUrl: string | null;
}

export interface FollowUpSettings {
  defaultDays: number;
  inactiveAfterDays: number;
  reviewUrl: string | null;
  services: { productId: string; name: string; days: number | null }[];
}

export interface FollowUpHistoryRow {
  id: string;
  createdAt: string;
  kind: string;
  status: string;
  customerId: string;
  customerName: string;
  subjectName: string | null;
  /** Start of the appointment booked after the contact */
  bookedFor: string | null;
}

export interface FollowUpBoard {
  items: FollowUpView[];
  metrics: FollowUpMetrics;
  history: FollowUpHistoryRow[];
  settings: FollowUpSettings;
  customersWithoutConsent: number;
  profile: SubjectProfile | null;
  timeZone: string;
}

export const followUpRepository = {
  async loadBoard(tenantId: string, now = new Date()): Promise<FollowUpBoard> {
    const since = new Date(now.getTime() - HISTORY_MS);
    const data = await withTenant(tenantId, async (tx) => {
      const tenant = await tx.tenant.findUniqueOrThrow({
        where: { id: tenantId },
        select: { name: true, slug: true, timezone: true, businessCategory: true, landingConfig: { select: { templateId: true } } },
      });
      const settings = await tx.schedulingSettings.findUnique({
        where: { tenantId },
        select: { bookingMode: true, subjectKind: true, followUpDefaultDays: true, inactiveAfterDays: true, reviewUrl: true },
      });
      const customers = await tx.customer.findMany({
        where: { tenantId, deletedAt: null },
        select: {
          id: true,
          name: true,
          phone: true,
          whatsappOptIn: true,
          dataConsentAt: true,
          followUpConsentAt: true,
          subjects: { where: { isActive: true }, select: { id: true, name: true, kind: true, attributesJson: true } },
        },
      });
      const appointments = await tx.appointment.findMany({
        where: { tenantId, startsAt: { gte: since } },
        select: {
          id: true,
          createdAt: true,
          startsAt: true,
          endsAt: true,
          status: true,
          customerId: true,
          subjectId: true,
          resourceId: true,
          cancelledAt: true,
          totalPrice: true,
          items: { select: { productId: true, name: true }, orderBy: { id: "asc" } },
        },
      });
      const actions = await tx.followUpAction.findMany({
        where: { tenantId, createdAt: { gte: since } },
        orderBy: { createdAt: "desc" },
      });
      const waitlist = await tx.waitlistEntry.findMany({ where: { tenantId, status: "WAITING" }, orderBy: { createdAt: "asc" } });
      const services = await tx.product.findMany({
        where: {
          tenantId,
          status: "ACTIVE",
          deletedAt: null,
          OR: [{ productType: "SERVICE" }, { detailsJson: { path: ["isService"], equals: true } }],
        },
        select: { id: true, name: true, serviceProfile: { select: { followUpDays: true } } },
        orderBy: { name: "asc" },
      });
      return { tenant, settings, customers, appointments, actions, waitlist, services };
    });

    const timeZone = resolveTimeZone(data.tenant.timezone);
    const byCustomer = new Map<string, FollowUpAppointment[]>();
    for (const a of data.appointments) {
      const list = byCustomer.get(a.customerId) ?? [];
      list.push({ ...a, totalPrice: Number(a.totalPrice), services: a.items });
      byCustomer.set(a.customerId, list);
    }

    // Time freed by a cancellation after the request, still in the future and not taken again
    const freed = data.appointments.filter(
      (a) =>
        a.status === "CANCELLED" &&
        a.cancelledAt &&
        a.startsAt > now &&
        !data.appointments.some(
          (b) =>
            (b.status === "PENDING" || b.status === "CONFIRMED") &&
            b.resourceId === a.resourceId &&
            b.startsAt < a.endsAt &&
            b.endsAt > a.startsAt
        )
    );

    const settings: FollowUpSettings = {
      defaultDays: data.settings?.followUpDefaultDays ?? 30,
      inactiveAfterDays: data.settings?.inactiveAfterDays ?? 90,
      reviewUrl: data.settings?.reviewUrl ?? null,
      services: data.services.map((s) => ({ productId: s.id, name: s.name, days: s.serviceProfile?.followUpDays ?? null })),
    };

    const today = toDateKey(now, timeZone);
    const { items, metrics } = buildFollowUps({
      now,
      today,
      customers: data.customers.map((c) => ({
        id: c.id,
        name: c.name,
        phone: c.phone,
        whatsappOptIn: c.whatsappOptIn,
        hasDataConsent: Boolean(c.dataConsentAt),
        hasFollowUpConsent: Boolean(c.followUpConsentAt),
        subjects: c.subjects.map((s) => ({ id: s.id, name: s.name, care: careDates(s.kind, s.attributesJson) })),
        appointments: byCustomer.get(c.id) ?? [],
      })),
      actions: data.actions,
      waitlist: data.waitlist.map((w) => ({
        ...w,
        slotFreed: freed.some((a) => a.cancelledAt! > w.createdAt && toDateKey(a.startsAt, timeZone) === w.date),
      })),
      config: {
        defaultDays: settings.defaultDays,
        inactiveAfterDays: settings.inactiveAfterDays,
        serviceDays: new Map(settings.services.filter((s) => s.days !== null).map((s) => [s.productId, s.days as number])),
      },
    });

    const bookingUrl = data.settings?.bookingMode === "PUBLIC" ? `${buildCatalogFullUrl(data.tenant.slug)}/agendar` : null;
    const names = new Map(data.customers.map((c) => [c.id, c.name]));
    return {
      items: items.map((item) => ({
        ...item,
        // The waitlist message says there is room, so wait until a cancellation makes it true
        whatsappUrl: item.blocked || (item.kind === "WAITLIST" && !item.urgent)
          ? null
          : `https://wa.me/${item.phone}?text=${encodeURIComponent(
              followUpMessage(item, {
                storeName: data.tenant.name,
                bookingUrl,
                reviewUrl: settings.reviewUrl,
                dateLabel: item.date ? formatDateKeyLong(item.date) : null,
                careOverdue: Boolean(item.date && item.date < today),
              })
            )}`,
      })),
      metrics,
      history: data.actions
        .filter((a) => a.status === "CONTACTED")
        .slice(0, 30)
        .map((a) => ({
          id: a.id,
          createdAt: a.createdAt.toISOString(),
          kind: a.kind,
          status: a.status,
          customerId: a.customerId,
          customerName: names.get(a.customerId) ?? "Cliente archivado",
          subjectName: a.subjectName,
          bookedFor: bookingAfterContact(a.createdAt, byCustomer.get(a.customerId) ?? [])?.startsAt.toISOString() ?? null,
        })),
      settings,
      customersWithoutConsent: data.customers.filter((c) => !c.dataConsentAt).length,
      profile: resolveSubjectLabel(data.settings?.subjectKind ?? null, data.tenant.businessCategory, data.tenant.landingConfig?.templateId),
      timeZone,
    };
  },

  async recordAction(
    tenantId: string,
    input: {
      key: string;
      kind: FollowUpKind;
      status: FollowUpStatus;
      customerId: string;
      subjectName: string | null;
      snoozeUntil: Date | null;
      actorUserId: string | null;
    }
  ): Promise<void> {
    await withTenant(tenantId, async (tx) => {
      const customer = await tx.customer.findFirst({
        where: { id: input.customerId, tenantId, deletedAt: null },
        select: { dataConsentAt: true, followUpConsentAt: true, whatsappOptIn: true },
      });
      if (!customer) throw new FollowUpError("Cliente no encontrado");
      if (
        input.status === "CONTACTED" &&
        ((!customer.whatsappOptIn && input.kind !== "WAITLIST") || !customer.dataConsentAt || (needsFollowUpConsent(input.kind) && !customer.followUpConsentAt))
      ) {
        throw new FollowUpError("Este cliente no ha autorizado este tipo de mensaje");
      }
      await tx.followUpAction.create({ data: { tenantId, ...input } });
      if (input.kind === "WAITLIST" && input.status !== "SNOOZED") {
        await tx.waitlistEntry.updateMany({
          where: { id: input.key.slice("WAITLIST:".length), tenantId, customerId: input.customerId },
          data: { status: input.status === "CONTACTED" ? "NOTIFIED" : "CLOSED" },
        });
      }
    });
  },

  async saveSettings(tenantId: string, input: FollowUpSettings): Promise<void> {
    await withTenant(tenantId, async (tx) => {
      const data = { followUpDefaultDays: input.defaultDays, inactiveAfterDays: input.inactiveAfterDays, reviewUrl: input.reviewUrl };
      await tx.schedulingSettings.upsert({ where: { tenantId }, create: { tenantId, ...data }, update: data });
      const owned = await tx.product.findMany({
        where: { tenantId, deletedAt: null, id: { in: input.services.map((s) => s.productId) } },
        select: { id: true, serviceProfile: { select: { followUpDays: true } } },
      });
      for (const product of owned) {
        const followUpDays = input.services.find((s) => s.productId === product.id)?.days ?? null;
        if ((product.serviceProfile?.followUpDays ?? null) === followUpDays) continue;
        await tx.serviceProfile.upsert({
          where: { productId: product.id },
          create: { tenantId, productId: product.id, followUpDays },
          update: { followUpDays },
        });
      }
    });
  },
};
