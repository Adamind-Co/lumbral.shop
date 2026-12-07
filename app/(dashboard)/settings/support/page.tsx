import { redirect } from "next/navigation";

export default function LegacySettingsSupportRedirect() {
  redirect("/dashboard/soporte");
}
