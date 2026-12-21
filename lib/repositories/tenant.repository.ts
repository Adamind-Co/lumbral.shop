import { getEnv } from "@/lib/config/env";
import type { Prisma } from "../../generated/prisma/client";
import { withPlatformAdmin, withPublicStorefront, withTenant } from "@/lib/db/rls";
import { buildDefaultLandingPayload } from "@/lib/types/landing";
import { LUMA_TEMPLATES } from "@/lib/templates/registry";
import { templateAssetRepository } from "@/lib/repositories/template-asset.repository";
import { addDaysToDate } from "@/lib/subscription-utils";

/** Shared include to always load subscription -> plan and business hours */
const TENANT_INCLUDE = {
  subscription: {
    include: { plan: true },
  },
  businessHours: {
    orderBy: [
      { dayOfWeek: "asc" as const },
      { openTime: "asc" as const },
    ],
  },
};

export const tenantRepository = {
  async findBySlug(slug: string) {
    return withPublicStorefront(null, (tx) =>
      tx.tenant.findUnique({
        where: { slug },
        include: TENANT_INCLUDE,
      })
    );
  },

  async findById(id: string) {
    return withTenant(id, (tx) =>
      tx.tenant.findUnique({
        where: { id },
        include: TENANT_INCLUDE,
      })
    );
  },

  async findDashboardMetaById(id: string) {
    return withTenant(id, (tx) =>
      tx.tenant.findUnique({
        where: { id },
        select: {
          id: true,
          name: true,
          slug: true,
          logoUrl: true,
          isActive: true,
          subscription: {
            select: {
              status: true,
              currentPeriodStart: true,
              currentPeriodEnd: true,
              planId: true,
              plan: {
                select: {
                  id: true,
                  key: true,
                  label: true,
                  description: true,
                  priceMonthly: true,
                  defaultDays: true,
                  sortOrder: true,
                  isActive: true,
                },
              },
            },
          },
        },
      })
    );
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
  }) {
    const disabledIds = await templateAssetRepository.getDisabledTemplateIds();
    return withPlatformAdmin(async (tx) => {
      // New self-service registrations start on DEMO (fallback to EMPRENDEDOR if DEMO inactive)
      const initialPlan =
        (await tx.plan.findFirst({
          where: { key: "DEMO", isActive: true },
        })) ??
        (await tx.plan.findFirst({
          where: { isActive: true },
          orderBy: [{ sortOrder: "asc" }, { priceMonthly: "asc" }],
        }));

      if (!initialPlan) {
        throw new Error(
          "No hay ningún plan activo en la base de datos. Verifica los planes DEMO y EMPRENDEDOR."
        );
      }

      const tenant = await tx.tenant.create({
        data: {
          name: data.name,
          slug: data.slug,
          businessCategory: data.businessCategory || "GENERAL",
          country: data.country || getEnv().defaultCountry,
          phone: data.phone,
          whatsappNumber: data.phone || null,
          onboarding: data.onboarding ?? false,
        },
      });

      await tx.catalog.create({
        data: { tenantId: tenant.id, name: "Catálogo Principal" },
      });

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

      const now = new Date();
      const durationDays = Math.max(1, initialPlan.defaultDays || 7);
      const periodEnd = addDaysToDate(now, durationDays);

      await tx.subscription.create({
        data: {
          tenantId: tenant.id,
          planId: initialPlan.id,
          status: initialPlan.key === "DEMO" ? "TRIAL" : "ACTIVE",
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
        },
      });

      return tenant;
    });
  },

  async updateSettings(
    tenantId: string,
    data: Partial<{
      name: string;
      businessCategory: string;
      description: string | null;
      logoUrl: string | null;
      coverUrl: string | null;
      shareImageUrl: string | null;
      phone: string | null;
      address: string | null;
      city: string | null;
      country: string;
      onboarding: boolean;
      brandColor: string;
      accentColor: string;
      allowTakeout: boolean;
      allowDelivery: boolean;
      allowWhatsAppOrdering: boolean;
      whatsappNumber: string | null;
      instagramUrl: string | null;
      facebookUrl: string | null;
      tiktokUrl: string | null;
      websiteUrl: string | null;
    }>
  ) {
    return withTenant(tenantId, (tx) =>
      tx.tenant.update({
        where: { id: tenantId },
        data,
      })
    );
  },

  async isSlugAvailable(slug: string, excludeTenantId?: string): Promise<boolean> {
    return withPlatformAdmin(async (tx) => {
      const existing = await tx.tenant.findFirst({
        where: {
          slug,
          ...(excludeTenantId ? { NOT: { id: excludeTenantId } } : {}),
        },
        select: { id: true },
      });
      return !existing;
    });
  },

  async checkNameAndSlugAvailability(
    name: string,
    slug: string
  ): Promise<{
    isNameTaken: boolean;
    isSlugTaken: boolean;
    available: boolean;
  }> {
    return withPlatformAdmin(async (tx) => {
      const [byName, bySlug] = await Promise.all([
        tx.tenant.findFirst({
          where: {
            name: {
              equals: name.trim(),
              mode: "insensitive",
            },
          },
          select: { id: true },
        }),
        tx.tenant.findFirst({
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
    });
  },

  async updateBusinessHours(
    tenantId: string,
    hours: Array<{ dayOfWeek: number; openTime: string; closeTime: string }>
  ) {
    return withTenant(tenantId, async (tx) => {
      await tx.businessHour.deleteMany({
        where: { tenantId },
      });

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
