import { redirect } from "next/navigation";

export default function LegacyConfigOrdersRedirect() {
  redirect("/dashboard/tienda/configuraciones/contacto");
}
