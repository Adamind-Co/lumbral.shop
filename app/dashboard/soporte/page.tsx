import { getSession } from "@/lib/session";
import { redirect } from "next/navigation";
import { tenantRepository } from "@/lib/repositories/tenant.repository";
import { supportTicketRepository } from "@/lib/repositories/support-ticket.repository";
import { SupportTicketsClient } from "@/components/dashboard/settings/SupportTicketsClient";
import styles from "@/app/(dashboard)/configuraciones/page.module.css";
import type { Metadata } from "next";
import { requirePagePermission } from "@/lib/access/server";

export const metadata: Metadata = {
  title: "Soporte y ayuda | Lumbral",
};

export default async function DashboardSoportePage() {
  await requirePagePermission("support.use");
  const session = await getSession();
  if (!session) redirect("/login");

  const tenant = await tenantRepository.findById(session.tenantId);
  if (!tenant) redirect("/login");

  const tickets = await supportTicketRepository.findByTenantId(session.tenantId);

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.headerTop}>
          <div>
            <h1 className={styles.title}>Soporte y ayuda</h1>
            <p className={styles.subtitle}>
              ¿Necesitas ayuda con tu tienda? Envíanos un mensaje y revisa el estado de tus solicitudes.
            </p>
          </div>
        </div>
      </div>

      <SupportTicketsClient
        initialTickets={tickets}
        restaurantName={tenant.name}
      />
    </div>
  );
}
