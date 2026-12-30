import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentAccess } from "@/lib/access/server";
import { firstAccessiblePath } from "@/lib/access/policy";
import styles from "@/app/(dashboard)/configuraciones/page.module.css";

export const metadata: Metadata = {
  title: "Sin acceso | Lumbral",
};

export default async function DashboardNoAccessPage() {
  const access = await getCurrentAccess();
  if (!access) redirect("/login");

  // Access may have been granted since the member landed here
  const fallback = firstAccessiblePath(access);
  if (fallback) redirect(fallback);

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.headerTop}>
          <div>
            <h1 className={styles.title}>Aún no tienes secciones asignadas</h1>
            <p className={styles.subtitle}>
              Tu rol ({access.roleName}) no tiene permisos en ninguna sección del panel. Pídele al
              propietario de la tienda que te asigne un rol.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
