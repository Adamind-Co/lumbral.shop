import { revalidateTag, revalidatePath } from "next/cache";

/**
 * Standardized Cache Tags for Next.js Data Cache
 */
export const CACHE_TAGS = {
  tenantSlug: (slug: string) => `tenant:${slug}`,
  menuTenantId: (tenantId: string) => `menu:${tenantId}`,
  landingTenantId: (tenantId: string) => `landing:${tenantId}`,
  analyticsTenantId: (tenantId: string) => `analytics:${tenantId}`,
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
    revalidateTag(CACHE_TAGS.tenantSlug(slug), "default");
    revalidatePath(`/${slug}`, "page");
    revalidatePath(`/${slug}/a/[productSlug]`, "page");
  } catch (error) {
    console.error(`Failed to revalidate tenant cache for slug: ${slug}`, error);
  }
}

/**
 * On-demand revalidation helper when menu items, categories, or modifiers change
 */
export function revalidateMenuCache(tenantId: string, slug?: string) {
  try {
    revalidateTag(CACHE_TAGS.menuTenantId(tenantId), "default");
    if (slug) {
      revalidateTag(CACHE_TAGS.tenantSlug(slug), "default");
      revalidatePath(`/${slug}`, "page");
      revalidatePath(`/${slug}/a/[productSlug]`, "page");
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
    revalidateTag(CACHE_TAGS.landingTenantId(tenantId), "default");
    if (slug) {
      revalidateTag(CACHE_TAGS.tenantSlug(slug), "default");
      revalidatePath(`/${slug}`, "page");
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
    revalidateTag(CACHE_TAGS.plans, "default");
  } catch (error) {
    console.error("Failed to revalidate plans cache", error);
  }
}

/**
 * Revalidate global payment methods catalog cache across storefronts and editor
 */
export function revalidatePaymentMethodsCache() {
  try {
    revalidateTag(CACHE_TAGS.paymentMethods, "default");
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
    revalidateTag(CACHE_TAGS.analyticsTenantId(tenantId), "default");
    revalidatePath("/dashboard/analitica", "page");
  revalidatePath("/analytics", "page");
  } catch (error) {
    if (process.env.NODE_ENV !== "test") {
      console.error(`Failed to revalidate analytics cache for tenantId: ${tenantId}`, error);
    }
  }
}
