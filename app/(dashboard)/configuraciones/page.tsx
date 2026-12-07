import { redirect } from "next/navigation";

export default function LegacyConfiguracionesRedirect() {
  redirect("/dashboard/tienda/configuraciones/general");
}
