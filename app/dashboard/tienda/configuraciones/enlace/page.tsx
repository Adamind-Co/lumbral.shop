import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { tenantRepository } from "@/lib/repositories/tenant.repository";
import { SlugCard } from "@/components/dashboard/settings/SlugCard";
import { StoreLinksCard } from "@/components/dashboard/settings/StoreLinksCard";
import styles from "@/app/(dashboard)/configuraciones/page.module.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Enlace y Redes — Configuraciones | Luma",
};

export default async function TiendaConfigEnlacePage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const tenant = await tenantRepository.findById(session.tenantId);
  if (!tenant) redirect("/login");

  return (
    <div className={styles.subpageContent}>
      <SlugCard slug={tenant.slug} />

      <StoreLinksCard
        instagramUrl={tenant.instagramUrl ?? null}
        facebookUrl={tenant.facebookUrl ?? null}
        tiktokUrl={tenant.tiktokUrl ?? null}
        websiteUrl={tenant.websiteUrl ?? null}
      />
    </div>
  );
}
