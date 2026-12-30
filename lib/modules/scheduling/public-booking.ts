import "server-only";
import { getCachedTenantBySlug } from "@/lib/repositories/cached-data";
import { isTenantSubscriptionLockedOut } from "@/lib/storefront/storefront-data";
import { accessRepository } from "@/lib/repositories/access.repository";
import { resolveEnabledModules } from "@/lib/access/policy";
import { resolveTimeZone } from "@/lib/time/zoned";
import { schedulingRepository } from "./scheduling.repository";
import { resolveSubjectLabel } from "./agenda-data";

export type PublicBookingContext =
  | {
      ok: true;
      tenant: { id: string; name: string; slug: string; logoUrl: string | null; brandColor: string; whatsappNumber: string | null };
      timeZone: string;
      /** The store has the follow-up module, where waitlist requests are read */
      acceptsWaitlist: boolean;
      settings: Awaited<ReturnType<typeof schedulingRepository.getSettings>>;
      subjectProfile: ReturnType<typeof resolveSubjectLabel>;
    }
  | { ok: false; reason: "not_found" | "paused" | "disabled"; storeName?: string; whatsappNumber?: string | null };

/**
 * Resolves a store for public booking: it must exist, be active, have the agenda
 * module enabled by the platform, and have chosen to accept online bookings.
 */
export async function resolvePublicBooking(slug: string): Promise<PublicBookingContext> {
  const tenant = await getCachedTenantBySlug(slug);
  if (!tenant) return { ok: false, reason: "not_found" };
  if (!tenant.isActive || isTenantSubscriptionLockedOut(tenant)) {
    return { ok: false, reason: "paused", storeName: tenant.name };
  }
  const [rows, settings, inputs] = await Promise.all([
    accessRepository.findAccessRows(tenant.id, null),
    schedulingRepository.getSettings(tenant.id),
    schedulingRepository.getAvailabilityInputs(tenant.id),
  ]);
  const modules = resolveEnabledModules(rows.overrides);
  if (!modules.includes("scheduling") || settings.bookingMode !== "PUBLIC") {
    return { ok: false, reason: "disabled", storeName: tenant.name, whatsappNumber: tenant.whatsappNumber ?? null };
  }
  return {
    ok: true,
    tenant: {
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      logoUrl: tenant.logoUrl ?? null,
      brandColor: tenant.brandColor ?? "#4F46E5",
      whatsappNumber: tenant.whatsappNumber ?? null,
    },
    acceptsWaitlist: modules.includes("followup"),
    timeZone: resolveTimeZone(inputs.tenant?.timezone),
    settings,
    subjectProfile: resolveSubjectLabel(settings.subjectKind, inputs.tenant?.businessCategory, inputs.tenant?.landingConfig?.templateId),
  };
}
