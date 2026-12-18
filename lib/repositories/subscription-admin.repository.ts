import { withPlatformAdmin } from "@/lib/db/rls";
import { addDaysToDate } from "@/lib/subscription-utils";
import type { PlanKey, StaffRole } from "@/lib/types";

export interface TenantUserSummary {
  id: string;
  email: string;
  name: string;
  role: StaffRole;
  isBlocked: boolean;
  blockedAt: Date | null;
  blockedReason: string | null;
  lastLoginAt: Date | null;
  createdAt: Date;
}

export interface TenantAdminSummary {
  id: string;
  name: string;
  slug: string;
  businessCategory: string;
  phone: string | null;
  address: string | null;
  city: string | null;
  isActive: boolean;
  createdAt: Date;
  onboarding: boolean;
  allowTakeout: boolean;
  allowDelivery: boolean;
  allowWhatsAppOrdering: boolean;
  whatsappNumber: string | null;
  templateId: string;
  productsCount: number;
  usersCount: number;
  subscription: {
    id: string;
    status: string;
    customPriceCop: number | null;
    currentPeriodStart: Date | null;
    currentPeriodEnd: Date | null;
    plan: {
      id: string;
      key: PlanKey;
      label: string;
      priceMonthly: number;
      defaultDays: number;
    };
    billingEvents: Array<{
      id: string;
      createdAt: Date;
      type: string;
      amount: number | null;
      currency: string;
      fromPlanKey: string | null;
      toPlanKey: string | null;
      note: string | null;
      metadata: string | null;
    }>;
  } | null;
  ownerUser: {
    id: string;
    email: string;
    name: string;
    role: StaffRole;
    isBlocked: boolean;
    lastLoginAt: Date | null;
  } | null;
  users: TenantUserSummary[];
  supportTickets: Array<{
    id: string;
    tenantId: string;
    createdAt: Date;
    updatedAt: Date;
    title: string;
    description: string;
    status: string;
    priority: string;
    category: string;
    authorName: string | null;
    notes: string | null;
    resolvedAt: Date | null;
  }>;
}

export const subscriptionAdminRepository = {
  /**
   * List all tenants with subscriptions, users, product counts, and support tickets.
   */
  async listAllTenants(): Promise<TenantAdminSummary[]> {
    const tenants = await withPlatformAdmin((tx) =>
      tx.tenant.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          landingConfig: {
            select: { templateId: true },
          },
          subscription: {
            include: {
              plan: true,
              billingEvents: {
                orderBy: { createdAt: "desc" },
                take: 8,
              },
            },
          },
          users: {
            orderBy: { createdAt: "asc" },
            select: {
              id: true,
              email: true,
              name: true,
              role: true,
              isBlocked: true,
              blockedAt: true,
              blockedReason: true,
              lastLoginAt: true,
              createdAt: true,
            },
          },
          supportTickets: {
            orderBy: { createdAt: "desc" },
            take: 10,
          },
          catalogs: {
            select: {
              categories: {
                select: {
                  _count: { select: { catalogItems: true } },
                },
              },
            },
          },
        },
      })
    );

    return tenants.map((t) => {
      let productsCount = 0;
      t.catalogs.forEach((c) => {
        c.categories.forEach((cat) => {
          productsCount += cat._count.catalogItems;
        });
      });

      const mappedUsers: TenantUserSummary[] = t.users.map((u) => ({
        id: u.id,
        email: u.email,
        name: u.name,
        role: (u.role === "SUPERADMIN" ? "SUPERADMIN" : "OWNER") as StaffRole,
        isBlocked: u.isBlocked,
        blockedAt: u.blockedAt,
        blockedReason: u.blockedReason,
        lastLoginAt: u.lastLoginAt,
        createdAt: u.createdAt,
      }));

      const primaryOwner =
        mappedUsers.find((u) => u.role === "OWNER") ?? mappedUsers[0] ?? null;

      return {
        id: t.id,
        name: t.name,
        slug: t.slug,
        businessCategory: t.businessCategory,
        phone: t.phone,
        address: t.address,
        city: t.city,
        isActive: t.isActive,
        createdAt: t.createdAt,
        onboarding: t.onboarding,
        allowTakeout: t.allowTakeout,
        allowDelivery: t.allowDelivery,
        allowWhatsAppOrdering: t.allowWhatsAppOrdering,
        whatsappNumber: t.whatsappNumber,
        templateId: t.landingConfig?.templateId ?? "editorial-clean",
        productsCount,
        usersCount: mappedUsers.length,
        subscription: t.subscription
          ? {
              id: t.subscription.id,
              status: t.subscription.status,
              customPriceCop: t.subscription.customPriceCop ?? null,
              currentPeriodStart: t.subscription.currentPeriodStart,
              currentPeriodEnd: t.subscription.currentPeriodEnd,
              plan: {
                id: t.subscription.plan.id,
                key: (t.subscription.plan.key === "DEMO" ? "DEMO" : "EMPRENDEDOR") as PlanKey,
                label: t.subscription.plan.label,
                priceMonthly: t.subscription.plan.priceMonthly,
                defaultDays: t.subscription.plan.defaultDays,
              },
              billingEvents: t.subscription.billingEvents.map((be) => ({
                id: be.id,
                createdAt: be.createdAt,
                type: be.type,
                amount: be.amount,
                currency: be.currency,
                fromPlanKey: be.fromPlanKey,
                toPlanKey: be.toPlanKey,
                note: be.note,
                metadata: be.metadata,
              })),
            }
          : null,
        ownerUser: primaryOwner
          ? {
              id: primaryOwner.id,
              email: primaryOwner.email,
              name: primaryOwner.name,
              role: primaryOwner.role,
              isBlocked: primaryOwner.isBlocked,
              lastLoginAt: primaryOwner.lastLoginAt,
            }
          : null,
        users: mappedUsers,
        supportTickets: t.supportTickets.map((st) => ({
          id: st.id,
          tenantId: st.tenantId,
          createdAt: st.createdAt,
          updatedAt: st.updatedAt,
          title: st.title,
          description: st.description,
          status: st.status,
          priority: st.priority,
          category: st.category,
          authorName: st.authorName,
          notes: st.notes,
          resolvedAt: st.resolvedAt,
        })),
      };
    });
  },

  /**
   * Convert a Demo client to the paid Plan Emprendedor for X days.
   */
  async convertDemoToPaid(params: {
    tenantId: string;
    days: number;
    amountCop: number;
    customPriceCop?: number | null;
    stackRemainingDays?: boolean;
    note?: string;
    actor?: string;
  }) {
    const days = Math.max(1, Math.round(params.days));
    const amount = Math.max(0, Math.round(params.amountCop));
    const normalizedCustomPrice =
      params.customPriceCop === undefined
        ? undefined
        : params.customPriceCop === null
          ? null
          : Number.isFinite(params.customPriceCop) && params.customPriceCop >= 0
            ? Math.round(params.customPriceCop)
            : null;

    return withPlatformAdmin(async (tx) => {
      const paidPlan = await tx.plan.findUnique({ where: { key: "EMPRENDEDOR" } });
      if (!paidPlan) throw new Error("No existe el plan EMPRENDEDOR en la base de datos");

      const sub = await tx.subscription.findUnique({
        where: { tenantId: params.tenantId },
        include: { plan: true },
      });
      if (!sub) throw new Error("Suscripción no encontrada");

      const now = new Date();
      const shouldStack =
        Boolean(params.stackRemainingDays) &&
        sub.currentPeriodEnd &&
        sub.currentPeriodEnd > now;
      const baseEnd = shouldStack ? sub.currentPeriodEnd! : now;
      const nextEnd = addDaysToDate(baseEnd, days);

      await tx.tenant.update({
        where: { id: params.tenantId },
        data: { isActive: true },
      });

      const updatedSub = await tx.subscription.update({
        where: { id: sub.id },
        data: {
          planId: paidPlan.id,
          status: "ACTIVE",
          ...(normalizedCustomPrice !== undefined ? { customPriceCop: normalizedCustomPrice } : {}),
          currentPeriodStart: now,
          currentPeriodEnd: nextEnd,
        },
      });

      const event = await tx.billingEvent.create({
        data: {
          subscriptionId: sub.id,
          type: "DEMO_CONVERTED",
          fromPlanKey: sub.plan.key,
          toPlanKey: "EMPRENDEDOR",
          amount,
          currency: "COP",
          note:
            params.note?.trim() ||
            `Conversión de Demo a Plan Emprendedor (${days} días)`,
          metadata: JSON.stringify({
            action: "DEMO_CONVERTED",
            daysAdded: days,
            customPriceCop: normalizedCustomPrice ?? sub.customPriceCop ?? null,
            stackedRemainingDemo: Boolean(shouldStack),
            newEnd: nextEnd.toISOString(),
            actor: params.actor || "admin",
          }),
        },
      });

      return { updatedSub, event };
    });
  },

  /**
   * Extend a Demo or Plan Emprendedor subscription by X days or to an explicit end date.
   */
  async extendSubscription(params: {
    subscriptionId: string;
    daysToAdd: number;
    newEndDate?: Date;
    note?: string;
    amount?: number;
    customPriceCop?: number | null;
    actor?: string;
  }) {
    const normalizedCustomPrice =
      params.customPriceCop === undefined
        ? undefined
        : params.customPriceCop === null
          ? null
          : Number.isFinite(params.customPriceCop) && params.customPriceCop >= 0
            ? Math.round(params.customPriceCop)
            : null;

    return withPlatformAdmin(async (tx) => {
      const sub = await tx.subscription.findUnique({
        where: { id: params.subscriptionId },
        include: { plan: true },
      });
      if (!sub) throw new Error("Suscripción no encontrada");

      const now = new Date();
      let calculatedEnd: Date;

      if (params.newEndDate) {
        calculatedEnd = new Date(params.newEndDate);
      } else {
        const baseDate =
          sub.currentPeriodEnd && sub.currentPeriodEnd > now ? sub.currentPeriodEnd : now;
        calculatedEnd = addDaysToDate(baseDate, Math.max(1, Math.round(params.daysToAdd)));
      }

      const isDemo = sub.plan.key === "DEMO";
      const nextStatus = isDemo ? "TRIAL" : "ACTIVE";
      const effectiveStart = sub.currentPeriodStart || now;

      await tx.tenant.update({
        where: { id: sub.tenantId },
        data: { isActive: true },
      });

      const updatedSub = await tx.subscription.update({
        where: { id: params.subscriptionId },
        data: {
          currentPeriodStart: effectiveStart,
          currentPeriodEnd: calculatedEnd,
          status: nextStatus,
          ...(!isDemo && normalizedCustomPrice !== undefined
            ? { customPriceCop: normalizedCustomPrice }
            : {}),
        },
      });

      const event = await tx.billingEvent.create({
        data: {
          subscriptionId: params.subscriptionId,
          type: isDemo ? "DEMO_EXTENDED" : "SUBSCRIPTION_RENEWED",
          amount:
            !isDemo && typeof params.amount === "number"
              ? Math.max(0, Math.round(params.amount))
              : null,
          currency: "COP",
          note:
            params.note?.trim() ||
            (isDemo
              ? `Demo extendido +${params.daysToAdd} días`
              : `Renovación de Plan Emprendedor (+${params.daysToAdd} días)`),
          metadata: JSON.stringify({
            action: isDemo ? "DEMO_EXTENDED" : "MANUAL_EXTENSION",
            daysAdded: params.daysToAdd,
            customPriceCop: !isDemo ? (normalizedCustomPrice ?? sub.customPriceCop ?? null) : null,
            previousEnd: sub.currentPeriodEnd?.toISOString() || null,
            newEnd: calculatedEnd.toISOString(),
            actor: params.actor || "admin",
          }),
        },
      });

      return { updatedSub, event };
    });
  },

  /**
   * Explicitly update subscription plan, start/end dates, and status.
   */
  async updateSubscriptionDates(params: {
    subscriptionId: string;
    planKey?: PlanKey;
    startDate: Date | null;
    endDate: Date | null;
    status: string;
    customPriceCop?: number | null;
    note?: string;
    actor?: string;
  }) {
    const normalizedCustomPrice =
      params.customPriceCop === undefined
        ? undefined
        : params.customPriceCop === null
          ? null
          : Number.isFinite(params.customPriceCop) && params.customPriceCop >= 0
            ? Math.round(params.customPriceCop)
            : null;

    return withPlatformAdmin(async (tx) => {
      const prev = await tx.subscription.findUnique({
        where: { id: params.subscriptionId },
        include: { plan: true },
      });
      if (!prev) throw new Error("Suscripción no encontrada");

      let targetPlanId = prev.planId;
      let targetPlanKey = prev.plan.key;
      if (params.planKey && params.planKey !== prev.plan.key) {
        const targetPlan = await tx.plan.findUnique({
          where: { key: params.planKey },
        });
        if (!targetPlan) throw new Error(`Plan ${params.planKey} no encontrado`);
        targetPlanId = targetPlan.id;
        targetPlanKey = targetPlan.key;
      }

      const normalizedStatus = ["TRIAL", "ACTIVE", "EXPIRED", "SUSPENDED"].includes(
        params.status.toUpperCase()
      )
        ? params.status.toUpperCase()
        : "ACTIVE";

      const resolvedCustomPrice =
        targetPlanKey === "DEMO"
          ? null
          : normalizedCustomPrice !== undefined
            ? normalizedCustomPrice
            : prev.customPriceCop;

      const updatedSub = await tx.subscription.update({
        where: { id: params.subscriptionId },
        data: {
          planId: targetPlanId,
          currentPeriodStart: params.startDate ?? undefined,
          currentPeriodEnd: params.endDate,
          status: normalizedStatus,
          customPriceCop: resolvedCustomPrice,
        },
      });

      if (normalizedStatus === "SUSPENDED") {
        await tx.tenant.update({
          where: { id: prev.tenantId },
          data: { isActive: false },
        });
      } else if (normalizedStatus === "ACTIVE" || normalizedStatus === "TRIAL") {
        await tx.tenant.update({
          where: { id: prev.tenantId },
          data: { isActive: true },
        });
      }

      const event = await tx.billingEvent.create({
        data: {
          subscriptionId: params.subscriptionId,
          type:
            targetPlanKey !== prev.plan.key ? "PLAN_CHANGED" : "DATES_MANUALLY_UPDATED",
          fromPlanKey: prev.plan.key,
          toPlanKey: targetPlanKey,
          note: params.note?.trim() || "Ajuste manual de fechas y estado",
          metadata: JSON.stringify({
            action: "UPDATE_DATES",
            previous: {
              planKey: prev.plan.key,
              start: prev.currentPeriodStart?.toISOString() || null,
              end: prev.currentPeriodEnd?.toISOString() || null,
              status: prev.status,
            },
            new: {
              planKey: targetPlanKey,
              start: params.startDate?.toISOString() || null,
              end: params.endDate?.toISOString() || null,
              status: normalizedStatus,
            },
            actor: params.actor || "admin",
          }),
        },
      });

      return { updatedSub, event };
    });
  },

  /**
   * Toggle store active / blocked status and sync subscription status + optionally block non-superadmin users.
   */
  async toggleTenantStatus(params: {
    tenantId: string;
    isActive: boolean;
    blockUsers?: boolean;
    reason?: string;
    actor?: string;
  }) {
    return withPlatformAdmin(async (tx) => {
      const tenant = await tx.tenant.findUnique({
        where: { id: params.tenantId },
        include: {
          subscription: { include: { plan: true } },
          users: { select: { id: true, role: true } },
        },
      });
      if (!tenant) throw new Error("Tienda no encontrada");
      if (!params.isActive && tenant.slug === "luma-platform") {
        throw new Error("No se puede suspender la tienda principal de plataforma");
      }

      const reasonText =
        params.reason?.trim() ||
        (params.isActive ? "Tienda reactivada desde Admin" : "Tienda bloqueada desde Admin");

      const updatedTenant = await tx.tenant.update({
        where: { id: params.tenantId },
        data: { isActive: params.isActive },
      });

      if (tenant.subscription) {
        const nextSubStatus = params.isActive
          ? tenant.subscription.plan.key === "DEMO"
            ? "TRIAL"
            : "ACTIVE"
          : "SUSPENDED";

        await tx.subscription.update({
          where: { id: tenant.subscription.id },
          data: { status: nextSubStatus },
        });

        await tx.billingEvent.create({
          data: {
            subscriptionId: tenant.subscription.id,
            type: "TENANT_STATUS_CHANGED",
            note: reasonText,
            metadata: JSON.stringify({
              action: params.isActive ? "TENANT_ACTIVATED" : "TENANT_BLOCKED",
              previousState: tenant.isActive,
              newState: params.isActive,
              actor: params.actor || "admin",
            }),
          },
        });
      }

      if (params.blockUsers !== undefined) {
        const nonSuperIds = tenant.users
          .filter((u) => u.role !== "SUPERADMIN")
          .map((u) => u.id);

        if (nonSuperIds.length > 0) {
          await tx.user.updateMany({
            where: { id: { in: nonSuperIds } },
            data: {
              isBlocked: !params.isActive && params.blockUsers,
              blockedAt: !params.isActive && params.blockUsers ? new Date() : null,
              blockedReason: !params.isActive && params.blockUsers ? reasonText : null,
            },
          });

          if (!params.isActive && params.blockUsers) {
            await tx.session.deleteMany({
              where: { userId: { in: nonSuperIds } },
            });
          }
        }
      }

      return updatedTenant;
    });
  },

  /**
   * Permanently delete a store and all its data after verifying exact slug confirmation.
   */
  async deleteTenant(params: {
    tenantId: string;
    confirmationSlug: string;
    currentAdminId: string;
  }) {
    return withPlatformAdmin(async (tx) => {
      const tenant = await tx.tenant.findUnique({
        where: { id: params.tenantId },
        include: {
          users: { select: { id: true, role: true } },
        },
      });
      if (!tenant) throw new Error("Tienda no encontrada");
      if (tenant.slug === "luma-platform") {
        throw new Error("No se puede eliminar la organización principal de plataforma");
      }

      if (
        params.confirmationSlug.trim().toLowerCase() !== tenant.slug.toLowerCase()
      ) {
        throw new Error(
          `Confirmación inválida. Escribe exactamente "${tenant.slug}" para eliminar.`
        );
      }

      if (tenant.users.some((u) => u.id === params.currentAdminId)) {
        throw new Error("No puedes eliminar la tienda a la que pertenece tu propia cuenta");
      }

      const hasSuperAdmin = tenant.users.some((u) => u.role === "SUPERADMIN");
      if (hasSuperAdmin) {
        const superAdminsOutside = await tx.user.count({
          where: { role: "SUPERADMIN", tenantId: { not: params.tenantId } },
        });
        if (superAdminsOutside === 0) {
          throw new Error("No puedes eliminar la tienda porque dejaría la plataforma sin Super Admin");
        }
      }

      const userIds = tenant.users.map((u) => u.id);
      await tx.tenant.delete({
        where: { id: params.tenantId },
      });

      return { slug: tenant.slug, name: tenant.name, deletedUserIds: userIds };
    });
  },

  /**
   * Get all BillingEvents for a subscription for full audit trail.
   */
  async getSubscriptionEvents(subscriptionId: string) {
    return withPlatformAdmin((tx) =>
      tx.billingEvent.findMany({
        where: { subscriptionId },
        orderBy: { createdAt: "desc" },
      })
    );
  },
};
