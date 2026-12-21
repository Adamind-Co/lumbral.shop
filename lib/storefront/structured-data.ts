import { computeProductPricing } from "@/lib/pricing/discount-engine";
import type { LumaCatalogItem, LumaTenantContext } from "@/luma_templates/contracts";
import { pickValidMetadataImage, resolveAppBaseUrl } from "./metadata";

type JsonLd = Record<string, unknown>;

const SCHEMA_DAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

function absoluteUrl(url: string, base: string): string {
  return url.startsWith("/") ? `${base}${url}` : url;
}

function compact<T extends JsonLd>(obj: T): T {
  return Object.fromEntries(
    Object.entries(obj).filter(([, v]) => v !== undefined && v !== null && v !== "")
  ) as T;
}

/** "08:30:00" / "8:30" -> "08:30" */
function normalizeTime(value: string): string | null {
  const match = /^(\d{1,2}):(\d{2})/.exec(value.trim());
  if (!match) return null;
  return `${match[1].padStart(2, "0")}:${match[2]}`;
}

/**
 * LocalBusiness for the storefront home. Only facts the merchant actually entered are emitted;
 * nothing is invented (no ratings, no price range).
 */
export function buildStorefrontJsonLd({
  slug,
  tenant,
  baseUrl,
}: {
  slug: string;
  tenant: LumaTenantContext;
  baseUrl?: string;
}): JsonLd {
  const base = resolveAppBaseUrl(baseUrl);
  const image = pickValidMetadataImage(tenant.shareImageUrl, tenant.coverUrl, tenant.logoUrl);
  const logo = pickValidMetadataImage(tenant.logoUrl);

  const openingHoursSpecification = (tenant.businessHours ?? [])
    .filter((h) => !h.isClosed && h.dayOfWeek >= 0 && h.dayOfWeek <= 6)
    .map((h) => {
      const opens = normalizeTime(h.openTime);
      const closes = normalizeTime(h.closeTime);
      if (!opens || !closes) return null;
      return {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: SCHEMA_DAYS[h.dayOfWeek],
        opens,
        closes,
      };
    })
    .filter((spec): spec is NonNullable<typeof spec> => spec !== null);

  const sameAs = [
    tenant.instagramUrl,
    tenant.facebookUrl,
    tenant.tiktokUrl,
    tenant.websiteUrl,
  ].filter((u): u is string => Boolean(u && /^https?:\/\//i.test(u.trim())));

  const hasAddress = Boolean(tenant.address || tenant.city);

  return compact({
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    "@id": `${base}/${slug}#business`,
    name: tenant.name,
    url: `${base}/${slug}`,
    description: tenant.description?.trim() || undefined,
    image: image ? absoluteUrl(image, base) : undefined,
    logo: logo ? absoluteUrl(logo, base) : undefined,
    telephone: tenant.phone || undefined,
    address: hasAddress
      ? compact({
          "@type": "PostalAddress",
          streetAddress: tenant.address || undefined,
          addressLocality: tenant.city || undefined,
          addressCountry: "CO",
        })
      : undefined,
    openingHoursSpecification:
      openingHoursSpecification.length > 0 ? openingHoursSpecification : undefined,
    sameAs: sameAs.length > 0 ? sameAs : undefined,
  });
}

/**
 * Product + Offer (price in COP, availability) and the store > product breadcrumb.
 */
export function buildProductJsonLd({
  slug,
  productSlug,
  tenant,
  item,
  baseUrl,
}: {
  slug: string;
  productSlug: string;
  tenant: LumaTenantContext;
  item: LumaCatalogItem;
  baseUrl?: string;
}): JsonLd[] {
  const base = resolveAppBaseUrl(baseUrl);
  const url = `${base}/${slug}/a/${productSlug}`;
  const pricing = computeProductPricing({
    price: item.price,
    compareAtPrice: item.compareAtPrice,
    discount: item.discount,
  });
  const images = (item.images ?? [])
    .concat(item.imageUrl ? [item.imageUrl] : [])
    .map((u) => pickValidMetadataImage(u))
    .filter((u): u is string => Boolean(u))
    .map((u) => absoluteUrl(u, base));

  const product = compact({
    "@context": "https://schema.org",
    "@type": "Product",
    name: item.name,
    description: item.description?.trim() || undefined,
    image: images.length > 0 ? Array.from(new Set(images)) : undefined,
    category: item.subcategoryName || item.categoryName || undefined,
    url,
    offers: {
      "@type": "Offer",
      url,
      priceCurrency: "COP",
      price: Math.round(pricing.effectivePrice),
      availability: item.isAvailable
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
      seller: { "@type": "Organization", name: tenant.name },
    },
  });

  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: tenant.name, item: `${base}/${slug}` },
      { "@type": "ListItem", position: 2, name: item.name, item: url },
    ],
  };

  return [product, breadcrumb];
}

/** JSON for an inline <script>: `<` is escaped so merchant text can never close the tag */
export function serializeJsonLd(data: JsonLd | JsonLd[]): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
