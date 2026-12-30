import { randomBytes } from "crypto";
import { withTenant } from "@/lib/db/rls";
import { SchedulingDomainError } from "./domain/appointment.rules";
import { parseMessageTemplates } from "./domain/message-templates";
import type { Prisma } from "../../../generated/prisma/client";
import {
  ACTIVE_STATUSES,
  DEFAULT_SCHEDULING_SETTINGS,
  type AppointmentStatus,
  type AppointmentView,
  type BlockRange,
  type BusyRange,
  type ResourceSummary,
  type SchedulingSettingsData,
  type ServiceOption,
  type WeeklyWindow,
} from "./domain/scheduling.types";

export { SchedulingDomainError };

type Tx = Prisma.TransactionClient;

export function newPublicToken(): string {
  return randomBytes(18).toString("base64url");
}

const APPOINTMENT_SELECT = {
  id: true,
  startsAt: true,
  endsAt: true,
  status: true,
  source: true,
  resourceId: true,
  customerNotes: true,
  internalNotes: true,
  totalPrice: true,
  customer: { select: { id: true, name: true, phone: true, whatsappOptIn: true } },
  subject: { select: { id: true, name: true, kind: true } },
  items: {
    select: { name: true, durationMin: true, unitPrice: true, quantity: true, productId: true },
    orderBy: { createdAt: "asc" as const },
  },
} as const;

type AppointmentRow = Prisma.AppointmentGetPayload<{ select: typeof APPOINTMENT_SELECT }>;

export function toAppointmentView(row: AppointmentRow): AppointmentView {
  return {
    id: row.id,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    status: row.status as AppointmentStatus,
    source: row.source as AppointmentView["source"],
    resourceId: row.resourceId,
    customer: row.customer,
    subject: row.subject,
    items: row.items.map((i) => ({ ...i, unitPrice: Number(i.unitPrice) })),
    customerNotes: row.customerNotes,
    internalNotes: row.internalNotes,
    totalPrice: Number(row.totalPrice),
  };
}

function toSettings(row: Record<string, unknown> | null): SchedulingSettingsData {
  if (!row) return { ...DEFAULT_SCHEDULING_SETTINGS };
  const pick = <K extends keyof SchedulingSettingsData>(key: K): SchedulingSettingsData[K] =>
    (row[key] ?? DEFAULT_SCHEDULING_SETTINGS[key]) as SchedulingSettingsData[K];
  return {
    bookingMode: pick("bookingMode"),
    publicConfirmation: pick("publicConfirmation"),
    slotStepMin: pick("slotStepMin"),
    minNoticeMinutes: pick("minNoticeMinutes"),
    maxAdvanceDays: pick("maxAdvanceDays"),
    publicNote: (row.publicNote as string | null) ?? null,
    customerReminder: pick("customerReminder"),
    businessDigest: pick("businessDigest"),
    reminderHour: pick("reminderHour"),
    digestPhone: (row.digestPhone as string | null) ?? null,
    notifyOnRequest: pick("notifyOnRequest"),
    notifyOnConfirm: pick("notifyOnConfirm"),
    notifyOnCancel: pick("notifyOnCancel"),
    messageTemplates: parseMessageTemplates(row.messageTemplates),
  };
}

export interface CreateAppointmentRow {
  customerId: string;
  subjectId: string | null;
  resourceId: string;
  startsAt: Date;
  endsAt: Date;
  status: AppointmentStatus;
  source: "INTERNAL" | "PUBLIC";
  customerNotes: string | null;
  internalNotes: string | null;
  totalPrice: number;
  createdByUserId: string | null;
  items: { productId: string | null; variantId: string | null; name: string; durationMin: number; unitPrice: number }[];
}

export type RegisterCustomer = (tx: Tx) => Promise<{ customerId: string; subjectId: string | null }>;

export const schedulingRepository = {
  // ─── Settings ──────────────────────────────────────────────────────────────
  async getSettings(tenantId: string): Promise<SchedulingSettingsData & { subjectKind: string | null }> {
    const row = await withTenant(tenantId, (tx) => tx.schedulingSettings.findUnique({ where: { tenantId } }));
    return { ...toSettings(row as unknown as Record<string, unknown> | null), subjectKind: row?.subjectKind ?? null };
  },

  async saveSettings(tenantId: string, data: SchedulingSettingsData & { subjectKind: string | null }) {
    await withTenant(tenantId, (tx) =>
      tx.schedulingSettings.upsert({ where: { tenantId }, create: { tenantId, ...data }, update: data })
    );
  },

  // ─── Resources ─────────────────────────────────────────────────────────────
  async listResources(tenantId: string, includeInactive = false): Promise<ResourceSummary[]> {
    return withTenant(tenantId, (tx) =>
      tx.resource.findMany({
        where: { tenantId, ...(includeInactive ? {} : { isActive: true }) },
        select: { id: true, name: true, kind: true, color: true, isActive: true, sortOrder: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      })
    );
  },

  /** Every store needs one resource; create "Agenda principal" on first use. */
  async ensureDefaultResource(tenantId: string): Promise<ResourceSummary[]> {
    return withTenant(tenantId, async (tx) => {
      const count = await tx.resource.count({ where: { tenantId } });
      if (count === 0) {
        await tx.resource.create({ data: { tenantId, name: "Agenda principal", kind: "STAFF", color: "#4F46E5" } });
      }
      return tx.resource.findMany({
        where: { tenantId, isActive: true },
        select: { id: true, name: true, kind: true, color: true, isActive: true, sortOrder: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      });
    });
  },

  async saveResource(
    tenantId: string,
    input: { id?: string; name: string; kind: string; color: string; isActive: boolean; sortOrder: number }
  ): Promise<ResourceSummary> {
    return withTenant(tenantId, async (tx) => {
      const data = {
        name: input.name,
        kind: input.kind,
        color: input.color,
        isActive: input.isActive,
        sortOrder: input.sortOrder,
      };
      if (input.id) {
        if (!input.isActive) {
          const activeCount = await tx.resource.count({ where: { tenantId, isActive: true, NOT: { id: input.id } } });
          if (activeCount === 0) throw new SchedulingDomainError("Debe quedar al menos un profesional o espacio activo");
        }
        const { count } = await tx.resource.updateMany({ where: { id: input.id, tenantId }, data });
        if (count === 0) throw new SchedulingDomainError("Recurso no encontrado");
        return tx.resource.findFirstOrThrow({
          where: { id: input.id, tenantId },
          select: { id: true, name: true, kind: true, color: true, isActive: true, sortOrder: true },
        });
      }
      return tx.resource.create({
        data: { ...data, tenantId },
        select: { id: true, name: true, kind: true, color: true, isActive: true, sortOrder: true },
      });
    });
  },

  // ─── Availability ──────────────────────────────────────────────────────────
  async getAvailabilityInputs(tenantId: string) {
    return withTenant(tenantId, async (tx) => {
      const [rules, hours, tenant] = await Promise.all([
        tx.availabilityRule.findMany({
          where: { tenantId },
          select: { resourceId: true, dayOfWeek: true, startTime: true, endTime: true },
        }),
        tx.businessHour.findMany({
          where: { tenantId },
          select: { dayOfWeek: true, openTime: true, closeTime: true },
        }),
        tx.tenant.findUnique({
          where: { id: tenantId },
          select: {
            timezone: true,
            name: true,
            slug: true,
            businessCategory: true,
            whatsappNumber: true,
            address: true,
            city: true,
            landingConfig: { select: { templateId: true } },
          },
        }),
      ]);
      const storeRules: WeeklyWindow[] = [];
      const byResource = new Map<string, WeeklyWindow[]>();
      for (const r of rules) {
        const w = { dayOfWeek: r.dayOfWeek, startTime: r.startTime, endTime: r.endTime };
        if (r.resourceId) byResource.set(r.resourceId, [...(byResource.get(r.resourceId) ?? []), w]);
        else storeRules.push(w);
      }
      const businessHours: WeeklyWindow[] = hours
        .filter((h) => /^\d{2}:\d{2}$/.test(h.openTime) && /^\d{2}:\d{2}$/.test(h.closeTime) && h.closeTime > h.openTime)
        .map((h) => ({ dayOfWeek: h.dayOfWeek, startTime: h.openTime, endTime: h.closeTime }));
      return { storeRules, byResource, businessHours, tenant };
    });
  },

  async replaceRules(tenantId: string, resourceId: string | null, windows: WeeklyWindow[]) {
    await withTenant(tenantId, async (tx) => {
      if (resourceId) {
        const owned = await tx.resource.count({ where: { id: resourceId, tenantId } });
        if (!owned) throw new SchedulingDomainError("Recurso no encontrado");
      }
      await tx.availabilityRule.deleteMany({ where: { tenantId, resourceId } });
      if (windows.length) {
        await tx.availabilityRule.createMany({
          data: windows.map((w) => ({ tenantId, resourceId, ...w })),
        });
      }
    });
  },

  async listBlocks(tenantId: string, range?: { start: Date; end: Date }) {
    return withTenant(tenantId, (tx) =>
      tx.availabilityBlock.findMany({
        where: {
          tenantId,
          ...(range ? { startsAt: { lt: range.end }, endsAt: { gt: range.start } } : { endsAt: { gt: new Date() } }),
        },
        select: { id: true, resourceId: true, startsAt: true, endsAt: true, reason: true },
        orderBy: { startsAt: "asc" },
      })
    );
  },

  async createBlock(tenantId: string, input: { resourceId: string | null; startsAt: Date; endsAt: Date; reason: string | null }) {
    return withTenant(tenantId, async (tx) => {
      if (input.resourceId) {
        const owned = await tx.resource.count({ where: { id: input.resourceId, tenantId } });
        if (!owned) throw new SchedulingDomainError("Recurso no encontrado");
      }
      return tx.availabilityBlock.create({
        data: { tenantId, ...input },
        select: { id: true, resourceId: true, startsAt: true, endsAt: true, reason: true },
      });
    });
  },

  async deleteBlock(tenantId: string, id: string) {
    await withTenant(tenantId, (tx) => tx.availabilityBlock.deleteMany({ where: { id, tenantId } }));
  },

  // ─── Services ──────────────────────────────────────────────────────────────
  /** Active products of type SERVICE (or flagged as service in the catalog) with their scheduling profile. */
  async listServices(tenantId: string): Promise<ServiceOption[]> {
    const rows = await withTenant(tenantId, (tx) =>
      tx.product.findMany({
        where: {
          tenantId,
          status: "ACTIVE",
          deletedAt: null,
          OR: [{ productType: "SERVICE" }, { detailsJson: { path: ["isService"], equals: true } }],
        },
        select: {
          id: true,
          name: true,
          basePrice: true,
          imageUrl: true,
          serviceProfile: true,
          variants: {
            where: { isActive: true },
            select: { id: true, title: true, price: true },
            orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
          },
        },
        orderBy: { name: "asc" },
      })
    );
    return rows.map((p) => {
      const profile = p.serviceProfile;
      const variantDurations: Record<string, number> = {};
      const raw = profile?.variantDurationsJson;
      if (raw && typeof raw === "object" && !Array.isArray(raw)) {
        for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
          const n = Number(v);
          if (Number.isInteger(n) && n > 0) variantDurations[k] = n;
        }
      }
      return {
        productId: p.id,
        name: p.name,
        price: Number(p.basePrice),
        durationMin: profile?.durationMin ?? 60,
        bufferAfterMin: profile?.bufferAfterMin ?? 0,
        bookableOnline: profile?.bookableOnline ?? true,
        resourceIds: profile?.resourceIds ?? [],
        variantDurations,
        variants: p.variants.length > 1
          ? p.variants.map((v) => ({ id: v.id, name: v.title, price: v.price === null ? Number(p.basePrice) : Number(v.price) }))
          : [],
        imageUrl: p.imageUrl,
      };
    });
  },

  async saveServiceProfile(
    tenantId: string,
    productId: string,
    data: { durationMin: number; bufferAfterMin: number; bookableOnline: boolean; resourceIds: string[]; variantDurations: Record<string, number> }
  ) {
    await withTenant(tenantId, async (tx) => {
      const product = await tx.product.findFirst({ where: { id: productId, tenantId, deletedAt: null }, select: { id: true } });
      if (!product) throw new SchedulingDomainError("Servicio no encontrado");
      const validResources = data.resourceIds.length
        ? (await tx.resource.findMany({ where: { tenantId, id: { in: data.resourceIds } }, select: { id: true } })).map((r) => r.id)
        : [];
      const payload = {
        durationMin: data.durationMin,
        bufferAfterMin: data.bufferAfterMin,
        bookableOnline: data.bookableOnline,
        resourceIds: validResources,
        variantDurationsJson: data.variantDurations as Prisma.InputJsonValue,
      };
      await tx.serviceProfile.upsert({
        where: { productId },
        create: { tenantId, productId, ...payload },
        update: payload,
      });
    });
  },

  // ─── Appointments ──────────────────────────────────────────────────────────
  async listAppointments(
    tenantId: string,
    range: { start: Date; end: Date },
    opts: { includeCancelled?: boolean } = {}
  ): Promise<AppointmentView[]> {
    const rows = await withTenant(tenantId, (tx) =>
      tx.appointment.findMany({
        where: {
          tenantId,
          startsAt: { lt: range.end },
          endsAt: { gt: range.start },
          ...(opts.includeCancelled ? {} : { status: { not: "CANCELLED" } }),
        },
        select: APPOINTMENT_SELECT,
        orderBy: { startsAt: "asc" },
      })
    );
    return rows.map(toAppointmentView);
  },

  /** Upcoming requests waiting for the store's approval, soonest first. */
  async listUpcomingPending(tenantId: string, now: Date, take = 50): Promise<AppointmentView[]> {
    const rows = await withTenant(tenantId, (tx) =>
      tx.appointment.findMany({
        where: { tenantId, status: "PENDING", endsAt: { gt: now } },
        select: APPOINTMENT_SELECT,
        orderBy: { startsAt: "asc" },
        take,
      })
    );
    return rows.map(toAppointmentView);
  },

  async getAppointment(tenantId: string, id: string): Promise<AppointmentView | null> {
    const row = await withTenant(tenantId, (tx) =>
      tx.appointment.findFirst({ where: { id, tenantId }, select: APPOINTMENT_SELECT })
    );
    return row ? toAppointmentView(row) : null;
  },

  async busyAndBlocks(
    tenantId: string,
    range: { start: Date; end: Date },
    excludeAppointmentId?: string
  ): Promise<{ busy: BusyRange[]; blocks: BlockRange[] }> {
    return withTenant(tenantId, async (tx) => {
      const [appointments, blocks] = await Promise.all([
        tx.appointment.findMany({
          where: {
            tenantId,
            status: { in: [...ACTIVE_STATUSES] },
            startsAt: { lt: range.end },
            endsAt: { gt: range.start },
            ...(excludeAppointmentId ? { NOT: { id: excludeAppointmentId } } : {}),
          },
          select: { resourceId: true, startsAt: true, endsAt: true },
        }),
        tx.availabilityBlock.findMany({
          where: { tenantId, startsAt: { lt: range.end }, endsAt: { gt: range.start } },
          select: { resourceId: true, startsAt: true, endsAt: true },
        }),
      ]);
      return { busy: appointments, blocks };
    });
  },

  /** Inserts the appointment; the DB exclusion constraint rejects overlaps atomically. */
  async createAppointment(tenantId: string, data: CreateAppointmentRow, tx?: Tx): Promise<AppointmentView> {
    const run = async (client: Tx) => {
      const [customer, resource, subject] = await Promise.all([
        client.customer.count({ where: { id: data.customerId, tenantId, deletedAt: null } }),
        client.resource.count({ where: { id: data.resourceId, tenantId, isActive: true } }),
        data.subjectId
          ? client.customerSubject.count({ where: { id: data.subjectId, tenantId, customerId: data.customerId } })
          : Promise.resolve(1),
      ]);
      if (!customer) throw new SchedulingDomainError("Cliente no encontrado");
      if (!resource) throw new SchedulingDomainError("Profesional o espacio no disponible");
      if (!subject) throw new SchedulingDomainError("La mascota no pertenece a este cliente");

      const row = await client.appointment.create({
        data: {
          tenantId,
          customerId: data.customerId,
          subjectId: data.subjectId,
          resourceId: data.resourceId,
          startsAt: data.startsAt,
          endsAt: data.endsAt,
          status: data.status,
          source: data.source,
          customerNotes: data.customerNotes,
          internalNotes: data.internalNotes,
          totalPrice: data.totalPrice,
          createdByUserId: data.createdByUserId,
          publicToken: newPublicToken(),
          items: {
            create: data.items.map((i) => ({ ...i, tenantId, quantity: 1 })),
          },
        },
        select: APPOINTMENT_SELECT,
      });
      return toAppointmentView(row);
    };
    return tx ? run(tx) : withTenant(tenantId, run);
  },

  /** Registers the customer and books in one transaction: if the slot is taken, neither is saved. */
  async createAppointmentWithCustomer(
    tenantId: string,
    data: Omit<CreateAppointmentRow, "customerId" | "subjectId">,
    register: RegisterCustomer
  ): Promise<AppointmentView> {
    return withTenant(tenantId, async (tx) =>
      schedulingRepository.createAppointment(tenantId, { ...data, ...(await register(tx)) }, tx)
    );
  },

  async updateAppointment(
    tenantId: string,
    id: string,
    data: Partial<{
      startsAt: Date;
      endsAt: Date;
      resourceId: string;
      status: AppointmentStatus;
      internalNotes: string | null;
      customerNotes: string | null;
      cancelledAt: Date | null;
      cancelReason: string | null;
    }>
  ): Promise<AppointmentView> {
    return withTenant(tenantId, async (tx) => {
      if (data.resourceId) {
        const ok = await tx.resource.count({ where: { id: data.resourceId, tenantId, isActive: true } });
        if (!ok) throw new SchedulingDomainError("Profesional o espacio no disponible");
      }
      const { count } = await tx.appointment.updateMany({ where: { id, tenantId }, data });
      if (count === 0) throw new SchedulingDomainError("Cita no encontrada");
      return toAppointmentView(await tx.appointment.findFirstOrThrow({ where: { id, tenantId }, select: APPOINTMENT_SELECT }));
    });
  },

  async getPublicToken(tenantId: string, id: string): Promise<string | null> {
    const row = await withTenant(tenantId, (tx) =>
      tx.appointment.findFirst({ where: { id, tenantId }, select: { publicToken: true } })
    );
    return row?.publicToken ?? null;
  },

  /** Public manage link lookup; tokens are unguessable (144 bits). */
  async findByPublicToken(tenantId: string, token: string) {
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null;
    const row = await withTenant(tenantId, (tx) =>
      tx.appointment.findFirst({ where: { tenantId, publicToken: token }, select: APPOINTMENT_SELECT })
    );
    return row ? toAppointmentView(row) : null;
  },

  async getCancelledAt(tenantId: string, id: string): Promise<Date | null> {
    const row = await withTenant(tenantId, (tx) =>
      tx.appointment.findFirst({ where: { id, tenantId }, select: { cancelledAt: true } })
    );
    return row?.cancelledAt ?? null;
  },

  /** The customer was already told about a cancellation made at `since`. */
  async wasCancellationAnnounced(tenantId: string, id: string, since: Date): Promise<boolean> {
    const count = await withTenant(tenantId, (tx) =>
      tx.notificationLog.count({
        where: {
          tenantId,
          appointmentId: id,
          kind: "APPOINTMENT_CANCELLED",
          status: { in: ["PENDING", "SENT"] },
          createdAt: { gte: since },
        },
      })
    );
    return count > 0;
  },

  async getAppointmentStatus(tenantId: string, id: string): Promise<AppointmentStatus | null> {
    const row = await withTenant(tenantId, (tx) =>
      tx.appointment.findFirst({ where: { id, tenantId }, select: { status: true } })
    );
    return (row?.status as AppointmentStatus) ?? null;
  },
};
