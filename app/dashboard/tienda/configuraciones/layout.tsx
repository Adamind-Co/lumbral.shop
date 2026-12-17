import React from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { tenantRepository } from "@/lib/repositories/tenant.repository";
import { StoreSettingsTabs } from "@/components/dashboard/settings/StoreSettingsTabs";
import styles from "@/app/(dashboard)/configuraciones/page.module.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Configuraciones — Mi Tienda | Lumbral",
};

export default async function TiendaConfiguracionesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  const tenant = await tenantRepository.findById(session.tenantId);
  if (!tenant) redirect("/login");

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.headerTop}>
          <div>
            <h1 className={styles.title}>Configuraciones de tu tienda</h1>
            <p className={styles.subtitle}>
              Administra la información de tu negocio, contacto, enlaces, horarios y medios de pago.
            </p>
          </div>
        </div>
      </div>

      <StoreSettingsTabs />

      {children}
    </div>
  );
}
