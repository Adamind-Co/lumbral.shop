import { isStoreOpenNow } from "@/lib/utils";
import type { LumaTenantContext } from "@/luma_templates/contracts";

interface TenantSource {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  logoUrl: string | null;
  coverUrl: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  brandColor: string | null;
  instagramUrl: string | null;
  facebookUrl: string | null;
  tiktokUrl: string | null;
  websiteUrl: string | null;
  timezone: string;
  isMenuOnly: boolean;
  allowTakeout: boolean;
  allowDelivery: boolean;
  allowWhatsAppOrdering: boolean;
  whatsappNumber: string | null;
  businessHours: Array<{ dayOfWeek: number; openTime: string; closeTime: string }>;
  subscription?: { plan?: { key: string } | null } | null;
  featureOverrides?: Array<{
    feature: string;
    value: string;
    expiresAt: Date | string | null;
  }>;
}

/**
 * Normalizes a Prisma tenant record into the plain JSON LumaTenantContext contract.
 */
export function buildLumaTenantContext(tenant: TenantSource): LumaTenantContext {
  const planKey = tenant.subscription?.plan?.key ?? "EMPRENDEDOR";
  const hasOrdersOverride = Boolean(
    tenant.featureOverrides?.some(
      (o) =>
        o.feature === "hasOrders" &&
        o.value === "true" &&
        (!o.expiresAt || new Date(o.expiresAt) > new Date())
    )
  );
  const isPlanMenuOnly = planKey === "EMPRENDEDOR" && !hasOrdersOverride;
  // El carrito por WhatsApp es parte central de todas las plantillas de Luma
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
    logoUrl: tenant.logoUrl ?? null,
    coverUrl: tenant.coverUrl ?? null,
    phone: tenant.phone ?? null,
    address: tenant.address ?? null,
    city: tenant.city ?? null,
    brandColor: tenant.brandColor ?? "#4F46E5",
    instagramUrl: tenant.instagramUrl ?? null,
    facebookUrl: tenant.facebookUrl ?? null,
    tiktokUrl: tenant.tiktokUrl ?? null,
    websiteUrl: tenant.websiteUrl ?? null,
    planKey,
    isMenuOnly: tenant.isMenuOnly,
    isPlanMenuOnly,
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
