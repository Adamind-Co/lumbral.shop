import { withPlatformAdmin } from "@/lib/db/rls";

export type ProspectStatus =
  | "NEW"
  | "CONTACTED"
  | "DEMO_SCHEDULED"
  | "PILOT"
  | "CONVERTED"
  | "LOST";

export type ProspectPriority = "LOW" | "MEDIUM" | "HIGH";

export interface ProspectRecord {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  businessName: string;
  contactName: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  city: string | null;
  address: string | null;
  businessCategory: string;
  instagramUrl: string | null;
  status: string;
  priority: string;
  source: string | null;
  notes: string | null;
  nextFollowUpAt: Date | null;
  convertedTenantId: string | null;
}

export interface UpsertProspectInput {
  businessName: string;
  contactName?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  city?: string | null;
  address?: string | null;
  businessCategory?: string;
  instagramUrl?: string | null;
  status?: ProspectStatus;
  priority?: ProspectPriority;
  source?: string | null;
  notes?: string | null;
  nextFollowUpAt?: Date | null;
}

export const prospectRepository = {
  async listAll(): Promise<ProspectRecord[]> {
    return withPlatformAdmin((tx) =>
      tx.prospect.findMany({
        orderBy: [{ createdAt: "desc" }],
      })
    );
  },

  async create(data: UpsertProspectInput): Promise<ProspectRecord> {
    const businessName = data.businessName.trim();
    if (!businessName) throw new Error("El nombre del negocio es obligatorio");

    return withPlatformAdmin((tx) =>
      tx.prospect.create({
        data: {
          businessName,
          contactName: data.contactName?.trim() || null,
          phone: data.phone?.trim() || null,
          whatsapp: data.whatsapp?.trim() || null,
          email: data.email?.trim().toLowerCase() || null,
          city: data.city?.trim() || null,
          address: data.address?.trim() || null,
          businessCategory: data.businessCategory || "GENERAL",
          instagramUrl: data.instagramUrl?.trim() || null,
          status: data.status || "NEW",
          priority: data.priority || "MEDIUM",
          source: data.source?.trim() || null,
          notes: data.notes?.trim() || null,
          nextFollowUpAt: data.nextFollowUpAt ?? null,
        },
      })
    );
  },

  async update(
    id: string,
    data: Partial<UpsertProspectInput> & { convertedTenantId?: string | null }
  ): Promise<ProspectRecord> {
    return withPlatformAdmin((tx) =>
      tx.prospect.update({
        where: { id },
        data: {
          ...(data.businessName !== undefined ? { businessName: data.businessName.trim() } : {}),
          ...(data.contactName !== undefined ? { contactName: data.contactName?.trim() || null } : {}),
          ...(data.phone !== undefined ? { phone: data.phone?.trim() || null } : {}),
          ...(data.whatsapp !== undefined ? { whatsapp: data.whatsapp?.trim() || null } : {}),
          ...(data.email !== undefined ? { email: data.email?.trim().toLowerCase() || null } : {}),
          ...(data.city !== undefined ? { city: data.city?.trim() || null } : {}),
          ...(data.address !== undefined ? { address: data.address?.trim() || null } : {}),
          ...(data.businessCategory !== undefined ? { businessCategory: data.businessCategory } : {}),
          ...(data.instagramUrl !== undefined ? { instagramUrl: data.instagramUrl?.trim() || null } : {}),
          ...(data.status !== undefined ? { status: data.status } : {}),
          ...(data.priority !== undefined ? { priority: data.priority } : {}),
          ...(data.source !== undefined ? { source: data.source?.trim() || null } : {}),
          ...(data.notes !== undefined ? { notes: data.notes?.trim() || null } : {}),
          ...(data.nextFollowUpAt !== undefined ? { nextFollowUpAt: data.nextFollowUpAt } : {}),
          ...(data.convertedTenantId !== undefined ? { convertedTenantId: data.convertedTenantId } : {}),
        },
      })
    );
  },

  async delete(id: string): Promise<void> {
    await withPlatformAdmin(async (tx) => {
      await tx.prospect.delete({ where: { id } });
    });
  },
};
