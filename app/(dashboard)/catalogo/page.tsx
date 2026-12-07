import { redirect } from "next/navigation";

export default function LegacyCatalogoRedirect() {
  redirect("/dashboard/catalogo");
}
