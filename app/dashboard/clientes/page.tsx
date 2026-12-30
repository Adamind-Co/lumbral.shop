import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { requirePagePermission } from "@/lib/access/server";
import { can } from "@/lib/access/policy";
import { customerRepository } from "@/lib/modules/customers/customer.repository";
import { schedulingRepository } from "@/lib/modules/scheduling/scheduling.repository";
import { resolveSubjectLabel } from "@/lib/modules/scheduling/agenda-data";
import { resolveTimeZone } from "@/lib/time/zoned";
import { CustomersClient } from "@/components/scheduling/customers/CustomersClient";

export const metadata: Metadata = { title: "Clientes | Lumbral" };

export default async function DashboardClientesPage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string }>;
}) {
  const access = await requirePagePermission("customers.view");
  const session = await getSession();
  if (!session) redirect("/login");

  const query = ((await searchParams)?.q ?? "").slice(0, 80);
  const tenantId = session.tenantId;
  const [{ items, total }, settings, inputs] = await Promise.all([
    customerRepository.list(tenantId, { query, take: 100 }),
    schedulingRepository.getSettings(tenantId),
    schedulingRepository.getAvailabilityInputs(tenantId),
  ]);
  const profile = resolveSubjectLabel(
    settings.subjectKind,
    inputs.tenant?.businessCategory,
    inputs.tenant?.landingConfig?.templateId
  );

  return (
    <CustomersClient
      items={items}
      total={total}
      query={query}
      profile={profile}
      timeZone={resolveTimeZone(inputs.tenant?.timezone)}
      canManage={can(access, "customers.manage")}
    />
  );
}
