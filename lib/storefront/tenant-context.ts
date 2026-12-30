import { isStoreOpenNow } from "@/lib/utils";
import { sanitizeSafeUrl } from "@/lib/storefront/core/landing-schema";
import type { LumaTenantContext } from "@/luma_templates/contracts";

interface TenantSource {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  logoUrl: string | null;
  coverUrl: string | null;
  shareImageUrl?: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  brandColor: string | null;
  instagramUrl: string | null;
  facebookUrl: string | null;
  tiktokUrl: string | null;
  websiteUrl: string | null;
  timezone: string;
  allowTakeout: boolean;
  allowDelivery: boolean;
  allowWhatsAppOrdering: boolean;
  whatsappNumber: string | null;
  businessHours: Array<{ dayOfWeek: number; openTime: string; closeTime: string }>;
  subscription?: { plan?: { key: string } | null } | null;
}

/**
 * Normalizes a Prisma tenant record into the plain JSON LumaTenantContext contract.
 */
export function buildLumaTenantContext(tenant: TenantSource): LumaTenantContext {
  const planKey = tenant.subscription?.plan?.key ?? "EMPRENDEDOR";
  const whatsappOrderingEnabled = Boolean(
    tenant.allowWhatsAppOrdering || tenant.whatsappNumber || tenant.phone
  );

  const isStoreOpen = isStoreOpenNow(tenant.businessHours, tenant.timezone);
  const cleanPhone = (tenant.whatsappNumber || tenant.phone || "").replace(/\D/g, "");
  const whatsappUrl = cleanPhone ? `https://wa.me/${cleanPhone}` : undefined;

  return {
    id: tenant.id,
    slug: tenant.slug,
    name: tenant.name,
    description: tenant.description ?? null,
    logoUrl: sanitizeSafeUrl(tenant.logoUrl) ?? null,
    coverUrl: sanitizeSafeUrl(tenant.coverUrl) ?? null,
    shareImageUrl: sanitizeSafeUrl(tenant.shareImageUrl) ?? null,
    phone: tenant.phone ?? null,
    address: tenant.address ?? null,
    city: tenant.city ?? null,
    brandColor: tenant.brandColor ?? "#0B3B2E",
    instagramUrl: sanitizeSafeUrl(tenant.instagramUrl) ?? null,
    facebookUrl: sanitizeSafeUrl(tenant.facebookUrl) ?? null,
    tiktokUrl: sanitizeSafeUrl(tenant.tiktokUrl) ?? null,
    websiteUrl: sanitizeSafeUrl(tenant.websiteUrl) ?? null,
    planKey,
    isMenuOnly: false,
    isPlanMenuOnly: false,
    allowTakeout: tenant.allowTakeout,
    allowDelivery: tenant.allowDelivery,
    allowWhatsAppOrdering: whatsappOrderingEnabled,
    whatsappNumber: tenant.whatsappNumber ?? tenant.phone ?? null,
    whatsappUrl,
    timezone: tenant.timezone || "America/Bogota",
    isStoreOpen,
    businessHours: tenant.businessHours.map((h) => ({
      dayOfWeek: h.dayOfWeek,
      openTime: h.openTime,
      closeTime: h.closeTime,
    })),
  };
}
