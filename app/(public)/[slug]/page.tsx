import { notFound } from "next/navigation";
import { TemplateRenderer } from "@/luma_templates/TemplateRenderer";
import { StorePausedView } from "@/components/public/StorePausedView";
import { ServiceUnavailable } from "@/components/errors/ServiceUnavailable";
import { isDatabaseUnavailableError } from "@/lib/db-errors";
import { getStorefrontLookup } from "@/lib/storefront/storefront-data";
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
  let lookup: Awaited<ReturnType<typeof getStorefrontLookup>>;
  try {
    lookup = await getStorefrontLookup(slug);
  } catch (error) {
    if (isDatabaseUnavailableError(error)) return { title: "Servicio no disponible" };
    throw error;
  }

  if (lookup.status === "paused") {
    return {
      title: `${lookup.storeName} — Tienda pausada`,
      robots: { index: false, follow: false },
    };
  }
  if (lookup.status === "not_found") {
    return { title: "Página no encontrada" };
  }

  return buildStorefrontMetadata({
    slug,
    tenant: lookup.data.tenant,
    landing: lookup.data.landing,
  });
}

export default async function PublicMenuPage({ params }: Props) {
  const { slug } = await params;
  let lookup: Awaited<ReturnType<typeof getStorefrontLookup>>;
  try {
    lookup = await getStorefrontLookup(slug);
    if (lookup.status === "not_found") notFound();
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      console.error(`[storefront/${slug}] Database unavailable:`, error);
      return <ServiceUnavailable />;
    }
    throw error;
  }

  if (lookup.status === "paused") {
    return <StorePausedView storeName={lookup.storeName} />;
  }

  return (
    <TemplateRenderer
      tenant={lookup.data.tenant}
      landing={lookup.data.landing}
      categories={lookup.data.categories}
    />
  );
}
