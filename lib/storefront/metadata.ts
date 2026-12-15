import type { Metadata } from "next";
import { computeProductPricing } from "@/lib/pricing/discount-engine";
import type { LandingPayload } from "@/lib/types/landing";
import type { LumaCatalogItem, LumaTenantContext } from "@/luma_templates/contracts";

function isValidOgImageUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  return (
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("/")
  );
}

/**
 * Picks the first valid, crawler-compatible image URL (http(s) or relative path).
 * Ignores empty strings and inline `data:` URIs which WhatsApp/OG scrapers reject.
 */
export function pickValidMetadataImage(
  ...candidates: Array<string | null | undefined>
): string | undefined {
  for (const candidate of candidates) {
    if (isValidOgImageUrl(candidate)) {
      return candidate.trim();
    }
  }
  return undefined;
}

function buildIconsMetadata(logoUrl: string | null | undefined): Metadata["icons"] | undefined {
  if (!isValidOgImageUrl(logoUrl)) return undefined;
  const cleanLogo = logoUrl.trim();
  return {
    icon: cleanLogo,
    shortcut: cleanLogo,
    apple: cleanLogo,
  };
}

function resolveStorefrontOgImage(
  tenant: LumaTenantContext,
  landing?: LandingPayload | null
): string | undefined {
  return pickValidMetadataImage(
    landing?.heroConfig?.imageUrl,
    tenant.coverUrl,
    tenant.logoUrl
  );
}

function resolveAppBaseUrl(overrideBaseUrl?: string): string {
  const candidate =
    overrideBaseUrl?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.trim()}`
      : "") ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL.trim()}` : "") ||
    "https://lumbral.store";

  return candidate.replace(/\/+$/, "");
}

function isDirectWhatsAppImage(url: string): boolean {
  return /\.(jpe?g|png)(?:[?#]|$)/i.test(url);
}

function toWhatsAppOgImageUrl(imageUrl: string | undefined, baseUrl: string): string | undefined {
  if (!imageUrl) return undefined;
  const trimmed = imageUrl.trim();
  if (!trimmed) return undefined;

  if (isDirectWhatsAppImage(trimmed)) {
    return trimmed;
  }

  const absoluteSource = trimmed.startsWith("/") ? `${baseUrl}${trimmed}` : trimmed;
  return `${baseUrl}/api/og-image?url=${encodeURIComponent(absoluteSource)}`;
}

function buildSocialMetadata({
  title,
  description,
  url,
  siteName,
  imageUrl,
  imageAlt,
}: {
  title: string;
  description: string;
  url: string;
  siteName: string;
  imageUrl?: string;
  imageAlt: string;
}): Pick<Metadata, "openGraph" | "twitter"> {
  const isJpegProxy = Boolean(imageUrl?.includes("/api/og-image?"));
  return {
    openGraph: {
      type: "website",
      locale: "es_CO",
      siteName,
      url,
      title,
      description,
      ...(imageUrl
        ? {
            images: [
              {
                url: imageUrl,
                width: 1200,
                height: 630,
                alt: imageAlt,
                ...(isJpegProxy ? { type: "image/jpeg" } : {}),
              },
            ],
          }
        : {}),
    },
    twitter: {
      card: imageUrl ? "summary_large_image" : "summary",
      title,
      description,
      ...(imageUrl ? { images: [imageUrl] } : {}),
    },
  };
}

/**
 * Builds Next.js Metadata (including Open Graph & Twitter cards for WhatsApp)
 * for a tenant's public storefront page (`/[slug]`).
 */
export function buildStorefrontMetadata({
  slug,
  tenant,
  landing,
  baseUrl,
}: {
  slug: string;
  tenant: LumaTenantContext;
  landing?: LandingPayload | null;
  baseUrl?: string;
}): Metadata {
  const resolvedBase = resolveAppBaseUrl(baseUrl);
  const ogTitle = tenant.name;
  const description =
    tenant.description?.trim() ||
    landing?.heroConfig?.subheadline?.trim() ||
    `Explora el catálogo de ${tenant.name} y haz tu pedido por WhatsApp.`;
  const rawOgImage = resolveStorefrontOgImage(tenant, landing);
  const ogImage = toWhatsAppOgImageUrl(rawOgImage, resolvedBase);
  const icons = buildIconsMetadata(tenant.logoUrl);

  return {
    metadataBase: new URL(resolvedBase),
    title: `${tenant.name} — Luma`,
    description,
    ...(icons ? { icons } : {}),
    ...buildSocialMetadata({
      title: ogTitle,
      description,
      url: `/${slug}`,
      siteName: tenant.name,
      imageUrl: ogImage,
      imageAlt: tenant.name,
    }),
  };
}

/**
 * Builds Next.js Metadata (including Open Graph & Twitter cards for WhatsApp)
 * for a product detail page (`/[slug]/a/[productSlug]`).
 */
export function buildProductMetadata({
  slug,
  productSlug,
  tenant,
  landing,
  item,
  baseUrl,
}: {
  slug: string;
  productSlug: string;
  tenant: LumaTenantContext;
  landing?: LandingPayload | null;
  item: LumaCatalogItem;
  baseUrl?: string;
}): Metadata {
  const resolvedBase = resolveAppBaseUrl(baseUrl);
  const pricing = computeProductPricing({
    price: item.price,
    compareAtPrice: item.compareAtPrice,
    discount: item.discount,
  });

  const title = `${item.name} · ${tenant.name}`;
  const description =
    item.description?.trim() ||
    `Disponible en ${tenant.name} por $${Math.round(pricing.effectivePrice).toLocaleString("es-CO")}.`;

  const rawOgImage = pickValidMetadataImage(
    ...(item.images ?? []),
    item.imageUrl,
    resolveStorefrontOgImage(tenant, landing)
  );
  const ogImage = toWhatsAppOgImageUrl(rawOgImage, resolvedBase);
  const icons = buildIconsMetadata(tenant.logoUrl);

  return {
    metadataBase: new URL(resolvedBase),
    title,
    description,
    ...(icons ? { icons } : {}),
    ...buildSocialMetadata({
      title,
      description,
      url: `/${slug}/a/${productSlug}`,
      siteName: tenant.name,
      imageUrl: ogImage,
      imageAlt: item.name,
    }),
  };
}
