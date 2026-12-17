import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { tenantRepository } from "@/lib/repositories/tenant.repository";
import { OnboardingWizard } from "@/components/onboarding/OnboardingWizard";

export default async function OnboardingPage() {
  const session = await getSession();
  if (!session?.tenantId) redirect("/login");

  const tenant = await tenantRepository.findById(session.tenantId);
  if (!tenant) redirect("/login");

  return (
    <OnboardingWizard
      initialTenant={{
        name: tenant.name,
        slug: tenant.slug,
        description: tenant.description ?? "",
        phone: tenant.phone ?? "",
        brandColor: tenant.brandColor || "#2563EB",
      }}
    />
  );
}
