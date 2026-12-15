import { redirect } from "next/navigation";

export default function TiendaConfiguracionesRootRedirect() {
  redirect("/dashboard/tienda/configuraciones/general");
}
