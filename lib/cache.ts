import { revalidateTag, revalidatePath } from "next/cache";

/**
 * Standardized Cache Tags for Next.js Data Cache
 */
export const CACHE_TAGS = {
  tenantSlug: (slug: string) => `tenant:${slug}`,
  tenantMetaById: (tenantId: string) => `tenant-meta:${tenantId}`,
  menuTenantId: (tenantId: string) => `menu:${tenantId}`,
  landingTenantId: (tenantId: string) => `landing:${tenantId}`,
  analyticsTenantId: (tenantId: string) => `analytics:${tenantId}`,
  tenantAccess: (tenantId: string) => `tenant-access:${tenantId}`,
  plans: "saas-plans",
  paymentMethods: "platform-payment-methods",
};

/**
 * Standardized Cache TTLs (in seconds) based on Criticality Level
 */
export const CACHE_TTL = {
  /** Level 1: Public Menu & Tenant Info - 5 minutes with on-demand revalidation */
  publicMenu: 300,
  /** Level 1: Tenant Profile - 5 minutes with on-demand revalidation */
  tenantProfile: 300,
  /** Level 1.5: Pre-aggregated Behavioral Analytics Report - 5 minutes */
  analyticsReport: 300,
  /** Level 2: SaaS Plans & Feature Limits - 24 hours */
  plans: 86400,
};

/**
 * On-demand revalidation helper when tenant settings/profile change
 */
export function revalidateTenantCache(slug: string) {
  try {
    revalidateTag(CACHE_TAGS.tenantSlug(slug), { expire: 0 });
    revalidatePath(`/${slug}`, "layout");
    revalidatePath("/[slug]/a/[productSlug]", "page");
  } catch (error) {
    console.error(`Failed to revalidate tenant cache for slug: ${slug}`, error);
  }
}

export function revalidateTenantMetaCache(tenantId: string) {
  try {
    revalidateTag(CACHE_TAGS.tenantMetaById(tenantId), { expire: 0 });
  } catch (error) {
    console.error(`Failed to revalidate tenant meta cache for tenantId: ${tenantId}`, error);
  }
}

/**
 * On-demand revalidation helper when menu items, categories, or modifiers change
 */
export function revalidateMenuCache(tenantId: string, slug?: string) {
  try {
    revalidateTag(CACHE_TAGS.menuTenantId(tenantId), { expire: 0 });
    if (slug) {
      revalidateTag(CACHE_TAGS.tenantSlug(slug), { expire: 0 });
      revalidatePath(`/${slug}`, "layout");
      revalidatePath("/[slug]/a/[productSlug]", "page");
    }
  } catch (error) {
    console.error(`Failed to revalidate menu cache for tenantId: ${tenantId}`, error);
  }
}

/**
 * On-demand revalidation helper when landing template, hero, or slides are published
 */
export function revalidateLandingCache(tenantId: string, slug?: string) {
  try {
    revalidateTag(CACHE_TAGS.landingTenantId(tenantId), { expire: 0 });
    if (slug) {
      revalidateTag(CACHE_TAGS.tenantSlug(slug), { expire: 0 });
      revalidatePath(`/${slug}`, "layout");
    }
  } catch (error) {
    console.error(`Failed to revalidate landing cache for tenantId: ${tenantId}`, error);
  }
}

/**
 * Revalidate SaaS subscription plans cache
 */
export function revalidatePlansCache() {
  try {
    revalidateTag(CACHE_TAGS.plans, { expire: 0 });
  } catch (error) {
    console.error("Failed to revalidate plans cache", error);
  }
}

/**
 * Revalidate global payment methods catalog cache across storefronts and editor
 */
export function revalidatePaymentMethodsCache() {
  try {
    revalidateTag(CACHE_TAGS.paymentMethods, { expire: 0 });
    revalidatePath("/a/g/s", "page");
    revalidatePath("/dashboard/tienda/diseno", "page");
    revalidatePath("/landing", "page");
  } catch (error) {
    console.error("Failed to revalidate payment methods cache", error);
  }
}

/**
 * Revalidate pre-aggregated behavioral analytics report cache for a tenant
 */
export function revalidateAnalyticsCache(tenantId: string) {
  try {
    revalidateTag(CACHE_TAGS.analyticsTenantId(tenantId), { expire: 0 });
    revalidatePath("/dashboard/analitica", "page");
    revalidatePath("/analytics", "page");
  } catch (error) {
    if (process.env.NODE_ENV !== "test") {
      console.error(`Failed to revalidate analytics cache for tenantId: ${tenantId}`, error);
    }
  }
}

/** Invalidate module/role access snapshots after superadmin or team changes. */
export function revalidateTenantAccessCache(tenantId: string) {
  try {
    revalidateTag(CACHE_TAGS.tenantAccess(tenantId), { expire: 0 });
  } catch (error) {
    console.error(`Failed to revalidate tenant access cache for tenantId: ${tenantId}`, error);
  }
}
