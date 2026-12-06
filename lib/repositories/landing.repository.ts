import { prisma } from "@/lib/prisma";
import type { Prisma } from "../../generated/prisma/client";
import {
  buildDefaultLandingPayload,
  normalizeLandingPayload,
  type LandingPayload,
} from "@/lib/types/landing";
import { validateAndSanitizeLandingPayload } from "@/lib/storefront/core/landing-schema";

export const landingRepository = {
  /**
   * Single-query fetch for the public storefront.
   * Returns normalized published configuration, or null if not found.
   */
  async getPublicLanding(tenantId: string): Promise<LandingPayload | null> {
    const config = await prisma.landingConfig.findUnique({
      where: { tenantId },
      select: {
        templateId: true,
        heroConfig: true,
        slidesConfig: true,
        themeConfig: true,
        sectionsConfig: true,
        settingsConfig: true,
        isPublished: true,
      },
    });

    if (!config || !config.isPublished) return null;

    return validateAndSanitizeLandingPayload(normalizeLandingPayload(config));
  },

  /**
   * Fetch for the mobile-first visual editor.
   * Prefers draftConfig if present, otherwise falls back to published state (or defaults).
   */
  async getEditorLanding(tenantId: string): Promise<{
    payload: LandingPayload;
    hasDraft: boolean;
    publishedAt: Date | null;
  }> {
    const config = await prisma.landingConfig.findUnique({
      where: { tenantId },
      select: {
        templateId: true,
        heroConfig: true,
        slidesConfig: true,
        themeConfig: true,
        sectionsConfig: true,
        settingsConfig: true,
        draftConfig: true,
        publishedAt: true,
      },
    });

    if (!config) {
      return {
        payload: buildDefaultLandingPayload(),
        hasDraft: false,
        publishedAt: null,
      };
    }

    if (config.draftConfig && typeof config.draftConfig === "object") {
      const draftObj = config.draftConfig as Partial<LandingPayload>;
      return {
        payload: normalizeLandingPayload({
          ...draftObj,
          settingsConfig: config.settingsConfig,
        }),
        hasDraft: true,
        publishedAt: config.publishedAt,
      };
    }

    return {
      payload: normalizeLandingPayload(config),
      hasDraft: false,
      publishedAt: config.publishedAt,
    };
  },

  /**
   * Saves changes to the mobile draft buffer without affecting the live storefront.
   */
  async saveDraft(tenantId: string, payload: LandingPayload) {
    const rawNormalized = normalizeLandingPayload(payload);
    const normalized: LandingPayload = {
      ...rawNormalized,
      footerConfig: {
        showPaymentMethods: rawNormalized.footerConfig.showPaymentMethods,
        paymentMethods: rawNormalized.footerConfig.paymentMethods,
      },
    };
    const existing = await prisma.landingConfig.findUnique({
      where: { tenantId },
      select: { settingsConfig: true },
    });
    const prevSettings =
      existing?.settingsConfig &&
      typeof existing.settingsConfig === "object" &&
      !Array.isArray(existing.settingsConfig)
        ? (existing.settingsConfig as Record<string, unknown>)
        : {};

    return prisma.landingConfig.upsert({
      where: { tenantId },
      create: {
        tenantId,
        templateId: normalized.templateId,
        heroConfig: normalized.heroConfig as unknown as Prisma.InputJsonValue,
        slidesConfig: normalized.slidesConfig as unknown as Prisma.InputJsonValue,
        themeConfig: normalized.themeConfig as unknown as Prisma.InputJsonValue,
        sectionsConfig: normalized.sectionsConfig as unknown as Prisma.InputJsonValue,
        settingsConfig: {
          ...prevSettings,
          popupConfig: normalized.popupConfig,
          footerConfig: normalized.footerConfig,
        } as unknown as Prisma.InputJsonValue,
        draftConfig: normalized as unknown as Prisma.InputJsonValue,
        isPublished: false,
      },
      update: {
        draftConfig: normalized as unknown as Prisma.InputJsonValue,
      },
    });
  },

  /**
   * Atomically publishes the landing configuration and clears the draft buffer.
   */
  async publishLanding(tenantId: string, payload: LandingPayload) {
    const rawNormalized = normalizeLandingPayload(payload);
    const normalized: LandingPayload = {
      ...rawNormalized,
      footerConfig: {
        showPaymentMethods: rawNormalized.footerConfig.showPaymentMethods,
        paymentMethods: rawNormalized.footerConfig.paymentMethods,
      },
    };
    const now = new Date();
    const existing = await prisma.landingConfig.findUnique({
      where: { tenantId },
      select: { settingsConfig: true },
    });
    const prevSettings =
      existing?.settingsConfig &&
      typeof existing.settingsConfig === "object" &&
      !Array.isArray(existing.settingsConfig)
        ? (existing.settingsConfig as Record<string, unknown>)
        : {};
    const nextSettings = {
      ...prevSettings,
      popupConfig: normalized.popupConfig,
      footerConfig: normalized.footerConfig,
    };

    return prisma.landingConfig.upsert({
      where: { tenantId },
      create: {
        tenantId,
        templateId: normalized.templateId,
        heroConfig: normalized.heroConfig as unknown as Prisma.InputJsonValue,
        slidesConfig: normalized.slidesConfig as unknown as Prisma.InputJsonValue,
        themeConfig: normalized.themeConfig as unknown as Prisma.InputJsonValue,
        sectionsConfig: normalized.sectionsConfig as unknown as Prisma.InputJsonValue,
        settingsConfig: nextSettings as unknown as Prisma.InputJsonValue,
        draftConfig: undefined,
        isPublished: true,
        publishedAt: now,
      },
      update: {
        templateId: normalized.templateId,
        heroConfig: normalized.heroConfig as unknown as Prisma.InputJsonValue,
        slidesConfig: normalized.slidesConfig as unknown as Prisma.InputJsonValue,
        themeConfig: normalized.themeConfig as unknown as Prisma.InputJsonValue,
        sectionsConfig: normalized.sectionsConfig as unknown as Prisma.InputJsonValue,
        settingsConfig: nextSettings as unknown as Prisma.InputJsonValue,
        draftConfig: null as unknown as Prisma.NullableJsonNullValueInput,
        isPublished: true,
        publishedAt: now,
      },
    });
  },

  /**
   * Discards unpublished mobile edits and reverts to the live version.
   */
  async discardDraft(tenantId: string) {
    return prisma.landingConfig.update({
      where: { tenantId },
      data: {
        draftConfig: null as unknown as Prisma.NullableJsonNullValueInput,
      },
    });
  },
};
