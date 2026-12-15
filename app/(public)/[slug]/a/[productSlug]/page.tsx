import { notFound } from "next/navigation";
import { headers } from "next/headers";
import type { Metadata } from "next";
import { ServiceUnavailable } from "@/components/errors/ServiceUnavailable";
import { isDatabaseUnavailableError } from "@/lib/db-errors";
import { buildProductMetadata } from "@/lib/storefront/metadata";
import { getStorefrontProductData } from "@/lib/storefront/storefront-data";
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
    const data = await getStorefrontProductData(slug, productSlug);
    if (!data) return { title: "Producto no encontrado" };

    let baseUrl: string | undefined;
    try {
      const hdrs = await headers();
      const host = hdrs.get("x-forwarded-host") || hdrs.get("host");
      const proto = hdrs.get("x-forwarded-proto") || "https";
      if (host) baseUrl = `${proto}://${host}`;
    } catch {
      // Request headers unavailable outside HTTP context
    }

    return buildProductMetadata({
      slug,
      productSlug,
      tenant: data.tenant,
      landing: data.landing,
      item: data.item,
      baseUrl,
    });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) return { title: "Servicio no disponible" };
    return { title: "Luma" };
  }
}

export default async function PublicProductDetailPage({ params }: Props) {
  const { slug, productSlug } = await params;

  let data: Awaited<ReturnType<typeof getStorefrontProductData>>;
  try {
    data = await getStorefrontProductData(slug, productSlug);
    if (!data) notFound();
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return <ServiceUnavailable />;
    }
    throw error;
  }

  return (
    <ProductDetailRenderer
      tenant={data.tenant}
      landing={data.landing}
      item={data.item}
      relatedItems={data.relatedItems}
    />
  );
}
