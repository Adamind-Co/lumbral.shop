import { withPlatformAdmin, withTenant } from "@/lib/db/rls";

export type TicketStatus = "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
export type TicketPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";
export type TicketCategory = "TECHNICAL" | "BILLING" | "FEATURE_REQUEST" | "ONBOARDING" | "GENERAL";

export interface SupportTicketRecord {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  tenantId: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  category: string;
  authorName: string | null;
  notes: string | null;
  resolvedAt: Date | null;
  tenant?: {
    id: string;
    name: string;
    slug: string;
  };
}

export const supportTicketRepository = {
  async findByTenantId(tenantId: string, asAdmin = false): Promise<SupportTicketRecord[]> {
    const run = (tx: Parameters<Parameters<typeof withTenant>[1]>[0]) =>
      tx.supportTicket.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        include: {
          tenant: {
            select: { id: true, name: true, slug: true },
          },
        },
      });

    return asAdmin ? withPlatformAdmin(run) : withTenant(tenantId, run);
  },

  async findRecent(limit = 10): Promise<SupportTicketRecord[]> {
    return withPlatformAdmin((tx) =>
      tx.supportTicket.findMany({
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          tenant: {
            select: { id: true, name: true, slug: true },
          },
        },
      })
    );
  },

  async findOpenAndUrgent(limit = 10): Promise<SupportTicketRecord[]> {
    return withPlatformAdmin((tx) =>
      tx.supportTicket.findMany({
        where: {
          status: { in: ["OPEN", "IN_PROGRESS"] },
        },
        take: limit,
        orderBy: [
          { priority: "desc" },
          { createdAt: "desc" },
        ],
        include: {
          tenant: {
            select: { id: true, name: true, slug: true },
          },
        },
      })
    );
  },

  async getStats(): Promise<{
    total: number;
    open: number;
    inProgress: number;
    resolved: number;
    urgent: number;
  }> {
    return withPlatformAdmin(async (tx) => {
      const [total, open, inProgress, resolved, urgent] = await Promise.all([
        tx.supportTicket.count(),
        tx.supportTicket.count({ where: { status: "OPEN" } }),
        tx.supportTicket.count({ where: { status: "IN_PROGRESS" } }),
        tx.supportTicket.count({ where: { status: "RESOLVED" } }),
        tx.supportTicket.count({
          where: {
            priority: "URGENT",
            status: { in: ["OPEN", "IN_PROGRESS"] },
          },
        }),
      ]);

      return { total, open, inProgress, resolved, urgent };
    });
  },

  async create(
    data: {
      tenantId: string;
      title: string;
      description: string;
      priority?: TicketPriority;
      category?: TicketCategory;
      authorName?: string;
      notes?: string;
    },
    asAdmin = false
  ): Promise<SupportTicketRecord> {
    const run = (tx: Parameters<Parameters<typeof withTenant>[1]>[0]) =>
      tx.supportTicket.create({
        data: {
          tenantId: data.tenantId,
          title: data.title.trim(),
          description: data.description.trim(),
          priority: data.priority || "MEDIUM",
          category: data.category || "GENERAL",
          authorName: data.authorName?.trim() || null,
          notes: data.notes?.trim() || null,
          status: "OPEN",
        },
        include: {
          tenant: {
            select: { id: true, name: true, slug: true },
          },
        },
      });

    return asAdmin ? withPlatformAdmin(run) : withTenant(data.tenantId, run);
  },

  async update(
    id: string,
    data: {
      status?: TicketStatus;
      priority?: TicketPriority;
      category?: TicketCategory;
      notes?: string;
      resolvedAt?: Date | null;
    }
  ): Promise<SupportTicketRecord> {
    const resolvedAt =
      data.status === "RESOLVED" || data.status === "CLOSED"
        ? new Date()
        : data.status === "OPEN" || data.status === "IN_PROGRESS"
        ? null
        : undefined;

    return withPlatformAdmin((tx) =>
      tx.supportTicket.update({
        where: { id },
        data: {
          ...data,
          ...(resolvedAt !== undefined ? { resolvedAt } : {}),
        },
        include: {
          tenant: {
            select: { id: true, name: true, slug: true },
          },
        },
      })
    );
  },

  async delete(id: string): Promise<boolean> {
    return withPlatformAdmin(async (tx) => {
      await tx.supportTicket.delete({ where: { id } });
      return true;
    });
  },
};
