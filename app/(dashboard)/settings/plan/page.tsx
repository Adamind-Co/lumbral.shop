import { redirect } from "next/navigation";

export default function LegacySettingsPlanRedirect() {
  redirect("/dashboard/plan");
}
