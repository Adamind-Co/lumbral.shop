import { redirect } from "next/navigation";

export default function LegacyConfigHoursRedirect() {
  redirect("/dashboard/tienda/configuraciones/horarios");
}
