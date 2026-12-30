import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { tenantRepository } from "@/lib/repositories/tenant.repository";
import { StoreGeneralCard } from "@/components/dashboard/settings/StoreGeneralCard";
import styles from "@/app/(dashboard)/configuraciones/page.module.css";
import type { Metadata } from "next";
import { requirePagePermission } from "@/lib/access/server";

export const metadata: Metadata = {
  title: "General — Configuraciones | Lumbral",
};

export default async function TiendaConfigGeneralPage() {
  await requirePagePermission("store.settings");
  const session = await getSession();
  if (!session) redirect("/login");

  const tenant = await tenantRepository.findById(session.tenantId);
  if (!tenant) redirect("/login");

  return (
    <div className={styles.subpageContent}>
      <StoreGeneralCard
        name={tenant.name}
        description={tenant.description ?? null}
        logoUrl={tenant.logoUrl ?? null}
      />
    </div>
  );
}
