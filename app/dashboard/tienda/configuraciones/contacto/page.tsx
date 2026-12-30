import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { tenantRepository } from "@/lib/repositories/tenant.repository";
import { StoreContactCard } from "@/components/dashboard/settings/StoreContactCard";
import styles from "@/app/(dashboard)/configuraciones/page.module.css";
import type { Metadata } from "next";
import { requirePagePermission } from "@/lib/access/server";

export const metadata: Metadata = {
  title: "Contacto y Ubicación — Configuraciones | Lumbral",
};

export default async function TiendaConfigContactoPage() {
  await requirePagePermission("store.settings");
  const session = await getSession();
  if (!session) redirect("/login");

  const tenant = await tenantRepository.findById(session.tenantId);
  if (!tenant) redirect("/login");

  return (
    <div className={styles.subpageContent}>
      <StoreContactCard
        whatsappNumber={tenant.whatsappNumber ?? null}
        phone={tenant.phone ?? null}
        city={tenant.city ?? null}
        address={tenant.address ?? null}
        allowDelivery={tenant.allowDelivery}
        allowTakeout={tenant.allowTakeout}
      />
    </div>
  );
}
