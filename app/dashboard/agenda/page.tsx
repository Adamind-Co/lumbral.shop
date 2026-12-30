import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { requirePagePermission } from "@/lib/access/server";
import { can, isModuleEnabled } from "@/lib/access/policy";
import { buildCatalogFullUrl } from "@/lib/config/catalog-url";
import { loadAgendaData } from "@/lib/modules/scheduling/agenda-data";
import { whatsappGatewayFromEnv } from "@/lib/modules/whatsapp/factory";
import { AgendaClient, type AgendaOpenRequest } from "@/components/scheduling/agenda/AgendaClient";

export const metadata: Metadata = { title: "Agenda | Lumbral" };

/** Leaves room for the cancellation notice, sent after the undo window */
export const maxDuration = 60;

/** Links from Inicio: ?cita=<id>, ?ver=solicitudes, ?ver=lista, ?ver=nueva */
function readOpenRequest(params: { cita?: string | string[]; ver?: string | string[] }): AgendaOpenRequest | undefined {
  if (typeof params.cita === "string") return { appointmentId: params.cita };
  if (params.ver === "solicitudes") return { view: "pending" };
  if (params.ver === "lista") return { view: "list" };
  if (params.ver === "nueva") return { view: "new" };
  return undefined;
}

export default async function DashboardAgendaPage({
  searchParams,
}: {
  searchParams: Promise<{ cita?: string | string[]; ver?: string | string[] }>;
}) {
  const access = await requirePagePermission("scheduling.view");
  const session = await getSession();
  if (!session) redirect("/login");

  const [data, params] = await Promise.all([loadAgendaData(session.tenantId), searchParams]);

  const sendsWhatsApp = isModuleEnabled(access, "whatsapp") && whatsappGatewayFromEnv() !== null;

  return (
    <AgendaClient
      storeName={data.storeName}
      timeZone={data.timeZone}
      resources={data.resources}
      services={data.services}
      windowsByResource={data.windowsByResource}
      subjectLabel={data.subjectProfile?.label ?? null}
      canManage={can(access, "scheduling.manage")}
      canSettings={can(access, "scheduling.settings")}
      canCreateCustomers={can(access, "customers.manage")}
      customerNotices={{
        confirm: sendsWhatsApp && data.settings.notifyOnConfirm,
        cancel: sendsWhatsApp && data.settings.notifyOnCancel,
      }}
      publicUrl={data.settings.bookingMode === "PUBLIC" && data.slug ? `${buildCatalogFullUrl(data.slug)}/agendar` : null}
      initialFrom={data.initialFrom}
      initialTo={data.initialTo}
      appointments={data.appointments}
      pending={data.pending}
      blocks={data.blocks}
      startHour={data.startHour}
      endHour={data.endHour}
      open={readOpenRequest(params)}
    />
  );
}
