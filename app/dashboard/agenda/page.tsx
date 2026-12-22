import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { requirePagePermission } from "@/lib/access/server";
import { can } from "@/lib/access/policy";
import { buildCatalogFullUrl } from "@/lib/config/catalog-url";
import { loadAgendaData } from "@/lib/modules/scheduling/agenda-data";
import { AgendaClient } from "@/components/scheduling/agenda/AgendaClient";

export const metadata: Metadata = { title: "Agenda | Luma" };

export default async function DashboardAgendaPage() {
  const access = await requirePagePermission("scheduling.view");
  const session = await getSession();
  if (!session) redirect("/login");

  const data = await loadAgendaData(session.tenantId);

  return (
    <AgendaClient
      storeName={data.storeName}
      timeZone={data.timeZone}
      today={data.today}
      resources={data.resources}
      services={data.services}
      windowsByResource={data.windowsByResource}
      subjectLabel={data.subjectProfile?.label ?? null}
      canManage={can(access, "scheduling.manage")}
      canSettings={can(access, "scheduling.settings")}
      canCreateCustomers={can(access, "customers.manage")}
      publicUrl={data.settings.bookingMode === "PUBLIC" && data.slug ? `${buildCatalogFullUrl(data.slug)}/agendar` : null}
      initialFrom={data.initialFrom}
      initialTo={data.initialTo}
      appointments={data.appointments}
      pending={data.pending}
      blocks={data.blocks}
      startHour={data.startHour}
      endHour={data.endHour}
    />
  );
}
