import { getSession } from "@/lib/session";
import { redirect } from "next/navigation";
import { tenantRepository } from "@/lib/repositories/tenant.repository";
import { StoreHeaderPreviewCard } from "@/components/dashboard/settings/StoreHeaderPreviewCard";
import { SlugCard } from "@/components/dashboard/settings/SlugCard";
import { LogoutCard } from "@/components/dashboard/settings/LogoutCard";
import styles from "./page.module.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Mi Negocio — Configuración | Luma",
};

export default async function SettingsStorePage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const tenant = await tenantRepository.findById(session.tenantId);
  if (!tenant) redirect("/login");

  return (
    <div className={styles.subpageContent}>
      <StoreHeaderPreviewCard
        tenantId={tenant.id}
        name={tenant.name}
        description={tenant.description ?? null}
        phone={tenant.phone ?? null}
        whatsappNumber={tenant.whatsappNumber ?? null}
        address={tenant.address ?? null}
        city={tenant.city ?? null}
        logoUrl={tenant.logoUrl ?? null}
        brandColor={tenant.brandColor ?? "#4F46E5"}
        instagramUrl={tenant.instagramUrl ?? null}
        facebookUrl={tenant.facebookUrl ?? null}
        tiktokUrl={tenant.tiktokUrl ?? null}
        websiteUrl={tenant.websiteUrl ?? null}
      />

      <SlugCard slug={tenant.slug} />

      <LogoutCard />
    </div>
  );
}
