import "server-only";
import { cache } from "react";
import {
  getCachedPublicLanding,
  getCachedPublicMenu,
  getCachedTenantBySlug,
} from "@/lib/repositories/cached-data";
import { paymentMethodRepository } from "@/lib/repositories/payment-method.repository";
import { buildDefaultLandingPayload, type LandingPayload } from "@/lib/types/landing";
import {
  buildCatalogCategoriesFromMenu,
  flattenCatalogItems,
} from "@/lib/storefront/catalog-serializer";
import { buildLumaTenantContext } from "@/lib/storefront/tenant-context";
import { calculateSubscriptionTime } from "@/lib/subscription-utils";
import { findCatalogItemBySlug } from "@/lib/slug";
import type {
  LumaCatalogCategory,
  LumaCatalogItem,
  LumaTenantContext,
} from "@/luma_templates/contracts";

export interface StorefrontPageData {
  tenant: LumaTenantContext;
  landing: LandingPayload;
  categories: LumaCatalogCategory[];
}

export interface StorefrontProductData {
  tenant: LumaTenantContext;
  landing: LandingPayload;
  item: LumaCatalogItem;
  relatedItems: LumaCatalogItem[];
}

function projectLightItem(item: LumaCatalogItem): LumaCatalogItem {
  const requiresOptionSelection = Boolean(
    item.modifierGroups?.some((g) => g.isRequired || g.minSelections > 0)
  );
  const photoCount = item.images?.length ?? (item.imageUrl ? 1 : 0);

  return {
    id: item.id,
    slug: item.slug,
    name: item.name,
    description: item.description,
    price: item.price,
    compareAtPrice: item.compareAtPrice ?? null,
    imageUrl: item.imageUrl,
    // Keep only up to 2 placeholders for photoCount badge without shipping full gallery URLs on home
    images: photoCount > 1 ? [item.imageUrl ?? "", ...Array(photoCount - 1).fill("")] : undefined,
    photoCount,
    discount: item.discount ?? null,
    details: null,
    categoryId: item.categoryId,
    categoryName: item.categoryName,
    subcategoryId: item.subcategoryId ?? null,
    subcategoryName: item.subcategoryName ?? null,
    isAvailable: item.isAvailable,
    isHighlighted: item.isHighlighted,
    requiresOptionSelection,
    modifierGroups: undefined,
  };
}

function projectLightCategories(categories: LumaCatalogCategory[]): LumaCatalogCategory[] {
  return categories.map((cat) => ({
    ...cat,
    items: cat.items.map(projectLightItem),
    subcategories: (cat.subcategories ?? []).map((sub) => ({
      ...sub,
      items: sub.items.map(projectLightItem),
    })),
  }));
}

export function isTenantSubscriptionLockedOut(tenant: {
  subscription?: {
    status?: string | null;
    currentPeriodStart?: Date | string | null;
    currentPeriodEnd?: Date | string | null;
    trialEndsAt?: Date | string | null;
    plan?: { key?: string | null } | null;
  } | null;
}): boolean {
  if (!tenant.subscription) return false;
  const sub = tenant.subscription;
  const planKey = sub.plan?.key ?? "EMPRENDEDOR";
  const status = (sub.status || "ACTIVE").toUpperCase();
  if (planKey === "EMPRENDEDOR" && status !== "CANCELLED") return false;

  const calc = calculateSubscriptionTime({
    currentPeriodStart: sub.currentPeriodStart,
    currentPeriodEnd: sub.currentPeriodEnd,
    trialEndsAt: sub.trialEndsAt,
    status: sub.status,
    planKey,
  });
  return Boolean(calc.isLockedOut);
}

/**
 * Unified cached storefront loader for /[slug].
 * Deduplicates per-request via React `cache()` and uses tag-cached repository calls underneath.
 * Projects lightweight catalog cards to minimize RSC payload size on the buyer's device.
 */
export const getStorefrontData = cache(
  async (slug: string): Promise<StorefrontPageData | null> => {
    const tenant = await getCachedTenantBySlug(slug);
    if (!tenant || !tenant.isActive || isTenantSubscriptionLockedOut(tenant)) return null;

    const [menu, landing] = await Promise.all([
      getCachedPublicMenu(tenant.id),
      getCachedPublicLanding(tenant.id),
    ]);

    const fullCategories = buildCatalogCategoriesFromMenu(menu);
    const categories = projectLightCategories(fullCategories);
    const tenantContext = buildLumaTenantContext(tenant);

    const resolvedLanding = await paymentMethodRepository.enrichLandingPayload(
      landing ??
        buildDefaultLandingPayload(
          tenant.name,
          tenant.brandColor ?? "#4F46E5",
          tenant.accentColor ?? "#0D9488"
        )
    );

    return {
      tenant: tenantContext,
      landing: resolvedLanding,
      categories,
    };
  }
);

/**
 * Unified cached product detail loader for /[slug]/a/[productSlug].
 */
export const getStorefrontProductData = cache(
  async (slug: string, productSlug: string): Promise<StorefrontProductData | null> => {
    const tenant = await getCachedTenantBySlug(slug);
    if (!tenant || !tenant.isActive || isTenantSubscriptionLockedOut(tenant)) return null;

    const [menu, landing] = await Promise.all([
      getCachedPublicMenu(tenant.id),
      getCachedPublicLanding(tenant.id),
    ]);

    const categories = buildCatalogCategoriesFromMenu(menu);
    const allItems = flattenCatalogItems(categories);
    const matched = findCatalogItemBySlug(allItems, productSlug);
    if (!matched) return null;

    const relatedItems = allItems
      .filter(
        (candidate) =>
          candidate.id !== matched.id &&
          (candidate.subcategoryId && matched.subcategoryId
            ? candidate.subcategoryId === matched.subcategoryId
            : candidate.categoryId === matched.categoryId)
      )
      .slice(0, 4)
      .map(projectLightItem);

    const resolvedLanding = await paymentMethodRepository.enrichLandingPayload(
      landing ??
        buildDefaultLandingPayload(
          tenant.name,
          tenant.brandColor ?? "#4F46E5",
          tenant.accentColor ?? "#0D9488"
        )
    );

    return {
      tenant: buildLumaTenantContext(tenant),
      landing: resolvedLanding,
      item: matched,
      relatedItems,
    };
  }
);
