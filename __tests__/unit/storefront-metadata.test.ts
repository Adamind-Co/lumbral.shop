import { describe, expect, it } from "vitest";
import { buildProductMetadata, buildStorefrontMetadata } from "@/lib/storefront/metadata";
import { buildDefaultLandingPayload } from "@/lib/types/landing";
import type { LumaCatalogItem, LumaTenantContext } from "@/luma_templates/contracts";

function makeTenant(overrides: Partial<LumaTenantContext> = {}): LumaTenantContext {
  return {
    id: "tenant-1",
    slug: "cafe-central",
    name: "Café Central",
    description: "Café de especialidad y pastelería artesanal",
    logoUrl: "https://cdn.example.com/logo.png",
    coverUrl: "https://cdn.example.com/cover.jpg",
    phone: null,
    address: null,
    city: "Bogotá",
    brandColor: "#111111",
    instagramUrl: null,
    facebookUrl: null,
    tiktokUrl: null,
    websiteUrl: null,
    planKey: "pro",
    isMenuOnly: false,
    isPlanMenuOnly: false,
    allowTakeout: true,
    allowDelivery: true,
    allowWhatsAppOrdering: true,
    whatsappNumber: "573001112233",
    isStoreOpen: true,
    businessHours: [],
    ...overrides,
  };
}

function makeItem(overrides: Partial<LumaCatalogItem> = {}): LumaCatalogItem {
  return {
    id: "item-1",
    slug: "croissant-almendras",
    name: "Croissant de Almendras",
    description: "Hojaldre recién horneado con crema de almendras.",
    price: 12000,
    compareAtPrice: null,
    imageUrl: "https://cdn.example.com/croissant.jpg",
    images: ["https://cdn.example.com/croissant-1.jpg"],
    discount: null,
    details: null,
    categoryId: "cat-1",
    categoryName: "Panadería",
    subcategoryId: null,
    subcategoryName: null,
    isAvailable: true,
    isHighlighted: false,
    ...overrides,
  };
}

describe("storefront metadata", () => {
  it("builds Open Graph and Twitter metadata for the store page using hero image first", () => {
    const landing = buildDefaultLandingPayload("Café Central");
    landing.heroConfig.imageUrl = "https://cdn.example.com/hero.jpg";

    const meta = buildStorefrontMetadata({
      slug: "cafe-central",
      tenant: makeTenant(),
      landing,
    });

    expect(meta.title).toBe("Café Central — Luma");
    expect(meta.openGraph).toMatchObject({
      type: "website",
      locale: "es_CO",
      siteName: "Café Central",
      url: "/cafe-central",
      title: "Café Central",
      description: "Café de especialidad y pastelería artesanal",
      images: [{ url: "https://cdn.example.com/hero.jpg", alt: "Café Central" }],
    });
    expect(meta.twitter).toMatchObject({
      card: "summary_large_image",
      title: "Café Central",
      images: ["https://cdn.example.com/hero.jpg"],
    });
  });

  it("falls back to tenant coverUrl and logoUrl and ignores data URIs", () => {
    const landing = buildDefaultLandingPayload("Café Central");
    landing.heroConfig.imageUrl = "data:image/png;base64,AAAA";

    const meta = buildStorefrontMetadata({
      slug: "cafe-central",
      tenant: makeTenant({ coverUrl: null }),
      landing,
    });

    // The logo is framed on a 1200x630 card by the OG proxy instead of being stretched
    expect(meta.openGraph).toMatchObject({
      images: [
        {
          url: expect.stringMatching(
            /\/api\/og-image\?url=https%3A%2F%2Fcdn\.example\.com%2Flogo\.png&mode=logo$/
          ),
          alt: "Café Central",
        },
      ],
    });
  });

  it("prefers the dedicated share image over hero, cover and logo", () => {
    const landing = buildDefaultLandingPayload("Café Central");
    landing.heroConfig.imageUrl = "https://cdn.example.com/hero.jpg";

    const meta = buildStorefrontMetadata({
      slug: "cafe-central",
      tenant: makeTenant({ shareImageUrl: "https://cdn.example.com/share.avif" }),
      landing,
    });

    expect(meta.openGraph).toMatchObject({
      images: [
        {
          url: expect.stringMatching(
            /\/api\/og-image\?url=https%3A%2F%2Fcdn\.example\.com%2Fshare\.avif$/
          ),
        },
      ],
    });
  });

  it("uses the product photo, not the store share image, on product pages", () => {
    const meta = buildProductMetadata({
      slug: "cafe-central",
      productSlug: "croissant-almendras",
      tenant: makeTenant({ shareImageUrl: "https://cdn.example.com/share.avif" }),
      item: makeItem({ imageUrl: "https://cdn.example.com/croissant.jpg", images: [] }),
    });

    expect(meta.openGraph).toMatchObject({
      images: [{ url: "https://cdn.example.com/croissant.jpg" }],
    });
  });

  it("builds product metadata with price fallback description and store image fallback", () => {
    const landing = buildDefaultLandingPayload("Café Central");
    landing.heroConfig.imageUrl = "https://cdn.example.com/hero.jpg";

    const meta = buildProductMetadata({
      slug: "cafe-central",
      productSlug: "croissant-almendras",
      tenant: makeTenant(),
      landing,
      item: makeItem({ description: null, imageUrl: null, images: [] }),
    });

    expect(meta.title).toBe("Croissant de Almendras · Café Central");
    expect(meta.description).toContain("$12");
    expect(meta.openGraph).toMatchObject({
      type: "website",
      siteName: "Café Central",
      url: "/cafe-central/a/croissant-almendras",
      images: [{ url: "https://cdn.example.com/hero.jpg", alt: "Croissant de Almendras" }],
    });
  });

  it("proxies WebP images through /api/og-image for WhatsApp compatibility and sets metadataBase", () => {
    const landing = buildDefaultLandingPayload("Café Central");
    const meta = buildProductMetadata({
      slug: "cafe-central",
      productSlug: "croissant-almendras",
      tenant: makeTenant(),
      landing,
      item: makeItem({
        imageUrl: "https://cdn.example.com/croissant.webp",
        images: ["https://cdn.example.com/croissant.webp"],
      }),
      baseUrl: "https://radical.lumbral.store",
    });

    expect(meta.metadataBase?.toString()).toBe("https://radical.lumbral.store/");
    expect(meta.openGraph).toMatchObject({
      images: [
        {
          url: "https://radical.lumbral.store/api/og-image?url=https%3A%2F%2Fcdn.example.com%2Fcroissant.webp",
          width: 1200,
          height: 630,
          type: "image/jpeg",
          alt: "Croissant de Almendras",
        },
      ],
    });
  });
});
