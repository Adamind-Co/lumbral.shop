import "server-only";
import { cache } from "react";
import {
  getCachedOnlineBookingEnabled,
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
  slug?: string | null;
  subscription?: {
    status?: string | null;
    currentPeriodStart?: Date | string | null;
    currentPeriodEnd?: Date | string | null;
    plan?: { key?: string | null } | null;
  } | null;
}): boolean {
  if (!tenant.subscription) {
    return tenant.slug !== "luma-platform";
  }
  const sub = tenant.subscription;
  const planKey = sub.plan?.key ?? "EMPRENDEDOR";
  const status = (sub.status || "ACTIVE").toUpperCase();

  if (status === "SUSPENDED" || status === "CANCELLED" || status === "EXPIRED" || status === "PAST_DUE") {
    return true;
  }

  const calc = calculateSubscriptionTime({
    currentPeriodStart: sub.currentPeriodStart,
    currentPeriodEnd: sub.currentPeriodEnd,
    status: sub.status,
    planKey,
  });
  return Boolean(calc.isLockedOut);
}

function withBookingUrl(context: LumaTenantContext, enabled: boolean): LumaTenantContext {
  return enabled ? { ...context, onlineBookingUrl: `/${context.slug}/agendar` } : context;
}

export type StorefrontLookupResult =
  | { status: "active"; data: StorefrontPageData }
  | { status: "paused"; storeName: string }
  | { status: "not_found" };

export type StorefrontProductLookupResult =
  | { status: "active"; data: StorefrontProductData }
  | { status: "paused"; storeName: string }
  | { status: "not_found" };

async function resolveStorefrontLanding(
  tenant: NonNullable<Awaited<ReturnType<typeof getCachedTenantBySlug>>>,
  landing: Awaited<ReturnType<typeof getCachedPublicLanding>>
) {
  return paymentMethodRepository.enrichLandingPayload(
    landing ??
      buildDefaultLandingPayload(
        tenant.name,
        tenant.brandColor ?? "#4F46E5",
        tenant.accentColor ?? "#0D9488"
      )
  );
}

/**
 * Resolves a public storefront lookup distinguishing between missing slug and paused/locked tenant.
 */
export const getStorefrontLookup = cache(
  async (slug: string): Promise<StorefrontLookupResult> => {
    const tenant = await getCachedTenantBySlug(slug);
    if (!tenant) return { status: "not_found" };
    if (!tenant.isActive || isTenantSubscriptionLockedOut(tenant)) {
      return { status: "paused", storeName: tenant.name };
    }

    const [menu, landing, bookingEnabled] = await Promise.all([
      getCachedPublicMenu(tenant.id),
      getCachedPublicLanding(tenant.id),
      getCachedOnlineBookingEnabled(tenant.id),
    ]);

    const fullCategories = buildCatalogCategoriesFromMenu(menu);
    const categories = projectLightCategories(fullCategories);
    const tenantContext = withBookingUrl(buildLumaTenantContext(tenant), bookingEnabled);
    const resolvedLanding = await resolveStorefrontLanding(tenant, landing);

    return {
      status: "active",
      data: {
        tenant: tenantContext,
        landing: resolvedLanding,
        categories,
      },
    };
  }
);

/**
 * Unified cached storefront loader for /[slug].
 * Deduplicates per-request via React `cache()` and uses tag-cached repository calls underneath.
 * Projects lightweight catalog cards to minimize RSC payload size on the buyer's device.
 */
export const getStorefrontData = cache(
  async (slug: string): Promise<StorefrontPageData | null> => {
    const lookup = await getStorefrontLookup(slug);
    return lookup.status === "active" ? lookup.data : null;
  }
);

/**
 * Resolves a public product detail lookup distinguishing missing slug/product vs paused tenant.
 */
export const getStorefrontProductLookup = cache(
  async (slug: string, productSlug: string): Promise<StorefrontProductLookupResult> => {
    const tenant = await getCachedTenantBySlug(slug);
    if (!tenant) return { status: "not_found" };
    if (!tenant.isActive || isTenantSubscriptionLockedOut(tenant)) {
      return { status: "paused", storeName: tenant.name };
    }

    const [menu, landing, bookingEnabled] = await Promise.all([
      getCachedPublicMenu(tenant.id),
      getCachedPublicLanding(tenant.id),
      getCachedOnlineBookingEnabled(tenant.id),
    ]);

    const categories = buildCatalogCategoriesFromMenu(menu);
    const allItems = flattenCatalogItems(categories);
    const matched = findCatalogItemBySlug(allItems, productSlug);
    if (!matched) return { status: "not_found" };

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

    const resolvedLanding = await resolveStorefrontLanding(tenant, landing);

    return {
      status: "active",
      data: {
        tenant: withBookingUrl(buildLumaTenantContext(tenant), bookingEnabled),
        landing: resolvedLanding,
        item: matched,
        relatedItems,
      },
    };
  }
);

/**
 * Unified cached product detail loader for /[slug]/a/[productSlug].
 */
export const getStorefrontProductData = cache(
  async (slug: string, productSlug: string): Promise<StorefrontProductData | null> => {
    const lookup = await getStorefrontProductLookup(slug, productSlug);
    return lookup.status === "active" ? lookup.data : null;
  }
);
