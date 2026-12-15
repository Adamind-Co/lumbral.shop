import { redirect } from "next/navigation";

export default function LegacySettingsRedirect() {
  redirect("/dashboard/tienda/configuraciones/general");
}
