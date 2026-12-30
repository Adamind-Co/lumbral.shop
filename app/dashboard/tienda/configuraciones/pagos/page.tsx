import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { landingRepository } from "@/lib/repositories/landing.repository";
import { paymentMethodRepository } from "@/lib/repositories/payment-method.repository";
import { StorePaymentMethodsCard } from "@/components/dashboard/settings/StorePaymentMethodsCard";
import styles from "@/app/(dashboard)/configuraciones/page.module.css";
import type { Metadata } from "next";
import { requirePagePermission } from "@/lib/access/server";

export const metadata: Metadata = {
  title: "Medios de Pago — Configuraciones | Lumbral",
};

export default async function TiendaConfigPagosPage() {
  await requirePagePermission("store.settings");
  const session = await getSession();
  if (!session) redirect("/login");

  const [editorState, availablePaymentMethods] = await Promise.all([
    landingRepository.getEditorLanding(session.tenantId),
    paymentMethodRepository.listActive(),
  ]);

  return (
    <div className={styles.subpageContent}>
      <StorePaymentMethodsCard
        initialFooterConfig={editorState.payload.footerConfig}
        availableMethods={availablePaymentMethods}
      />
    </div>
  );
}
