import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { TemplateRenderer } from "@/luma_templates/TemplateRenderer";
import { ServiceUnavailable } from "@/components/errors/ServiceUnavailable";
import { isDatabaseUnavailableError } from "@/lib/db-errors";
import { getStorefrontData } from "@/lib/storefront/storefront-data";
import { buildStorefrontMetadata } from "@/lib/storefront/metadata";
import type { Metadata } from "next";

export const revalidate = 300;

export async function generateStaticParams() {
  return [];
}

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  let data: Awaited<ReturnType<typeof getStorefrontData>>;
  try {
    data = await getStorefrontData(slug);
  } catch (error) {
    if (isDatabaseUnavailableError(error)) return { title: "Servicio no disponible" };
    throw error;
  }
  if (!data) return { title: "Página no encontrada" };

  let baseUrl: string | undefined;
  try {
    const hdrs = await headers();
    const host = hdrs.get("x-forwarded-host") || hdrs.get("host");
    const proto = hdrs.get("x-forwarded-proto") || "https";
    if (host) baseUrl = `${proto}://${host}`;
  } catch {
    // Request headers unavailable outside HTTP context
  }

  return buildStorefrontMetadata({
    slug,
    tenant: data.tenant,
    landing: data.landing,
    baseUrl,
  });
}

export default async function PublicMenuPage({ params }: Props) {
  const { slug } = await params;
  let data: Awaited<ReturnType<typeof getStorefrontData>>;
  try {
    data = await getStorefrontData(slug);
    if (!data) notFound();
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      console.error(`[storefront/${slug}] Database unavailable:`, error);
      return <ServiceUnavailable />;
    }
    throw error;
  }

  return (
    <TemplateRenderer
      tenant={data.tenant}
      landing={data.landing}
      categories={data.categories}
    />
  );
}
