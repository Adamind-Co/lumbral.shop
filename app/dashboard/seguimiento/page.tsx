import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { requirePagePermission } from "@/lib/access/server";
import { can } from "@/lib/access/policy";
import { followUpRepository } from "@/lib/modules/followup/followup.repository";
import { FollowUpClient } from "@/components/scheduling/followup/FollowUpClient";

export const metadata: Metadata = { title: "Seguimiento | Lumbral" };

export default async function DashboardSeguimientoPage() {
  const access = await requirePagePermission("followup.view");
  const session = await getSession();
  if (!session) redirect("/login");
  const board = await followUpRepository.loadBoard(session.tenantId);
  return <FollowUpClient board={board} canManage={can(access, "followup.manage")} canViewCustomers={can(access, "customers.view")} />;
}
