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
        // Internal: storefront pages never need the WAHA session name
        omit: { whatsappSession: true },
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
      const [existing, retired] = await Promise.all([
        tx.tenant.findFirst({
          where: {
            slug,
            ...(excludeTenantId ? { NOT: { id: excludeTenantId } } : {}),
          },
          select: { id: true },
        }),
        // A retired slug stays reserved for its former owner so old links cannot be hijacked
        tx.tenantSlugHistory.findFirst({
          where: {
            slug,
            ...(excludeTenantId ? { NOT: { tenantId: excludeTenantId } } : {}),
          },
          select: { id: true },
        }),
      ]);
      return !existing && !retired;
    });
  },

  /**
   * Current slug for a retired one, or null. Used to 301 old store links to the new URL.
   */
  async findCurrentSlugForRetired(oldSlug: string): Promise<string | null> {
    return withPublicStorefront(null, async (tx) => {
      const row = await tx.tenantSlugHistory.findUnique({
        where: { slug: oldSlug },
        select: { tenant: { select: { slug: true } } },
      });
      return row?.tenant.slug ?? null;
    });
  },

  /**
   * Renames a store's public slug, keeping the old one in history so its links redirect (301).
   * Platform-admin only: callers must have verified the session first.
   */
  async changeSlug(tenantId: string, newSlug: string): Promise<{ oldSlug: string }> {
    return withPlatformAdmin(async (tx) => {
      const tenant = await tx.tenant.findUnique({
        where: { id: tenantId },
        select: { slug: true },
      });
      if (!tenant) throw new Error("Tienda no encontrada");
      if (tenant.slug === newSlug) return { oldSlug: tenant.slug };

      const [taken, retiredByOther] = await Promise.all([
        tx.tenant.findFirst({ where: { slug: newSlug }, select: { id: true } }),
        tx.tenantSlugHistory.findFirst({
          where: { slug: newSlug, NOT: { tenantId } },
          select: { id: true },
        }),
      ]);
      if (taken || retiredByOther) throw new Error("Ese enlace ya está en uso");

      // Returning to a former slug: it is live again, so it leaves the history
      await tx.tenantSlugHistory.deleteMany({ where: { tenantId, slug: newSlug } });
      await tx.tenantSlugHistory.create({ data: { tenantId, slug: tenant.slug } });
      await tx.tenant.update({ where: { id: tenantId }, data: { slug: newSlug } });
      return { oldSlug: tenant.slug };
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
      const [byName, bySlug, retiredSlug] = await Promise.all([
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
        tx.tenantSlugHistory.findFirst({
          where: { slug },
          select: { id: true },
        }),
      ]);

      const isNameTaken = Boolean(byName);
      const isSlugTaken = Boolean(bySlug) || Boolean(retiredSlug);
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
