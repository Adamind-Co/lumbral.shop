import type { Prisma } from "../../generated/prisma/client";
import { withPublicStorefront, withTenant } from "@/lib/db/rls";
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
    const config = await withPublicStorefront(tenantId, (tx) =>
      tx.landingConfig.findUnique({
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
      })
    );

    if (!config || !config.isPublished) return null;

    return validateAndSanitizeLandingPayload(normalizeLandingPayload(config));
  },

  /**
   * Fetch for the mobile-first visual editor.
   * Prefers draftConfig if present, otherwise falls back to published state (or defaults).
   */
  async getEditorLanding(tenantId: string): Promise<{
    payload: LandingPayload;
    publishedPayload: LandingPayload | null;
    hasDraft: boolean;
    publishedAt: Date | null;
  }> {
    const config = await withTenant(tenantId, (tx) =>
      tx.landingConfig.findUnique({
        where: { tenantId },
        select: {
          templateId: true,
          heroConfig: true,
          slidesConfig: true,
          themeConfig: true,
          sectionsConfig: true,
          settingsConfig: true,
          draftConfig: true,
          isPublished: true,
          publishedAt: true,
        },
      })
    );

    if (!config) {
      return {
        payload: buildDefaultLandingPayload(),
        publishedPayload: null,
        hasDraft: false,
        publishedAt: null,
      };
    }

    const publishedPayload = config.isPublished
      ? normalizeLandingPayload(config)
      : null;

    if (config.draftConfig && typeof config.draftConfig === "object") {
      const draftObj = config.draftConfig as Partial<LandingPayload>;
      const settings = config.settingsConfig;
      const savedFooter = settings && typeof settings === "object" && !Array.isArray(settings)
        ? settings.footerConfig
        : undefined;
      return {
        payload: normalizeLandingPayload({
          ...draftObj,
          footerConfig: savedFooter ?? draftObj.footerConfig,
          settingsConfig: config.settingsConfig,
        }),
        publishedPayload,
        hasDraft: true,
        publishedAt: config.publishedAt,
      };
    }

    return {
      payload: normalizeLandingPayload(config),
      publishedPayload,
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
    return withTenant(tenantId, async (tx) => {
      const existing = await tx.landingConfig.findUnique({
        where: { tenantId },
        select: { settingsConfig: true },
      });
      const prevSettings =
        existing?.settingsConfig &&
        typeof existing.settingsConfig === "object" &&
        !Array.isArray(existing.settingsConfig)
          ? (existing.settingsConfig as Record<string, unknown>)
          : {};
      const preservedFooter =
        prevSettings.footerConfig && typeof prevSettings.footerConfig === "object"
          ? prevSettings.footerConfig
          : normalized.footerConfig;

      return tx.landingConfig.upsert({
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
            footerConfig: preservedFooter,
          } as unknown as Prisma.InputJsonValue,
          draftConfig: normalized as unknown as Prisma.InputJsonValue,
          isPublished: false,
        },
        update: {
          draftConfig: normalized as unknown as Prisma.InputJsonValue,
        },
      });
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
    return withTenant(tenantId, async (tx) => {
      const existing = await tx.landingConfig.findUnique({
        where: { tenantId },
        select: { settingsConfig: true },
      });
      const prevSettings =
        existing?.settingsConfig &&
        typeof existing.settingsConfig === "object" &&
        !Array.isArray(existing.settingsConfig)
          ? (existing.settingsConfig as Record<string, unknown>)
          : {};
      const preservedFooter =
        prevSettings.footerConfig && typeof prevSettings.footerConfig === "object"
          ? prevSettings.footerConfig
          : normalized.footerConfig;
      const nextSettings = {
        ...prevSettings,
        popupConfig: normalized.popupConfig,
        footerConfig: preservedFooter,
      };

      return tx.landingConfig.upsert({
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
    });
  },

  /**
   * Discards unpublished mobile edits and reverts to the live version.
   */
  async discardDraft(tenantId: string) {
    return withTenant(tenantId, (tx) =>
      tx.landingConfig.update({
        where: { tenantId },
        data: {
          draftConfig: null as unknown as Prisma.NullableJsonNullValueInput,
        },
      })
    );
  },

  /**
   * Updates payment methods independently from the visual design draft.
   * Syncs both live settingsConfig.footerConfig and draftConfig.footerConfig (if present).
   */
  async updatePaymentMethods(
    tenantId: string,
    footerConfig: LandingPayload["footerConfig"]
  ) {
    return withTenant(tenantId, async (tx) => {
      const existing = await tx.landingConfig.findUnique({
        where: { tenantId },
        select: { settingsConfig: true, draftConfig: true },
      });

      const prevSettings =
        existing?.settingsConfig &&
        typeof existing.settingsConfig === "object" &&
        !Array.isArray(existing.settingsConfig)
          ? (existing.settingsConfig as Record<string, unknown>)
          : {};

      const nextSettings = {
        ...prevSettings,
        footerConfig,
      };

      const nextDraft =
        existing?.draftConfig &&
        typeof existing.draftConfig === "object" &&
        !Array.isArray(existing.draftConfig)
          ? {
              ...(existing.draftConfig as Record<string, unknown>),
              footerConfig,
            }
          : undefined;

      if (!existing) {
        const defaults = buildDefaultLandingPayload();
        return tx.landingConfig.create({
          data: {
            tenantId,
            templateId: defaults.templateId,
            heroConfig: defaults.heroConfig as unknown as Prisma.InputJsonValue,
            slidesConfig: defaults.slidesConfig as unknown as Prisma.InputJsonValue,
            themeConfig: defaults.themeConfig as unknown as Prisma.InputJsonValue,
            sectionsConfig: defaults.sectionsConfig as unknown as Prisma.InputJsonValue,
            settingsConfig: {
              popupConfig: defaults.popupConfig,
              footerConfig,
            } as unknown as Prisma.InputJsonValue,
            isPublished: false,
          },
        });
      }

      return tx.landingConfig.update({
        where: { tenantId },
        data: {
          settingsConfig: nextSettings as unknown as Prisma.InputJsonValue,
          ...(nextDraft
            ? { draftConfig: nextDraft as unknown as Prisma.InputJsonValue }
            : {}),
        },
      });
    });
  },
};
