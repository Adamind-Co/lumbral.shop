import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { tenantRepository } from "@/lib/repositories/tenant.repository";
import { SlugCard } from "@/components/dashboard/settings/SlugCard";
import { StoreLinksCard } from "@/components/dashboard/settings/StoreLinksCard";
import { ShareImageCard } from "@/components/dashboard/settings/ShareImageCard";
import { getStorefrontData } from "@/lib/storefront/storefront-data";
import { buildStorefrontMetadata } from "@/lib/storefront/metadata";
import { buildCatalogFullUrl } from "@/lib/config/catalog-url";
import styles from "@/app/(dashboard)/configuraciones/page.module.css";
import type { Metadata } from "next";
import { requirePagePermission } from "@/lib/access/server";

export const metadata: Metadata = {
  title: "Enlace y Redes — Configuraciones | Lumbral",
};

/** The exact image chat apps get today (same builder the public /[slug] page uses) */
function firstOgImageUrl(meta: Metadata | null): string | null {
  const images = meta?.openGraph?.images;
  const first = Array.isArray(images) ? images[0] : images;
  if (!first) return null;
  if (typeof first === "string") return first;
  if (first instanceof URL) return first.toString();
  return first.url.toString();
}

export default async function TiendaConfigEnlacePage() {
  await requirePagePermission("store.settings");
  const session = await getSession();
  if (!session) redirect("/login");

  const tenant = await tenantRepository.findById(session.tenantId);
  if (!tenant) redirect("/login");

  const storefront = await getStorefrontData(tenant.slug);
  const storefrontMeta = storefront
    ? buildStorefrontMetadata({
        slug: tenant.slug,
        tenant: storefront.tenant,
        landing: storefront.landing,
      })
    : null;

  return (
    <div className={styles.subpageContent}>
      <SlugCard slug={tenant.slug} />

      <ShareImageCard
        storeName={tenant.name}
        description={
          typeof storefrontMeta?.description === "string"
            ? storefrontMeta.description
            : `Explora el catálogo de ${tenant.name}.`
        }
        displayDomain={buildCatalogFullUrl(tenant.slug).replace(/^https?:\/\//, "")}
        shareImageUrl={tenant.shareImageUrl ?? null}
        fallbackPreviewUrl={firstOgImageUrl(storefrontMeta)}
      />

      <StoreLinksCard
        instagramUrl={tenant.instagramUrl ?? null}
        facebookUrl={tenant.facebookUrl ?? null}
        tiktokUrl={tenant.tiktokUrl ?? null}
        websiteUrl={tenant.websiteUrl ?? null}
      />
    </div>
  );
}
