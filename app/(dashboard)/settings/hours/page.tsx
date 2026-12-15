import { redirect } from "next/navigation";

export default function LegacySettingsHoursRedirect() {
  redirect("/dashboard/tienda/configuraciones/horarios");
}
