import { describe, expect, it } from "vitest";
import {
  buildProductJsonLd,
  buildStorefrontJsonLd,
  serializeJsonLd,
} from "@/lib/storefront/structured-data";
import { buildProductMetadata, buildStorefrontMetadata } from "@/lib/storefront/metadata";
import { isReservedSlug } from "@/lib/slug";

const BASE = "https://lumbral.shop";
const tenant = {
  id: "t1",
  slug: "puerto-peludos",
  name: "Puerto Peludos",
  description: "Peluquería y tienda para mascotas",
  logoUrl: "https://cdn.example.com/logo.png",
  coverUrl: null,
  shareImageUrl: null,
  phone: "3001234567",
  address: "Calle 10 # 5-20",
  city: "Medellín",
  instagramUrl: "https://instagram.com/puertopeludos",
  facebookUrl: null,
  tiktokUrl: "no-es-url",
  websiteUrl: null,
  businessHours: [
    { dayOfWeek: 1, openTime: "08:00:00", closeTime: "18:00" },
    { dayOfWeek: 0, openTime: "09:00", closeTime: "13:00", isClosed: true },
  ],
} as never;

const item = {
  id: "p1",
  slug: "bano-con-corte",
  name: "Baño con corte",
  description: "Para razas pequeñas",
  price: 28000,
  compareAtPrice: null,
  discount: null,
  imageUrl: "/img/bano.jpg",
  images: ["/img/bano.jpg"],
  isAvailable: true,
  categoryName: "Peluquería",
} as never;

describe("storefront JSON-LD", () => {
  it("emits LocalBusiness with only real data", () => {
    const ld = buildStorefrontJsonLd({ slug: "puerto-peludos", tenant, baseUrl: BASE });
    expect(ld["@type"]).toBe("LocalBusiness");
    expect(ld.url).toBe(`${BASE}/puerto-peludos`);
    expect(ld.telephone).toBe("3001234567");
    expect(ld.address).toMatchObject({ addressLocality: "Medellín", addressCountry: "CO" });
    // Closed days are skipped and times are normalized to HH:MM
    expect(ld.openingHoursSpecification).toEqual([
      { "@type": "OpeningHoursSpecification", dayOfWeek: "Monday", opens: "08:00", closes: "18:00" },
    ]);
    // Non-URL social values are dropped
    expect(ld.sameAs).toEqual(["https://instagram.com/puertopeludos"]);
    expect(ld).not.toHaveProperty("aggregateRating");
  });

  it("emits Product + Offer in COP with availability and a breadcrumb", () => {
    const [product, breadcrumb] = buildProductJsonLd({
      slug: "puerto-peludos",
      productSlug: "bano-con-corte",
      tenant,
      item,
      baseUrl: BASE,
    });
    expect(product["@type"]).toBe("Product");
    expect(product.image).toEqual([`${BASE}/img/bano.jpg`]);
    expect(product.offers).toMatchObject({
      priceCurrency: "COP",
      price: 28000,
      availability: "https://schema.org/InStock",
    });
    expect(breadcrumb["@type"]).toBe("BreadcrumbList");
  });

  it("marks unavailable products as OutOfStock", () => {
    const [product] = buildProductJsonLd({
      slug: "x",
      productSlug: "y",
      tenant,
      item: { ...(item as object), isAvailable: false } as never,
      baseUrl: BASE,
    });
    expect((product.offers as { availability: string }).availability).toBe(
      "https://schema.org/OutOfStock"
    );
  });

  it("escapes < so merchant text cannot close the script tag", () => {
    const out = serializeJsonLd({ name: "</script><script>alert(1)</script>" });
    expect(out).not.toContain("</script>");
    expect(JSON.parse(out).name).toBe("</script><script>alert(1)</script>");
  });
});

describe("canonical URLs", () => {
  it("sets a canonical for the store and the product", () => {
    const store = buildStorefrontMetadata({ slug: "puerto-peludos", tenant, baseUrl: BASE });
    expect(store.alternates?.canonical).toBe("/puerto-peludos");
    const prod = buildProductMetadata({
      slug: "puerto-peludos",
      productSlug: "bano-con-corte",
      tenant,
      item,
      baseUrl: BASE,
    });
    expect(prod.alternates?.canonical).toBe("/puerto-peludos/a/bano-con-corte");
  });
});

describe("reserved slugs", () => {
  it("blocks subdomain labels and future module names", () => {
    for (const s of ["www", "app", "mail", "citas", "reservas", "blog"]) {
      expect(isReservedSlug(s)).toBe(true);
    }
    expect(isReservedSlug("puerto-peludos")).toBe(false);
  });
});

describe("product share text", () => {
  it("is short, names the product and never includes a description", async () => {
    const { buildProductShareText } = await import("@/lib/storefront/share");
    expect(buildProductShareText("Baño con corte razas pequeñas")).toBe(
      "Mira este producto: Baño con corte razas pequeñas"
    );
    const long = buildProductShareText(`  ${"A".repeat(200)}  `);
    expect(long.length).toBeLessThanOrEqual("Mira este producto: ".length + 80);
    expect(long.endsWith("…")).toBe(true);
  });
});
