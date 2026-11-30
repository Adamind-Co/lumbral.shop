import { notFound } from "next/navigation";
import { TemplateRenderer } from "@/luma_templates/TemplateRenderer";
import { ServiceUnavailable } from "@/components/errors/ServiceUnavailable";
import { isDatabaseUnavailableError } from "@/lib/db-errors";
import { getStorefrontData } from "@/lib/storefront/storefront-data";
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

  return {
    title: `${data.tenant.name} — Luma`,
    description:
      data.tenant.description ??
      `Explora el catálogo de ${data.tenant.name} y haz tu pedido por WhatsApp.`,
  };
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
