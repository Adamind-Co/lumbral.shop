import { withPlatformAdmin } from "@/lib/db/rls";
import { hashPassword as hashAuthPassword } from "better-auth/crypto";
import { randomUUID } from "crypto";
import { buildDefaultLandingPayload, type TemplateId } from "@/lib/types/landing";
import { isReservedSlug, slugifyText } from "@/lib/slug";
import { addDaysToDate, calculateSubscriptionTime } from "@/lib/subscription-utils";
import type { StaffRole, PlanKey } from "@/lib/types";

const ALLOWED_ROLES = new Set<StaffRole>(["OWNER", "SUPERADMIN"]);

function assertValidStaffRole(role: string): StaffRole {
  if (!ALLOWED_ROLES.has(role as StaffRole)) {
    throw new Error("Rol inválido. Debe ser OWNER o SUPERADMIN.");
  }
  return role as StaffRole;
}

export interface PlatformGlobalMetrics {
  totalTenants: number;
  activeTenants: number;
  suspendedTenants: number;
  demoTenants: number;
  paidTenants: number;
  expiringSoonCount: number;
  expiredCount: number;
  mrrEstimatedCop: number;
  collectedThisMonthCop: number;
  totalUsers: number;
  blockedUsers: number;
  totalProducts: number;
  openTicketsCount: number;
  prospectsCount: number;
}

export interface UserAccountSummary {
  id: string;
  email: string;
  name: string;
  role: StaffRole;
  isBlocked: boolean;
  blockedAt: Date | null;
  blockedReason: string | null;
  createdAt: Date;
  lastLoginAt: Date | null;
  isSoleTenantUser: boolean;
  tenant: {
    id: string;
    name: string;
    slug: string;
    isActive: boolean;
    planKey: PlanKey;
    planLabel: string;
  };
}

export const platformAdminRepository = {
  /**
   * Fetch real Luma platform metrics (stores, plans, monthly revenue, users, products).
   */
  async getGlobalMetrics(): Promise<PlatformGlobalMetrics> {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [
      tenants,
      users,
      productsCount,
      openTicketsCount,
      prospectsCount,
      monthlyPayments,
    ] = await withPlatformAdmin((tx) =>
      Promise.all([
        tx.tenant.findMany({
          select: {
            id: true,
            isActive: true,
            subscription: {
              select: {
                status: true,
                customPriceCop: true,
                currentPeriodStart: true,
                currentPeriodEnd: true,
                plan: {
                  select: { key: true, priceMonthly: true },
                },
              },
            },
          },
        }),
        tx.user.findMany({
          select: { id: true, isBlocked: true },
        }),
        tx.product.count(),
        tx.supportTicket.count({
          where: { status: { in: ["OPEN", "IN_PROGRESS"] } },
        }),
        tx.prospect.count().catch(() => 0),
        tx.billingEvent.aggregate({
          where: {
            createdAt: { gte: startOfMonth },
            amount: { gt: 0 },
          },
          _sum: { amount: true },
        }),
      ])
    );

    const totalTenants = tenants.length;
    const activeTenants = tenants.filter((t) => t.isActive).length;
    const suspendedTenants = totalTenants - activeTenants;

    let demoTenants = 0;
    let paidTenants = 0;
    let expiringSoonCount = 0;
    let expiredCount = 0;
    let mrrEstimatedCop = 0;

    tenants.forEach((t) => {
      const sub = t.subscription;
      if (!sub) return;

      const isDemo = sub.plan.key === "DEMO";
      if (isDemo) demoTenants++;
      else paidTenants++;

      const calc = calculateSubscriptionTime({
        currentPeriodStart: sub.currentPeriodStart,
        currentPeriodEnd: sub.currentPeriodEnd,
        status: sub.status,
        planKey: sub.plan.key,
        referenceDate: now,
      });

      if (calc.urgencyStatus === "EXPIRING_SOON" || calc.urgencyStatus === "GRACE_PERIOD") {
        expiringSoonCount++;
      } else if (calc.urgencyStatus === "EXPIRED" || calc.urgencyStatus === "SUSPENDED") {
        expiredCount++;
      }

      if (
        !isDemo &&
        t.isActive &&
        (sub.status === "ACTIVE" || calc.urgencyStatus === "EXPIRING_SOON" || calc.urgencyStatus === "GRACE_PERIOD")
      ) {
        mrrEstimatedCop += sub.customPriceCop ?? sub.plan.priceMonthly;
      }
    });

    const blockedUsers = users.filter((u) => u.isBlocked).length;

    return {
      totalTenants,
      activeTenants,
      suspendedTenants,
      demoTenants,
      paidTenants,
      expiringSoonCount,
      expiredCount,
      mrrEstimatedCop,
      collectedThisMonthCop: monthlyPayments._sum.amount ?? 0,
      totalUsers: users.length,
      blockedUsers,
      totalProducts: productsCount,
      openTicketsCount,
      prospectsCount,
    };
  },

  /**
   * List all user accounts with their associated store, plan, role, and block status.
   */
  async getAllAccounts(): Promise<UserAccountSummary[]> {
    const users = await withPlatformAdmin((tx) =>
      tx.user.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          tenant: {
            include: {
              subscription: {
                include: { plan: true },
              },
              _count: {
                select: { users: true },
              },
            },
          },
        },
      })
    );

    return users.map((u) => {
      const role = (u.role === "SUPERADMIN" ? "SUPERADMIN" : "OWNER") as StaffRole;
      return {
        id: u.id,
        email: u.email,
        name: u.name,
        role,
        isBlocked: u.isBlocked,
        blockedAt: u.blockedAt,
        blockedReason: u.blockedReason,
        createdAt: u.createdAt,
        lastLoginAt: u.lastLoginAt,
        isSoleTenantUser: u.tenant ? (u.tenant._count?.users ?? 0) <= 1 : false,
        tenant: {
          id: u.tenant?.id ?? "",
          name: u.tenant?.name ?? (role === "SUPERADMIN" ? "Solo panel admin" : "Sin tienda"),
          slug: u.tenant?.slug ?? "",
          isActive: u.tenant?.isActive ?? role === "SUPERADMIN",
          planKey: (u.tenant?.subscription?.plan.key === "DEMO" ? "DEMO" : "EMPRENDEDOR") as PlanKey,
          planLabel:
            u.tenant?.subscription?.plan.label ??
            (role === "SUPERADMIN" ? "Plataforma" : "Plan Emprendedor"),
        },
      };
    });
  },

  /**
   * Update a user's role (OWNER or SUPERADMIN).
   */
  async updateUserRole(params: {
    userId: string;
    newRole: StaffRole;
    currentAdminId: string;
    actor?: string;
  }) {
    const validRole = assertValidStaffRole(params.newRole);

    return withPlatformAdmin(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: params.userId },
        include: { tenant: { include: { subscription: true } } },
      });
      if (!user) throw new Error("Usuario no encontrado");

      if (user.id === params.currentAdminId && validRole !== "SUPERADMIN") {
        throw new Error("No puedes quitarte el rol de Super Admin a ti mismo");
      }

      if (user.role === "SUPERADMIN" && validRole !== "SUPERADMIN") {
        const otherSupers = await tx.user.count({
          where: { role: "SUPERADMIN", isBlocked: false, id: { not: user.id } },
        });
        if (otherSupers === 0) {
          throw new Error("Debe quedar al menos un Super Admin activo en la plataforma");
        }
      }

      const previousRole = user.role;
      const updated = await tx.user.update({
        where: { id: params.userId },
        data: { role: validRole },
      });

      if (user.tenant?.subscription?.id) {
        await tx.billingEvent.create({
          data: {
            subscriptionId: user.tenant.subscription.id,
            type: "USER_ROLE_CHANGED",
            note: `Rol de ${user.email} cambiado de ${previousRole} a ${validRole}`,
            metadata: JSON.stringify({
              action: "USER_ROLE_CHANGED",
              userId: user.id,
              userEmail: user.email,
              previousRole,
              newRole: validRole,
              actor: params.actor || "superadmin",
            }),
          },
        });
      }

      return updated;
    });
  },

  /**
   * Update a user's details (name, email, and optionally role).
   */
  async updateUserDetails(params: {
    userId: string;
    name: string;
    email: string;
    role?: StaffRole;
    currentAdminId?: string;
    actor?: string;
  }) {
    const normalizedEmail = params.email.toLowerCase().trim();
    const validRole = params.role ? assertValidStaffRole(params.role) : undefined;

    return withPlatformAdmin(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: params.userId },
        include: { tenant: { include: { subscription: true } } },
      });
      if (!user) throw new Error("Usuario no encontrado");

      if (normalizedEmail !== user.email) {
        const emailConflict = await tx.user.findUnique({
          where: { email: normalizedEmail },
        });
        if (emailConflict) throw new Error("El correo ya está en uso por otra cuenta");
      }

      if (validRole && validRole !== user.role) {
        if (params.currentAdminId && user.id === params.currentAdminId && validRole !== "SUPERADMIN") {
          throw new Error("No puedes quitarte el rol de Super Admin a ti mismo");
        }
        if (user.role === "SUPERADMIN" && validRole !== "SUPERADMIN") {
          const otherSupers = await tx.user.count({
            where: { role: "SUPERADMIN", isBlocked: false, id: { not: user.id } },
          });
          if (otherSupers === 0) {
            throw new Error("Debe quedar al menos un Super Admin activo en la plataforma");
          }
        }
      }

      const updated = await tx.user.update({
        where: { id: params.userId },
        data: {
          name: params.name.trim(),
          email: normalizedEmail,
          ...(validRole ? { role: validRole } : {}),
        },
      });

      if (user.tenant?.subscription?.id) {
        await tx.billingEvent.create({
          data: {
            subscriptionId: user.tenant.subscription.id,
            type: "USER_DETAILS_UPDATED",
            note: `Datos actualizados: ${params.name.trim()} (${normalizedEmail})`,
            metadata: JSON.stringify({
              action: "USER_DETAILS_UPDATED",
              userId: user.id,
              previous: { name: user.name, email: user.email, role: user.role },
              new: { name: params.name.trim(), email: normalizedEmail, role: validRole ?? user.role },
              actor: params.actor || "superadmin",
            }),
          },
        });
      }

      return updated;
    });
  },

  /**
   * Block or unblock a user account and revoke all active sessions when blocking.
   */
  async toggleUserBlocked(params: {
    userId: string;
    block: boolean;
    reason?: string;
    currentAdminId: string;
    actor?: string;
  }) {
    return withPlatformAdmin(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: params.userId },
        include: { tenant: { include: { subscription: true } } },
      });
      if (!user) throw new Error("Usuario no encontrado");

      if (params.block && user.id === params.currentAdminId) {
        throw new Error("No puedes bloquear tu propia cuenta");
      }

      if (params.block && user.role === "SUPERADMIN") {
        const otherSupers = await tx.user.count({
          where: { role: "SUPERADMIN", isBlocked: false, id: { not: user.id } },
        });
        if (otherSupers === 0) {
          throw new Error("No puedes bloquear al último Super Admin activo");
        }
      }

      const reasonText =
        params.reason?.trim() ||
        (params.block ? "Cuenta bloqueada desde Admin" : null);

      const updated = await tx.user.update({
        where: { id: params.userId },
        data: {
          isBlocked: params.block,
          blockedAt: params.block ? new Date() : null,
          blockedReason: params.block ? reasonText : null,
        },
      });

      if (params.block) {
        await tx.session.deleteMany({
          where: { userId: params.userId },
        });
      }

      if (user.tenant?.subscription?.id) {
        await tx.billingEvent.create({
          data: {
            subscriptionId: user.tenant.subscription.id,
            type: params.block ? "USER_BLOCKED" : "USER_UNBLOCKED",
            note: params.block
              ? `Usuario bloqueado: ${user.email}${reasonText ? ` (${reasonText})` : ""}`
              : `Usuario desbloqueado: ${user.email}`,
            metadata: JSON.stringify({
              action: params.block ? "USER_BLOCKED" : "USER_UNBLOCKED",
              userId: user.id,
              userEmail: user.email,
              reason: reasonText,
              actor: params.actor || "superadmin",
            }),
          },
        });
      }

      return updated;
    });
  },

  /**
   * Change/Reset a user's password directly from the admin panel.
   */
  async changeUserPassword(params: {
    userId: string;
    newPassword: string;
    actor?: string;
  }) {
    if (!params.newPassword || params.newPassword.length < 8) {
      throw new Error("La contraseña debe tener al menos 8 caracteres");
    }

    const passwordHash = await hashAuthPassword(params.newPassword);

    return withPlatformAdmin(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: params.userId },
        include: { tenant: { include: { subscription: true } } },
      });
      if (!user) throw new Error("Usuario no encontrado");

      const credentialAccount = await tx.account.findFirst({
        where: { userId: params.userId, providerId: "credential" },
      });

      if (credentialAccount) {
        await tx.account.update({
          where: { id: credentialAccount.id },
          data: { password: passwordHash },
        });
      } else {
        await tx.account.create({
          data: {
            accountId: params.userId,
            providerId: "credential",
            userId: params.userId,
            password: passwordHash,
          },
        });
      }

      await tx.session.deleteMany({
        where: { userId: params.userId },
      });

      if (user.tenant?.subscription?.id) {
        await tx.billingEvent.create({
          data: {
            subscriptionId: user.tenant.subscription.id,
            type: "USER_PASSWORD_RESET",
            note: `Contraseña restablecida para ${user.email}`,
            metadata: JSON.stringify({
              action: "USER_PASSWORD_RESET",
              userId: user.id,
              userEmail: user.email,
              actor: params.actor || "superadmin",
            }),
          },
        });
      }

      return { success: true };
    });
  },

  /**
   * Create a new user account attached to a store.
   */
  async createAccountForTenant(params: {
    tenantId?: string | null;
    email: string;
    password: string;
    name: string;
    role: StaffRole;
    actor?: string;
  }) {
    if (!params.password || params.password.length < 8) {
      throw new Error("La contraseña debe tener al menos 8 caracteres");
    }
    const safeRole = assertValidStaffRole(params.role);
    const resolvedTenantId = params.tenantId?.trim() || null;
    if (safeRole !== "SUPERADMIN" && !resolvedTenantId) {
      throw new Error("Selecciona una tienda para la cuenta de propietario.");
    }

    const normalizedEmail = params.email.toLowerCase().trim();
    const userId = randomUUID();
    const passwordHash = await hashAuthPassword(params.password);

    return withPlatformAdmin(async (tx) => {
      const existing = await tx.user.findUnique({
        where: { email: normalizedEmail },
      });
      if (existing) throw new Error("Ya existe una cuenta con este correo");

      const tenant = resolvedTenantId
        ? await tx.tenant.findUnique({
            where: { id: resolvedTenantId },
            include: { subscription: true },
          })
        : null;
      if (resolvedTenantId && !tenant) throw new Error("Tienda no encontrada");

      const newUser = await tx.user.create({
        data: {
          id: userId,
          email: normalizedEmail,
          name: params.name.trim(),
          emailVerified: true,
          tenantId: resolvedTenantId,
          role: safeRole,
        },
      });

      await tx.account.create({
        data: {
          accountId: userId,
          providerId: "credential",
          userId,
          password: passwordHash,
        },
      });

      if (tenant?.subscription?.id) {
        await tx.billingEvent.create({
          data: {
            subscriptionId: tenant.subscription.id,
            type: "USER_ACCOUNT_CREATED",
            note: `Nueva cuenta creada: ${params.name.trim()} (${normalizedEmail}) · ${safeRole}`,
            metadata: JSON.stringify({
              action: "USER_ACCOUNT_CREATED",
              userId: newUser.id,
              userEmail: normalizedEmail,
              role: safeRole,
              tenantId: resolvedTenantId,
              actor: params.actor || "superadmin",
            }),
          },
        });
      }

      return {
        ...newUser,
        tenantName: tenant?.name ?? "Luma Admin",
        tenantSlug: tenant?.slug ?? "",
      };
    });
  },

  /**
   * Delete a user account safely with typed email confirmation.
   * If the user is the sole account of a store, optionally delete the store too.
   */
  async deleteUser(params: {
    userId: string;
    confirmationEmail: string;
    deleteTenantIfSoleUser?: boolean;
    currentAdminId: string;
    actor?: string;
  }) {
    return withPlatformAdmin(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: params.userId },
        include: { tenant: { include: { subscription: true } } },
      });
      if (!user) throw new Error("Usuario no encontrado");

      if (user.id === params.currentAdminId) {
        throw new Error("No puedes eliminar tu propia cuenta");
      }

      if (
        params.confirmationEmail.trim().toLowerCase() !== user.email.toLowerCase()
      ) {
        throw new Error(
          `Confirmación inválida. Escribe exactamente "${user.email}" para eliminar.`
        );
      }

      if (user.role === "SUPERADMIN") {
        const otherSupers = await tx.user.count({
          where: { role: "SUPERADMIN", isBlocked: false, id: { not: user.id } },
        });
        if (otherSupers === 0) {
          throw new Error("No puedes eliminar al último Super Admin activo");
        }
      }

      const usersInTenant = user.tenantId
        ? await tx.user.count({ where: { tenantId: user.tenantId } })
        : 0;

      if (usersInTenant <= 1 && user.tenantId) {
        if (user.tenant?.slug === "luma-platform") {
          throw new Error("No se puede eliminar la cuenta principal de la organización HQ");
        }
        if (!params.deleteTenantIfSoleUser) {
          throw new Error(
            "Es la única cuenta de esta tienda. Confirma eliminar también la tienda."
          );
        }

        await tx.tenant.delete({ where: { id: user.tenantId } });
        return {
          deletedUserId: user.id,
          deletedTenantId: user.tenantId,
          deletedTenantSlug: user.tenant?.slug ?? null,
        };
      }

      await tx.user.delete({
        where: { id: params.userId },
      });

      if (user.tenant?.subscription?.id) {
        await tx.billingEvent.create({
          data: {
            subscriptionId: user.tenant.subscription.id,
            type: "USER_DELETED",
            note: `Cuenta eliminada: ${user.name} (${user.email})`,
            metadata: JSON.stringify({
              action: "USER_DELETED",
              userEmail: user.email,
              userName: user.name,
              role: user.role,
              actor: params.actor || "superadmin",
            }),
          },
        });
      }

      return {
        deletedUserId: user.id,
        deletedTenantId: null,
        deletedTenantSlug: null,
      };
    });
  },

  /**
   * Create a complete client business (Tenant + Catalog + LandingConfig + Subscription + Owner User).
   * Supports only the 2 plans: DEMO (X days, TRIAL) and EMPRENDEDOR (X days, ACTIVE).
   */
  async createTenantWithOwner(params: {
    businessName: string;
    slug?: string;
    businessCategory?: string;
    city?: string;
    whatsappNumber?: string;
    ownerName: string;
    ownerEmail: string;
    ownerPassword: string;
    planKey: PlanKey;
    durationDays: number;
    templateId?: TemplateId;
    customPriceCop?: number | null;
    initialPaymentCop?: number;
    paymentNote?: string;
    actor?: string;
  }) {
    const businessName = params.businessName.trim();
    const ownerName = params.ownerName.trim();
    const normalizedEmail = params.ownerEmail.toLowerCase().trim();

    if (!businessName) throw new Error("El nombre del negocio es obligatorio");
    if (!ownerName) throw new Error("El nombre del propietario es obligatorio");
    if (!normalizedEmail || !normalizedEmail.includes("@")) {
      throw new Error("El correo del propietario no es válido");
    }
    if (!params.ownerPassword || params.ownerPassword.length < 8) {
      throw new Error("La contraseña debe tener al menos 8 caracteres");
    }

    const resolvedSlug = slugifyText(params.slug?.trim() || businessName);
    if (!resolvedSlug || isReservedSlug(resolvedSlug)) {
      throw new Error("El enlace (slug) de la tienda es inválido o está reservado por la plataforma");
    }

    const planKey: PlanKey = params.planKey === "DEMO" ? "DEMO" : "EMPRENDEDOR";
    const userId = randomUUID();
    const passwordHash = await hashAuthPassword(params.ownerPassword);
    const defaults = buildDefaultLandingPayload(businessName);
    const selectedTemplateId = params.templateId ?? defaults.templateId;

    return withPlatformAdmin(async (tx) => {
      const [existingSlug, existingEmail, plan, retiredSlug] = await Promise.all([
        tx.tenant.findUnique({ where: { slug: resolvedSlug }, select: { id: true } }),
        tx.user.findUnique({ where: { email: normalizedEmail }, select: { id: true } }),
        tx.plan.findUnique({ where: { key: planKey } }),
        tx.tenantSlugHistory.findUnique({ where: { slug: resolvedSlug }, select: { id: true } }),
      ]);

      if (existingSlug || retiredSlug) {
        throw new Error(`El enlace "/${resolvedSlug}" ya está en uso por otra tienda`);
      }
      if (existingEmail) {
        throw new Error(`Ya existe una cuenta registrada con el correo "${normalizedEmail}"`);
      }
      if (!plan) {
        throw new Error(`El plan "${planKey}" no existe en la base de datos.`);
      }

      const now = new Date();
      const isDemo = planKey === "DEMO";
      const days = Math.max(
        1,
        Math.round(params.durationDays || plan.defaultDays || (isDemo ? 7 : 30))
      );
      const endDate = addDaysToDate(now, days);
      const status = isDemo ? "TRIAL" : "ACTIVE";

      const tenant = await tx.tenant.create({
        data: {
          name: businessName,
          slug: resolvedSlug,
          businessCategory: params.businessCategory || "GENERAL",
          city: params.city?.trim() || null,
          phone: params.whatsappNumber?.trim() || null,
          whatsappNumber: params.whatsappNumber?.trim() || null,
          allowWhatsAppOrdering: true,
          allowDelivery: true,
          allowTakeout: true,
          isActive: true,
          onboarding: true,
        },
      });

      await tx.catalog.create({
        data: {
          tenantId: tenant.id,
          name: "Catálogo Principal",
          isActive: true,
        },
      });

      await tx.landingConfig.create({
        data: {
          tenantId: tenant.id,
          templateId: selectedTemplateId,
          heroConfig: defaults.heroConfig as object,
          slidesConfig: defaults.slidesConfig as object,
          themeConfig: defaults.themeConfig as object,
          sectionsConfig: defaults.sectionsConfig as object,
          settingsConfig: { popupConfig: defaults.popupConfig } as object,
          isPublished: true,
          publishedAt: now,
        },
      });

      const customPriceCop =
        !isDemo &&
        typeof params.customPriceCop === "number" &&
        Number.isFinite(params.customPriceCop) &&
        params.customPriceCop >= 0
          ? Math.round(params.customPriceCop)
          : null;

      const subscription = await tx.subscription.create({
        data: {
          tenantId: tenant.id,
          planId: plan.id,
          status,
          customPriceCop,
          currentPeriodStart: now,
          currentPeriodEnd: endDate,
        },
      });

      const owner = await tx.user.create({
        data: {
          id: userId,
          email: normalizedEmail,
          name: ownerName,
          emailVerified: true,
          tenantId: tenant.id,
          role: "OWNER",
        },
      });

      await tx.account.create({
        data: {
          accountId: userId,
          providerId: "credential",
          userId,
          password: passwordHash,
        },
      });

      const paidAmount =
        !isDemo &&
        typeof params.initialPaymentCop === "number" &&
        params.initialPaymentCop > 0
          ? Math.round(params.initialPaymentCop)
          : null;

      await tx.billingEvent.create({
        data: {
          subscriptionId: subscription.id,
          type: isDemo ? "TRIAL_STARTED" : "PAYMENT_SUCCESS",
          toPlanKey: planKey,
          amount: paidAmount,
          note:
            params.paymentNote?.trim() ||
            (isDemo
              ? `Cliente creado con Demo (${days} días)`
              : `Cliente creado con Plan Emprendedor (${days} días)`),
          metadata: JSON.stringify({
            action: "TENANT_CREATED_BY_ADMIN",
            tenantId: tenant.id,
            slug: resolvedSlug,
            ownerEmail: normalizedEmail,
            planKey,
            durationDays: days,
            customPriceCop,
            actor: params.actor || "superadmin",
          }),
        },
      });

      return { tenant, owner, subscription };
    });
  },
};
