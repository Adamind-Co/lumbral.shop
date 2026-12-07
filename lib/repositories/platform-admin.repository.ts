import { prisma } from "@/lib/prisma";
import { hashPassword as hashAuthPassword } from "better-auth/crypto";
import { randomUUID } from "crypto";
import { buildDefaultLandingPayload, type TemplateId } from "@/lib/types/landing";
import { slugifyText } from "@/lib/slug";
import type { StaffRole, PlanKey } from "@/lib/types";

export interface PlatformPlanBreakdownItem {
  id: string;
  key: string;
  label: string;
  priceMonthly: number;
  isActive: boolean;
  count: number;
}

export interface PlatformGlobalMetrics {
  totalTenants: number;
  activeTenants: number;
  suspendedTenants: number;
  totalUsers: number;
  usersByRole: Record<string, number>;
  totalOrders: number;
  ordersToday: number;
  ordersThisMonth: number;
  totalGmvCop: number;
  averageTicketCop: number;
  totalMenuItems: number;
  totalTables: number;
  totalSubscriptions: number;
  mrrTotalCop: number;
  planDistribution: Record<string, number>;
  planBreakdown?: PlatformPlanBreakdownItem[];
}

export interface UserAccountSummary {
  id: string;
  email: string;
  name: string;
  role: StaffRole;
  createdAt: Date;
  lastLoginAt: Date | null;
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
   * Fetch aggregate platform metrics across all restaurants, orders, users, and menus.
   */
  async getGlobalMetrics(): Promise<PlatformGlobalMetrics> {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [
      tenants,
      users,
      orders,
      menuItemsCount,
      subscriptions,
      dbPlans,
    ] = await Promise.all([
      prisma.tenant.findMany({
        select: { id: true, isActive: true },
      }),
      prisma.user.findMany({
        select: { id: true, role: true },
      }),
      prisma.order.findMany({
        where: { status: { not: "CANCELLED" } },
        select: { total: true, createdAt: true },
      }),
      prisma.product.count(),
      prisma.subscription.findMany({
        include: { plan: true },
      }),
      prisma.plan.findMany({
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        select: {
          id: true,
          key: true,
          label: true,
          priceMonthly: true,
          isActive: true,
        },
      }),
    ]);

    // Tenants count
    const totalTenants = tenants.length;
    const activeTenants = tenants.filter((t) => t.isActive).length;
    const suspendedTenants = totalTenants - activeTenants;

    // Users by role
    const usersByRole: Record<string, number> = {};
    users.forEach((u) => {
      usersByRole[u.role] = (usersByRole[u.role] || 0) + 1;
    });

    // Orders & GMV calculation
    const totalOrders = orders.length;
    let totalGmvCop = 0;
    let ordersToday = 0;
    let ordersThisMonth = 0;

    orders.forEach((o) => {
      totalGmvCop += o.total;
      const orderDate = new Date(o.createdAt);
      if (orderDate >= startOfToday) ordersToday++;
      if (orderDate >= startOfMonth) ordersThisMonth++;
    });

    const averageTicketCop = totalOrders > 0 ? Math.round(totalGmvCop / totalOrders) : 0;

    // MRR & Plan distribution (strictly driven by DB plans and subscriptions)
    let mrrTotalCop = 0;
    const planDistribution: Record<string, number> = {};
    for (const p of dbPlans) {
      planDistribution[p.key] = 0;
    }

    subscriptions.forEach((s) => {
      const planKey = s.plan.key;
      planDistribution[planKey] = (planDistribution[planKey] ?? 0) + 1;
      if (s.status === "ACTIVE" || s.status === "TRIAL") {
        mrrTotalCop += s.plan.priceMonthly;
      }
    });

    const planBreakdown: PlatformPlanBreakdownItem[] = dbPlans.map((p) => ({
      id: p.id,
      key: p.key,
      label: p.label,
      priceMonthly: p.priceMonthly,
      isActive: p.isActive,
      count: planDistribution[p.key] ?? 0,
    }));

    return {
      totalTenants,
      activeTenants,
      suspendedTenants,
      totalUsers: users.length,
      usersByRole,
      totalOrders,
      ordersToday,
      ordersThisMonth,
      totalGmvCop,
      averageTicketCop,
      totalMenuItems: menuItemsCount,
      totalTables: 0,
      totalSubscriptions: subscriptions.length,
      mrrTotalCop,
      planDistribution,
      planBreakdown,
    };
  },

  /**
   * List all user accounts with their associated tenant, plan, and role.
   */
  async getAllAccounts(): Promise<UserAccountSummary[]> {
    const users = await prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        tenant: {
          include: {
            subscription: {
              include: { plan: true },
            },
          },
        },
      },
    });

    return users.map((u) => ({
      id: u.id,
      email: u.email,
      name: u.name,
      role: u.role as StaffRole,
      createdAt: u.createdAt,
      lastLoginAt: u.lastLoginAt,
      tenant: {
        id: u.tenant?.id ?? "",
        name: u.tenant?.name ?? "Sin restaurante",
        slug: u.tenant?.slug ?? "",
        isActive: u.tenant?.isActive ?? false,
        planKey: (u.tenant?.subscription?.plan.key || "EMPRENDEDOR") as PlanKey,
        planLabel: u.tenant?.subscription?.plan.label || "Starter",
      },
    }));
  },

  /**
   * Update a user's role (OWNER, MANAGER, WAITER, KITCHEN, SUPERADMIN).
   */
  async updateUserRole(params: {
    userId: string;
    newRole: StaffRole;
    actor?: string;
  }) {
    const user = await prisma.user.findUnique({
      where: { id: params.userId },
      include: { tenant: { include: { subscription: true } } },
    });
    if (!user) throw new Error("Usuario no encontrado");

    const previousRole = user.role;
    const updated = await prisma.user.update({
      where: { id: params.userId },
      data: { role: params.newRole },
    });

    // Record audit event on the tenant's subscription
    if (user.tenant?.subscription?.id) {
      await prisma.billingEvent.create({
        data: {
          subscriptionId: user.tenant.subscription.id,
          type: "USER_ROLE_CHANGED",
          note: `Rol de ${user.email} cambiado de ${previousRole} a ${params.newRole}`,
          metadata: JSON.stringify({
            action: "USER_ROLE_CHANGED",
            userId: user.id,
            userEmail: user.email,
            previousRole,
            newRole: params.newRole,
            actor: params.actor || "superadmin",
          }),
        },
      });
    }

    return updated;
  },

  /**
   * Update a user's details (name, email).
   */
  async updateUserDetails(params: {
    userId: string;
    name: string;
    email: string;
    actor?: string;
  }) {
    const normalizedEmail = params.email.toLowerCase().trim();
    const user = await prisma.user.findUnique({
      where: { id: params.userId },
      include: { tenant: { include: { subscription: true } } },
    });
    if (!user) throw new Error("Usuario no encontrado");

    const previousEmail = user.email;
    const previousName = user.name;

    // Check if new email is taken by someone else
    if (normalizedEmail !== user.email) {
      const emailConflict = await prisma.user.findUnique({
        where: { email: normalizedEmail },
      });
      if (emailConflict) throw new Error("El correo ya está en uso por otra cuenta");
    }

    const updated = await prisma.user.update({
      where: { id: params.userId },
      data: {
        name: params.name.trim(),
        email: normalizedEmail,
      },
    });

    if (user.tenant?.subscription?.id) {
      await prisma.billingEvent.create({
        data: {
          subscriptionId: user.tenant.subscription.id,
          type: "USER_DETAILS_UPDATED",
          note: `Datos de usuario actualizados: ${params.name} (${normalizedEmail})`,
          metadata: JSON.stringify({
            action: "USER_DETAILS_UPDATED",
            userId: user.id,
            previous: { name: previousName, email: previousEmail },
            new: { name: params.name, email: normalizedEmail },
            actor: params.actor || "superadmin",
          }),
        },
      });
    }

    return updated;
  },

  /**
   * Change/Reset a user's password directly from the admin panel.
   */
  async changeUserPassword(params: {
    userId: string;
    newPassword: string;
    actor?: string;
  }) {
    if (params.newPassword.length < 6) {
      throw new Error("La contraseña debe tener al menos 6 caracteres");
    }

    const user = await prisma.user.findUnique({
      where: { id: params.userId },
      include: { tenant: { include: { subscription: true } } },
    });
    if (!user) throw new Error("Usuario no encontrado");

    const passwordHash = await hashAuthPassword(params.newPassword);

    await prisma.$transaction(async (tx) => {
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

      // Invalidate active sessions after administrative password reset
      await tx.session.deleteMany({
        where: { userId: params.userId },
      });
    });

    // 3. Log audit event
    if (user.tenant?.subscription?.id) {
      await prisma.billingEvent.create({
        data: {
          subscriptionId: user.tenant.subscription.id,
          type: "USER_PASSWORD_RESET",
          note: `Contraseña restablecida administrativamente para ${user.email}`,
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
  },

  /**
   * Create a new user account directly attached to any tenant.
   */
  async createAccountForTenant(params: {
    tenantId: string;
    email: string;
    password: string;
    name: string;
    role: StaffRole;
    actor?: string;
  }) {
    const normalizedEmail = params.email.toLowerCase().trim();

    const existing = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });
    if (existing) throw new Error("Ya existe una cuenta con este correo");

    const tenant = await prisma.tenant.findUnique({
      where: { id: params.tenantId },
      include: { subscription: true },
    });
    if (!tenant) throw new Error("Restaurante no encontrado");

    const userId = randomUUID();
    const passwordHash = await hashAuthPassword(params.password);

    // Create User + Better Auth credential Account atomically
    const newUser = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          id: userId,
          email: normalizedEmail,
          name: params.name.trim(),
          emailVerified: true,
          tenantId: params.tenantId,
          role: params.role,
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

      return created;
    });

    // 3. Log audit event
    if (tenant.subscription?.id) {
      await prisma.billingEvent.create({
        data: {
          subscriptionId: tenant.subscription.id,
          type: "USER_ACCOUNT_CREATED",
          note: `Nueva cuenta creada: ${params.name} (${normalizedEmail}) con rol ${params.role}`,
          metadata: JSON.stringify({
            action: "USER_ACCOUNT_CREATED",
            userId: newUser.id,
            userEmail: normalizedEmail,
            role: params.role,
            tenantId: params.tenantId,
            actor: params.actor || "superadmin",
          }),
        },
      });
    }

    return newUser;
  },

  /**
   * Delete a user account safely.
   */
  async deleteUser(params: { userId: string; actor?: string }) {
    const user = await prisma.user.findUnique({
      where: { id: params.userId },
      include: { tenant: { include: { subscription: true } } },
    });
    if (!user) throw new Error("Usuario no encontrado");

    // Don't allow deleting the only owner if there's no other user
    const usersInTenant = await prisma.user.count({
      where: { tenantId: user.tenantId },
    });
    if (usersInTenant <= 1) {
      throw new Error("No se puede eliminar la única cuenta del restaurante. El restaurante quedaría sin acceso.");
    }

    // Delete in Prisma (cascades to Session and Account)
    const deleted = await prisma.user.delete({
      where: { id: params.userId },
    });

    if (user.tenant?.subscription?.id) {
      await prisma.billingEvent.create({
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

    return deleted;
  },

  /**
   * Create a complete client business (Tenant + Catalog + LandingConfig + Subscription + Owner User & Credential Account)
   * atomically so an entrepreneur can start operating immediately.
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
    templateId?: TemplateId;
    subscriptionStatus?: "ACTIVE" | "TRIAL";
    cycleDays?: number;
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
    if (params.ownerPassword.length < 6) {
      throw new Error("La contraseña debe tener al menos 6 caracteres");
    }

    const resolvedSlug = slugifyText(params.slug?.trim() || businessName);
    if (!resolvedSlug) {
      throw new Error("El slug de la tienda no es válido");
    }

    const [existingSlug, existingEmail, plan] = await Promise.all([
      prisma.tenant.findUnique({ where: { slug: resolvedSlug }, select: { id: true } }),
      prisma.user.findUnique({ where: { email: normalizedEmail }, select: { id: true } }),
      prisma.plan.findUnique({ where: { key: params.planKey } }),
    ]);

    if (existingSlug) {
      throw new Error(`El enlace "/${resolvedSlug}" ya está en uso por otra tienda`);
    }
    if (existingEmail) {
      throw new Error(`Ya existe una cuenta registrada con el correo "${normalizedEmail}"`);
    }
    if (!plan) {
      throw new Error(
        `El plan "${params.planKey}" no existe en la base de datos. Créalo primero en el Gestor de Planes.`
      );
    }
    if (!plan.isActive) {
      throw new Error(
        `El plan "${plan.label}" está inactivo. Actívalo o selecciona un plan activo.`
      );
    }

    const now = new Date();
    const status = params.subscriptionStatus ?? "ACTIVE";
    const days =
      typeof params.cycleDays === "number" && params.cycleDays >= 0
        ? params.cycleDays
        : status === "TRIAL"
          ? 14
          : plan.priceMonthly === 0
            ? 0
            : 30;

    const endDate = days > 0 ? new Date(now.getTime() + days * 24 * 60 * 60 * 1000) : null;
    const trialEndsAt = status === "TRIAL" ? endDate : null;
    const userId = randomUUID();
    const passwordHash = await hashAuthPassword(params.ownerPassword);

    const defaults = buildDefaultLandingPayload(businessName);
    const selectedTemplateId = params.templateId ?? defaults.templateId;

    return prisma.$transaction(async (tx) => {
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

      const subscription = await tx.subscription.create({
        data: {
          tenantId: tenant.id,
          planId: plan.id,
          status,
          currentPeriodStart: now,
          currentPeriodEnd: status === "ACTIVE" ? endDate : null,
          trialEndsAt,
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
        typeof params.initialPaymentCop === "number" && params.initialPaymentCop > 0
          ? Math.round(params.initialPaymentCop)
          : null;

      await tx.billingEvent.create({
        data: {
          subscriptionId: subscription.id,
          type: paidAmount ? "PAYMENT_SUCCESS" : status === "TRIAL" ? "TRIAL_STARTED" : "PLAN_CHANGED",
          amount: paidAmount,
          note:
            params.paymentNote?.trim() ||
            `Cliente creado desde Panel Admin (${plan.label}, ${status})`,
          metadata: JSON.stringify({
            action: "TENANT_CREATED_BY_ADMIN",
            tenantId: tenant.id,
            slug: resolvedSlug,
            ownerEmail: normalizedEmail,
            planKey: params.planKey,
            toPlanId: plan.id,
            actor: params.actor || "superadmin",
          }),
        },
      });

      return { tenant, owner, subscription };
    });
  },
};
