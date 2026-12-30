import "server-only";
import { withPlatformAdmin } from "@/lib/db/rls";
import { isTenantSubscriptionLockedOut } from "@/lib/storefront/storefront-data";
import { isReservedSlug } from "@/lib/slug";

const MAX_STORES = 40000;

/**
 * Slugs of the stores the public can actually see (active and not locked out).
 * One cheap query: no per-store catalog reads.
 */
export async function listSitemapStoreSlugs(): Promise<string[]> {
  const tenants = await withPlatformAdmin((tx) =>
    tx.tenant.findMany({
      where: { isActive: true },
      orderBy: { createdAt: "asc" },
      take: MAX_STORES,
      select: {
        slug: true,
        subscription: {
          select: {
            status: true,
            currentPeriodStart: true,
            currentPeriodEnd: true,
            plan: { select: { key: true } },
          },
        },
      },
    })
  );

  return tenants
    .filter((t) => !isReservedSlug(t.slug) && !isTenantSubscriptionLockedOut(t))
    .map((t) => t.slug);
}
