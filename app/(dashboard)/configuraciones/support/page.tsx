import { redirect } from "next/navigation";

export default function LegacyConfigSupportRedirect() {
  redirect("/dashboard/soporte");
}
