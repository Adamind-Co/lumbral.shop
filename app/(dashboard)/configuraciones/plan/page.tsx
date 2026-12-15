import { redirect } from "next/navigation";

export default function LegacyConfigPlanRedirect() {
  redirect("/dashboard/plan");
}
