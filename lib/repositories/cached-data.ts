import { cache } from "react";
import { unstable_cache } from "next/cache";
import { tenantRepository } from "./tenant.repository";
import { menuRepository } from "./menu.repository";
import { landingRepository } from "./landing.repository";
import { planRepository } from "./plan.repository";
import { CACHE_TAGS, CACHE_TTL } from "@/lib/cache";
import { accessRepository } from "@/lib/repositories/access.repository";
import { schedulingRepository } from "@/lib/modules/scheduling/scheduling.repository";
import { resolveEnabledModules } from "@/lib/access/policy";
import { withTimeout } from "@/lib/async-guard";

/**
 * Level 1 Cache: Get public tenant profile by slug
 * Deduplicated per-request via React `cache()` and cached across requests via `unstable_cache`.
 */
export const getCachedTenantBySlug = cache(async (slug: string) => {
  const fetcher = unstable_cache(
    async (s: string) => {
      return withTimeout(tenantRepository.findBySlug(s), 15000, `tenant:${s}`);
    },
    [`cached-tenant-${slug}`],
    {
      tags: [CACHE_TAGS.tenantSlug(slug)],
      revalidate: CACHE_TTL.tenantProfile,
    }
  );
  return fetcher(slug);
});

/**
 * Level 1 Cache: Get public menu items & categories by tenant ID
 * Deduplicated per-request via React `cache()` and cached across requests via `unstable_cache`.
 */
export const getCachedPublicMenu = cache(async (tenantId: string) => {
  const fetcher = unstable_cache(
    async (tId: string) => {
      return withTimeout(menuRepository.getPublicMenu(tId), 15000, `menu:${tId}`);
    },
    [`cached-menu-${tenantId}`],
    {
      tags: [CACHE_TAGS.menuTenantId(tenantId)],
      revalidate: CACHE_TTL.publicMenu,
    }
  );
  return fetcher(tenantId);
});

/**
 * Level 1 Cache: Get public landing configuration (template, hero, slides, theme)
 * Deduplicated per-request via React `cache()` and cached across requests via `unstable_cache`.
 */
export const getCachedPublicLanding = cache(async (tenantId: string) => {
  const fetcher = unstable_cache(
    async (tId: string) => {
      return withTimeout(landingRepository.getPublicLanding(tId), 15000, `landing:${tId}`);
    },
    [`cached-landing-${tenantId}`],
    {
      tags: [CACHE_TAGS.landingTenantId(tenantId)],
      revalidate: CACHE_TTL.publicMenu,
    }
  );
  return fetcher(tenantId);
});

/**
 * Level 2 Cache: Get all active SaaS subscription plans
 * Cached globally with tag 'saas-plans' for 24 hours
 */
export const getCachedPlans = unstable_cache(
  async () => {
    return planRepository.findAllActive();
  },
  ["cached-all-plans"],
  {
    tags: [CACHE_TAGS.plans],
    revalidate: CACHE_TTL.plans,
  }
);

/**
 * Whether the store accepts online appointments (agenda module on + public booking mode).
 * Invalidated with the tenant-access tag when modules or agenda settings change.
 */
export const getCachedOnlineBookingEnabled = cache(async (tenantId: string) => {
  const fetcher = unstable_cache(
    async (tId: string) => {
      const [rows, settings] = await Promise.all([
        accessRepository.findAccessRows(tId, null),
        schedulingRepository.getSettings(tId),
      ]);
      return resolveEnabledModules(rows.overrides).includes("scheduling") && settings.bookingMode === "PUBLIC";
    },
    [`online-booking-${tenantId}`],
    { tags: [CACHE_TAGS.tenantAccess(tenantId)], revalidate: CACHE_TTL.tenantProfile }
  );
  try {
    return await fetcher(tenantId);
  } catch {
    return false;
  }
});
