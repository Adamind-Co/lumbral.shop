import { prisma } from "@/lib/prisma";
import { getEnv } from "@/lib/config/env";
import type { Prisma } from "../../generated/prisma/client";
import { buildDefaultLandingPayload } from "@/lib/types/landing";
import { LUMA_TEMPLATES } from "@/lib/templates/registry";
import { templateAssetRepository } from "@/lib/repositories/template-asset.repository";

/** Shared include to always load subscription → plan + overrides */
const TENANT_INCLUDE = {
  subscription: {
    include: { plan: true },
  },
  featureOverrides: true,
  businessHours: {
    orderBy: [
      { dayOfWeek: 'asc' as const },
      { openTime: 'asc' as const }
    ]
  },
};

export const tenantRepository = {
  async findBySlug(slug: string) {
    return prisma.tenant.findUnique({
      where: { slug },
      include: TENANT_INCLUDE,
    });
  },

  async findById(id: string) {
    return prisma.tenant.findUnique({
      where: { id },
      include: TENANT_INCLUDE,
    });
  },

  async create(data: {
    name: string;
    slug: string;
    userId: string;
    attachToExistingUser?: boolean;
    userEmail: string;
    userName: string;
    businessCategory?: string;
    country?: string;
    phone?: string;
    onboarding?: boolean;
    monthlyOrders?: string;
  }) {
    return prisma.$transaction(async (tx) => {
      // Find default EMPRENDEDOR active plan, or fall back to the lowest-priced active plan in DB
      const starterPlan =
        (await tx.plan.findFirst({
          where: { key: "EMPRENDEDOR", isActive: true },
        })) ??
        (await tx.plan.findFirst({
          where: { isActive: true },
          orderBy: [{ priceMonthly: "asc" }, { sortOrder: "asc" }],
        }));

      if (!starterPlan) {
        throw new Error(
          "No hay ningún plan activo en la base de datos. Crea y activa un plan en el Gestor de Planes."
        );
      }

      // Create tenant (no plan field — source of truth is subscription)
      const tenant = await tx.tenant.create({
        data: {
          name: data.name,
          slug: data.slug,
          businessCategory: data.businessCategory || "GENERAL",
          country: data.country || getEnv().defaultCountry,
          phone: data.phone,
          onboarding: data.onboarding ?? false,
          monthlyOrders: data.monthlyOrders,
        },
      });

      // Create default catalog
      await tx.catalog.create({
        data: { tenantId: tenant.id, name: "Catálogo Principal" },
      });

      // Initialize default landing configuration (template, hero, slides, theme)
      const disabledIds = await templateAssetRepository.getDisabledTemplateIds();
      const defaultTemplate =
        LUMA_TEMPLATES.find((t) => !disabledIds.includes(t.id)) ?? LUMA_TEMPLATES[0];
      const defaultLanding = buildDefaultLandingPayload(
        tenant.name,
        tenant.brandColor,
        tenant.accentColor
      );
      await tx.landingConfig.create({
        data: {
          tenantId: tenant.id,
          templateId: defaultTemplate.id,
          heroConfig: {
            ...defaultLanding.heroConfig,
            layout: defaultTemplate.heroLayout,
          } as unknown as Prisma.InputJsonValue,
          slidesConfig: defaultLanding.slidesConfig as unknown as Prisma.InputJsonValue,
          themeConfig: {
            ...defaultLanding.themeConfig,
            surfaceTone: defaultTemplate.surfaceTone,
            borderRadius: defaultTemplate.borderRadius,
          } as unknown as Prisma.InputJsonValue,
          sectionsConfig: defaultLanding.sectionsConfig as unknown as Prisma.InputJsonValue,
          isPublished: true,
          publishedAt: new Date(),
        },
      });

      // Attach existing Better Auth user or create a new owner user
      if (data.attachToExistingUser) {
        await tx.user.update({
          where: { id: data.userId },
          data: {
            tenantId: tenant.id,
            role: "OWNER",
          },
        });
      } else {
        await tx.user.create({
          data: {
            id: data.userId,
            email: data.userEmail,
            name: data.userName,
            tenantId: tenant.id,
            role: "OWNER",
          },
        });
      }

      // Create subscription with FK to Plan
      await tx.subscription.create({
        data: {
          tenantId: tenant.id,
          planId: starterPlan.id,
          status: "ACTIVE",
        },
      });

      return tenant;
    });
  },

  async updateSettings(tenantId: string, data: Partial<{
    name: string;
    businessCategory: string;
    description: string | null;
    logoUrl: string | null;
    coverUrl: string | null;
    phone: string | null;
    address: string | null;
    city: string | null;
    country: string;
    onboarding: boolean;
    monthlyOrders: string | null;
    brandColor: string;
    accentColor: string;
    allowTakeout: boolean;
    allowDelivery: boolean;
    isMenuOnly: boolean;
    allowWhatsAppOrdering: boolean;
    whatsappNumber: string | null;
    instagramUrl: string | null;
    facebookUrl: string | null;
    tiktokUrl: string | null;
    websiteUrl: string | null;
  }>) {
    return prisma.tenant.update({
      where: { id: tenantId },
      data,
    });
  },

  async updateSlug(tenantId: string, newSlug: string) {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { slugLockedAt: true, createdAt: true },
    });

    if (!tenant) throw new Error("Tenant not found");

    // Slug policy: locked after 30 days from creation
    const thirtyDaysAfterCreation = new Date(tenant.createdAt);
    thirtyDaysAfterCreation.setDate(thirtyDaysAfterCreation.getDate() + 30);

    if (new Date() > thirtyDaysAfterCreation && tenant.slugLockedAt) {
      throw new Error("El slug ya no puede ser modificado. Contacta soporte.");
    }

    return prisma.tenant.update({
      where: { id: tenantId },
      data: {
        slug: newSlug,
        slugChangedAt: new Date(),
        slugLockedAt: new Date(),
      },
    });
  },

  async isSlugAvailable(slug: string, excludeTenantId?: string): Promise<boolean> {
    const existing = await prisma.tenant.findFirst({
      where: {
        slug,
        ...(excludeTenantId ? { NOT: { id: excludeTenantId } } : {}),
      },
      select: { id: true },
    });
    return !existing;
  },

  async checkNameAndSlugAvailability(name: string, slug: string): Promise<{
    isNameTaken: boolean;
    isSlugTaken: boolean;
    available: boolean;
  }> {
    const [byName, bySlug] = await Promise.all([
      prisma.tenant.findFirst({
        where: {
          name: {
            equals: name.trim(),
            mode: "insensitive",
          },
        },
        select: { id: true },
      }),
      prisma.tenant.findFirst({
        where: { slug },
        select: { id: true },
      }),
    ]);

    const isNameTaken = Boolean(byName);
    const isSlugTaken = Boolean(bySlug);
    return {
      isNameTaken,
      isSlugTaken,
      available: !isNameTaken && !isSlugTaken,
    };
  },

  async addWhatsappWaitlist(tenantId: string, email: string) {
    return prisma.tenant.update({
      where: { id: tenantId },
      data: { whatsappWaitlistEmail: email },
    });
  },

  async updateBusinessHours(
    tenantId: string,
    hours: Array<{ dayOfWeek: number; openTime: string; closeTime: string }>
  ) {
    return prisma.$transaction(async (tx) => {
      // Delete existing
      await tx.businessHour.deleteMany({
        where: { tenantId },
      });

      // Insert new
      if (hours.length > 0) {
        await tx.businessHour.createMany({
          data: hours.map((h) => ({
            tenantId,
            dayOfWeek: h.dayOfWeek,
            openTime: h.openTime,
            closeTime: h.closeTime,
          })),
        });
      }
    });
  },
};

