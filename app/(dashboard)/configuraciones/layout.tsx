import React from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { tenantRepository } from "@/lib/repositories/tenant.repository";
import { SettingsNav } from "@/components/dashboard/settings/SettingsNav";
import styles from "./page.module.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Configuración | Luma",
};

export default async function SettingsLayout({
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
            <h1 className={styles.title}>Configuración</h1>
            <p className={styles.subtitle}>
              Administra los datos de tu negocio, horarios de atención y tu plan en Luma.
            </p>
          </div>
        </div>
      </div>

      <SettingsNav />

      {children}
    </div>
  );
}
