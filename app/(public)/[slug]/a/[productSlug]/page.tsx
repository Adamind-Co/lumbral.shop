import { notFound, permanentRedirect } from "next/navigation";
import type { Metadata } from "next";
import { ServiceUnavailable } from "@/components/errors/ServiceUnavailable";
import { StorePausedView } from "@/components/public/StorePausedView";
import { isDatabaseUnavailableError } from "@/lib/db-errors";
import { buildProductMetadata } from "@/lib/storefront/metadata";
import { buildProductJsonLd } from "@/lib/storefront/structured-data";
import { tenantRepository } from "@/lib/repositories/tenant.repository";
import { JsonLd } from "@/components/seo/JsonLd";
import { getStorefrontProductLookup } from "@/lib/storefront/storefront-data";
import { ProductDetailRenderer } from "@/luma_templates/ProductDetailRenderer";

export const revalidate = 300;

export async function generateStaticParams() {
  return [];
}

interface Props {
  params: Promise<{ slug: string; productSlug: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, productSlug } = await params;

  try {
    const lookup = await getStorefrontProductLookup(slug, productSlug);
    if (lookup.status === "paused") {
      return {
        title: `${lookup.storeName} — Tienda pausada`,
        robots: { index: false, follow: false },
      };
    }
    if (lookup.status === "not_found") {
      return { title: "Producto no encontrado" };
    }

    return buildProductMetadata({
      slug,
      productSlug,
      tenant: lookup.data.tenant,
      landing: lookup.data.landing,
      item: lookup.data.item,
    });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) return { title: "Servicio no disponible" };
    return { title: "Lumbral" };
  }
}

export default async function PublicProductDetailPage({ params }: Props) {
  const { slug, productSlug } = await params;

  let lookup: Awaited<ReturnType<typeof getStorefrontProductLookup>>;
  try {
    lookup = await getStorefrontProductLookup(slug, productSlug);
    if (lookup.status === "not_found") {
      // A renamed store: keep product links alive under the new slug
      const currentSlug = await tenantRepository.findCurrentSlugForRetired(slug);
      if (currentSlug) permanentRedirect(`/${currentSlug}/a/${productSlug}`);
      notFound();
    }
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return <ServiceUnavailable />;
    }
    throw error;
  }

  if (lookup.status === "paused") {
    return <StorePausedView storeName={lookup.storeName} />;
  }

  return (
    <>
      <JsonLd
        data={buildProductJsonLd({
          slug,
          productSlug,
          tenant: lookup.data.tenant,
          item: lookup.data.item,
        })}
      />
      <ProductDetailRenderer
        tenant={lookup.data.tenant}
        landing={lookup.data.landing}
        item={lookup.data.item}
        relatedItems={lookup.data.relatedItems}
      />
    </>
  );
}
