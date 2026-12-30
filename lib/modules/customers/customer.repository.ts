import { withTenant } from "@/lib/db/rls";
import { normalizeWhatsAppPhone } from "@/lib/storefront/core/whatsapp-message";
import type { Prisma } from "../../../generated/prisma/client";
import { POLICY_VERSION, type ConsentPurpose, type ConsentSource } from "./domain/consent";
import { sanitizeSubjectAttributes, subjectProfileByKind } from "./domain/subject-profiles";

export class CustomerDomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CustomerDomainError";
  }
}

export interface SubjectDTO {
  id: string;
  kind: string;
  name: string;
  attributes: Record<string, string | number>;
  notes: string | null;
  photoUrl: string | null;
  isActive: boolean;
}

export interface CustomerDTO {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  documentId: string | null;
  notes: string | null;
  tags: string[];
  whatsappOptIn: boolean;
  source: string;
  createdAt: string;
  /** When the customer authorized data processing for appointments; null = not yet */
  dataConsentAt: string | null;
  /** Optional authorization to be told when it is time to come back */
  followUpConsentAt: string | null;
  subjects: SubjectDTO[];
}

export interface CustomerListItem extends CustomerDTO {
  appointmentsCount: number;
  lastAppointmentAt: string | null;
  nextAppointmentAt: string | null;
}

export interface CustomerInput {
  name: string;
  phone: string;
  email?: string | null;
  documentId?: string | null;
  notes?: string | null;
  tags?: string[];
  whatsappOptIn?: boolean;
}

export interface SubjectInput {
  kind?: string;
  name: string;
  attributes?: unknown;
  notes?: string | null;
  photoUrl?: string | null;
}

const SUBJECT_SELECT = {
  id: true,
  kind: true,
  name: true,
  attributesJson: true,
  notes: true,
  photoUrl: true,
  isActive: true,
} as const;

function toSubjectDTO(row: {
  id: string;
  kind: string;
  name: string;
  attributesJson: Prisma.JsonValue | null;
  notes: string | null;
  photoUrl: string | null;
  isActive: boolean;
}): SubjectDTO {
  return {
    id: row.id,
    kind: row.kind,
    name: row.name,
    attributes: sanitizeSubjectAttributes(subjectProfileByKind(row.kind), row.attributesJson),
    notes: row.notes,
    photoUrl: row.photoUrl,
    isActive: row.isActive,
  };
}

/** Normalizes a Colombian/international phone to digits with country code. */
export function normalizeCustomerPhone(raw: string | null | undefined): string {
  const phone = normalizeWhatsAppPhone(raw ?? "");
  if (!phone || phone.length < 10 || phone.length > 15) {
    throw new CustomerDomainError("Escribe un celular válido (ej. 300 123 4567)");
  }
  return phone;
}

function cleanText(value: string | null | undefined, max: number): string | null {
  const v = value?.trim();
  return v ? v.slice(0, max) : null;
}

export function validateCustomerInput(input: CustomerInput) {
  const name = input.name?.trim() ?? "";
  if (name.length < 2 || name.length > 120) {
    throw new CustomerDomainError("El nombre debe tener entre 2 y 120 caracteres");
  }
  const email = cleanText(input.email, 160);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new CustomerDomainError("Correo electrónico inválido");
  }
  return {
    name,
    phone: normalizeCustomerPhone(input.phone),
    email,
    documentId: cleanText(input.documentId, 40),
    notes: cleanText(input.notes, 1000),
    tags: Array.from(new Set((input.tags ?? []).map((t) => t.trim()).filter(Boolean))).slice(0, 12),
    whatsappOptIn: input.whatsappOptIn ?? true,
  };
}

function validateSubjectInput(input: SubjectInput) {
  const name = input.name?.trim() ?? "";
  if (name.length < 1 || name.length > 80) {
    throw new CustomerDomainError("El nombre debe tener entre 1 y 80 caracteres");
  }
  const kind = (input.kind ?? "PET").trim().toUpperCase() || "PET";
  return {
    kind,
    name,
    attributesJson: sanitizeSubjectAttributes(subjectProfileByKind(kind), input.attributes) as Prisma.InputJsonValue,
    notes: cleanText(input.notes, 1000),
    photoUrl: cleanText(input.photoUrl, 600),
  };
}

const CUSTOMER_SELECT = {
  id: true,
  name: true,
  phone: true,
  email: true,
  documentId: true,
  notes: true,
  tags: true,
  whatsappOptIn: true,
  source: true,
  createdAt: true,
  dataConsentAt: true,
  followUpConsentAt: true,
  subjects: { where: { isActive: true }, select: SUBJECT_SELECT, orderBy: { createdAt: "asc" as const } },
} as const;

type CustomerRow = Prisma.CustomerGetPayload<{ select: typeof CUSTOMER_SELECT }>;

function toCustomerDTO(row: CustomerRow): CustomerDTO {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    email: row.email,
    documentId: row.documentId,
    notes: row.notes,
    tags: row.tags,
    whatsappOptIn: row.whatsappOptIn,
    source: row.source,
    createdAt: row.createdAt.toISOString(),
    dataConsentAt: row.dataConsentAt?.toISOString() ?? null,
    followUpConsentAt: row.followUpConsentAt?.toISOString() ?? null,
    subjects: row.subjects.map(toSubjectDTO),
  };
}

export interface ConsentInput {
  purpose: ConsentPurpose;
  granted: boolean;
  text: string;
  source: ConsentSource;
  note?: string | null;
  actorUserId?: string | null;
}

/** Appends the proof and updates the customer's current state. Withdrawing SERVICE withdraws FOLLOW_UP too. */
async function writeConsent(tx: Prisma.TransactionClient, tenantId: string, customerId: string, input: ConsentInput) {
  const row = (purpose: ConsentPurpose) => ({
    tenantId,
    customerId,
    purpose,
    granted: input.granted,
    policyVersion: POLICY_VERSION,
    textSnapshot: input.text,
    source: input.source,
    note: cleanText(input.note, 300),
    actorUserId: input.actorUserId ?? null,
  });
  const at = input.granted ? new Date() : null;
  const withdrawAll = input.purpose === "SERVICE" && !input.granted;
  await tx.consentRecord.createMany({ data: withdrawAll ? [row("SERVICE"), row("FOLLOW_UP")] : [row(input.purpose)] });
  await tx.customer.updateMany({
    where: { id: customerId, tenantId },
    data:
      input.purpose === "SERVICE"
        ? { dataConsentAt: at, dataConsentVersion: at ? POLICY_VERSION : null, ...(withdrawAll ? { followUpConsentAt: null } : {}) }
        : { followUpConsentAt: at },
  });
}

function searchWhere(tenantId: string, query?: string): Prisma.CustomerWhereInput {
  const q = query?.trim();
  const where: Prisma.CustomerWhereInput = { tenantId, deletedAt: null };
  if (!q) return where;
  const digits = q.replace(/\D/g, "");
  where.OR = [
    { name: { contains: q, mode: "insensitive" } },
    { subjects: { some: { name: { contains: q, mode: "insensitive" }, isActive: true } } },
    ...(digits.length >= 3 ? [{ phone: { contains: digits } }] : []),
  ];
  return where;
}

export const customerRepository = {
  /** Quick search for pickers (name, pet name or phone digits). */
  async search(tenantId: string, query: string, limit = 8): Promise<CustomerDTO[]> {
    const rows = await withTenant(tenantId, (tx) =>
      tx.customer.findMany({
        where: searchWhere(tenantId, query),
        select: CUSTOMER_SELECT,
        orderBy: { updatedAt: "desc" },
        take: Math.min(Math.max(limit, 1), 25),
      })
    );
    return rows.map(toCustomerDTO);
  },

  async list(
    tenantId: string,
    opts: { query?: string; take?: number; skip?: number } = {}
  ): Promise<{ items: CustomerListItem[]; total: number }> {
    const now = new Date();
    return withTenant(tenantId, async (tx) => {
      const where = searchWhere(tenantId, opts.query);
      const [rows, total] = await Promise.all([
        tx.customer.findMany({
          where,
          select: {
            ...CUSTOMER_SELECT,
            _count: { select: { appointments: true } },
            appointments: {
              where: { status: { in: ["PENDING", "CONFIRMED", "COMPLETED"] } },
              select: { startsAt: true },
              orderBy: { startsAt: "desc" },
              take: 20,
            },
          },
          orderBy: { name: "asc" },
          take: Math.min(opts.take ?? 50, 200),
          skip: opts.skip ?? 0,
        }),
        tx.customer.count({ where }),
      ]);
      const items = rows.map((row) => {
        const past = row.appointments.find((a) => a.startsAt <= now);
        const upcoming = [...row.appointments].reverse().find((a) => a.startsAt > now);
        return {
          ...toCustomerDTO(row),
          appointmentsCount: row._count.appointments,
          lastAppointmentAt: past?.startsAt.toISOString() ?? null,
          nextAppointmentAt: upcoming?.startsAt.toISOString() ?? null,
        };
      });
      return { items, total };
    });
  },

  async getById(tenantId: string, id: string) {
    return withTenant(tenantId, async (tx) => {
      const row = await tx.customer.findFirst({
        where: { id, tenantId, deletedAt: null },
        select: {
          ...CUSTOMER_SELECT,
          appointments: {
            select: {
              id: true,
              startsAt: true,
              endsAt: true,
              status: true,
              totalPrice: true,
              subject: { select: { name: true } },
              items: { select: { name: true } },
            },
            orderBy: { startsAt: "desc" },
            take: 30,
          },
        },
      });
      if (!row) return null;
      return {
        customer: toCustomerDTO(row),
        appointments: row.appointments.map((a) => ({
          id: a.id,
          startsAt: a.startsAt.toISOString(),
          endsAt: a.endsAt.toISOString(),
          status: a.status,
          totalPrice: Number(a.totalPrice),
          subjectName: a.subject?.name ?? null,
          services: a.items.map((i) => i.name),
        })),
      };
    });
  },

  /** Pass `tx` to save the customer only if the rest of that transaction succeeds. */
  async create(
    tenantId: string,
    input: CustomerInput,
    source = "INTERNAL",
    tx?: Prisma.TransactionClient
  ): Promise<CustomerDTO> {
    const data = validateCustomerInput(input);
    const run = async (tx: Prisma.TransactionClient) => {
      const existing = await tx.customer.findUnique({
        where: { tenantId_phone: { tenantId, phone: data.phone } },
        select: { id: true, deletedAt: true },
      });
      if (existing && !existing.deletedAt) {
        throw new CustomerDomainError("Ya existe un cliente con ese celular");
      }
      const row = existing
        ? await tx.customer.update({
            where: { id: existing.id },
            data: { ...data, deletedAt: null, source },
            select: CUSTOMER_SELECT,
          })
        : await tx.customer.create({ data: { ...data, tenantId, source }, select: CUSTOMER_SELECT });
      return toCustomerDTO(row);
    };
    return tx ? run(tx) : withTenant(tenantId, run);
  },

  async update(tenantId: string, id: string, input: CustomerInput): Promise<CustomerDTO> {
    const data = validateCustomerInput(input);
    return withTenant(tenantId, async (tx) => {
      const clash = await tx.customer.findFirst({
        where: { tenantId, phone: data.phone, NOT: { id } },
        select: { id: true },
      });
      if (clash) throw new CustomerDomainError("Otro cliente ya usa ese celular");
      const { count } = await tx.customer.updateMany({ where: { id, tenantId, deletedAt: null }, data });
      if (count === 0) throw new CustomerDomainError("Cliente no encontrado");
      const row = await tx.customer.findFirstOrThrow({ where: { id, tenantId }, select: CUSTOMER_SELECT });
      return toCustomerDTO(row);
    });
  },

  /** Soft delete keeps appointment history intact. */
  async archive(tenantId: string, id: string): Promise<void> {
    await withTenant(tenantId, (tx) =>
      tx.customer.updateMany({ where: { id, tenantId }, data: { deletedAt: new Date() } })
    );
  },

  async addSubject(
    tenantId: string,
    customerId: string,
    input: SubjectInput,
    tx?: Prisma.TransactionClient
  ): Promise<SubjectDTO> {
    const data = validateSubjectInput(input);
    const run = async (tx: Prisma.TransactionClient) => {
      const owner = await tx.customer.findFirst({
        where: { id: customerId, tenantId, deletedAt: null },
        select: { id: true },
      });
      if (!owner) throw new CustomerDomainError("Cliente no encontrado");
      const row = await tx.customerSubject.create({
        data: { ...data, tenantId, customerId },
        select: SUBJECT_SELECT,
      });
      return toSubjectDTO(row);
    };
    return tx ? run(tx) : withTenant(tenantId, run);
  },

  async updateSubject(tenantId: string, subjectId: string, input: SubjectInput): Promise<SubjectDTO> {
    const data = validateSubjectInput(input);
    return withTenant(tenantId, async (tx) => {
      const { count } = await tx.customerSubject.updateMany({ where: { id: subjectId, tenantId }, data });
      if (count === 0) throw new CustomerDomainError("Ficha no encontrada");
      return toSubjectDTO(
        await tx.customerSubject.findFirstOrThrow({ where: { id: subjectId, tenantId }, select: SUBJECT_SELECT })
      );
    });
  },

  /**
   * Public booking: reuse the customer with that phone (restoring it if archived)
   * without overwriting the store's data, and reuse a pet with the same name.
   */
  async findOrCreateForBooking(
    tenantId: string,
    input: {
      /** Only needed the first time; a known customer keeps the store's name */
      name?: string | null;
      phone: string;
      subjectName?: string | null;
      subjectKind?: string | null;
      /** Texts of the authorizations accepted in this booking */
      consent?: { service?: string | null; followUp?: string | null };
    }
  ): Promise<{ customerId: string; subjectId: string | null }> {
    const phone = normalizeCustomerPhone(input.phone);
    const subjectName = input.subjectName?.trim().slice(0, 80) || null;
    return withTenant(tenantId, async (tx) => {
      let customer = await tx.customer.findUnique({
        where: { tenantId_phone: { tenantId, phone } },
        select: { id: true, deletedAt: true, dataConsentAt: true, followUpConsentAt: true },
      });
      // No authorization, no record: checked here so no caller can skip it
      if (!customer?.dataConsentAt && !input.consent?.service) {
        throw new CustomerDomainError("Para reservar necesitamos tu autorización para tratar tus datos");
      }
      if (!customer) {
        // They chose on the form whether to receive WhatsApp messages
        const data = validateCustomerInput({ name: input.name ?? "", phone, whatsappOptIn: Boolean(input.consent?.followUp) });
        customer = await tx.customer.create({
          data: { ...data, tenantId, source: "PUBLIC_BOOKING" },
          select: { id: true, deletedAt: true, dataConsentAt: true, followUpConsentAt: true },
        });
      } else if (customer.deletedAt) {
        await tx.customer.update({ where: { id: customer.id }, data: { deletedAt: null } });
      }
      if (!customer.dataConsentAt && input.consent?.service) {
        await writeConsent(tx, tenantId, customer.id, { purpose: "SERVICE", granted: true, text: input.consent.service, source: "PUBLIC_BOOKING" });
      }
      if (!customer.followUpConsentAt && input.consent?.followUp) {
        await writeConsent(tx, tenantId, customer.id, { purpose: "FOLLOW_UP", granted: true, text: input.consent.followUp, source: "PUBLIC_BOOKING" });
        await tx.customer.update({ where: { id: customer.id }, data: { whatsappOptIn: true } });
      }
      if (!subjectName) return { customerId: customer.id, subjectId: null };
      const existing = await tx.customerSubject.findFirst({
        where: { tenantId, customerId: customer.id, isActive: true, name: { equals: subjectName, mode: "insensitive" } },
        select: { id: true },
      });
      if (existing) return { customerId: customer.id, subjectId: existing.id };
      const created = await tx.customerSubject.create({
        data: { tenantId, customerId: customer.id, kind: input.subjectKind || "PET", name: subjectName },
        select: { id: true },
      });
      return { customerId: customer.id, subjectId: created.id };
    });
  },

  /**
   * Public booking greeting. Anyone can type a phone number, so names are returned only
   * for customers who authorized it, and never more than first name and pet names.
   */
  async greetByPhone(
    tenantId: string,
    phone: string
  ): Promise<{ status: "NEW" } | { status: "UNCONFIRMED" } | { status: "KNOWN"; firstName: string; subjects: string[]; followUp: boolean; whatsapp: boolean }> {
    const row = await withTenant(tenantId, (tx) =>
      tx.customer.findUnique({
        where: { tenantId_phone: { tenantId, phone: normalizeCustomerPhone(phone) } },
        select: {
          name: true,
          deletedAt: true,
          dataConsentAt: true,
          followUpConsentAt: true,
          whatsappOptIn: true,
          subjects: { where: { isActive: true }, select: { name: true }, orderBy: { createdAt: "asc" }, take: 12 },
        },
      })
    );
    if (!row || row.deletedAt) return { status: "NEW" };
    if (!row.dataConsentAt) return { status: "UNCONFIRMED" };
    return {
      status: "KNOWN",
      firstName: row.name.trim().split(/\s+/)[0],
      subjects: row.subjects.map((s) => s.name),
      followUp: Boolean(row.followUpConsentAt),
      whatsapp: row.whatsappOptIn,
    };
  },

  async recordConsent(tenantId: string, customerId: string, input: ConsentInput): Promise<void> {
    await withTenant(tenantId, async (tx) => {
      const owner = await tx.customer.findFirst({
        where: { id: customerId, tenantId, deletedAt: null },
        select: { dataConsentAt: true },
      });
      if (!owner) throw new CustomerDomainError("Cliente no encontrado");
      if (input.purpose === "FOLLOW_UP" && input.granted && !owner.dataConsentAt) {
        throw new CustomerDomainError("Registra primero la autorización para gestionar sus citas");
      }
      await writeConsent(tx, tenantId, customerId, input);
    });
  },

  async addToWaitlist(
    tenantId: string,
    input: { customerId: string; subjectName: string | null; productId: string; serviceName: string; date: string }
  ): Promise<void> {
    await withTenant(tenantId, async (tx) => {
      const same = await tx.waitlistEntry.count({
        where: { tenantId, customerId: input.customerId, date: input.date, productId: input.productId, status: "WAITING" },
      });
      if (!same) await tx.waitlistEntry.create({ data: { tenantId, ...input } });
    });
  },

  async archiveSubject(tenantId: string, subjectId: string): Promise<void> {
    await withTenant(tenantId, (tx) =>
      tx.customerSubject.updateMany({ where: { id: subjectId, tenantId }, data: { isActive: false } })
    );
  },
};
