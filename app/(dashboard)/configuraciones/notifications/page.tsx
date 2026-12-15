import { redirect } from "next/navigation";

export default function LegacyConfigNotificationsRedirect() {
  redirect("/dashboard/tienda/configuraciones/general");
}
