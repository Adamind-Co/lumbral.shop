import { redirect } from "next/navigation";

export default function LegacySettingsOrdersRedirect() {
  redirect("/dashboard/tienda/configuraciones/contacto");
}
