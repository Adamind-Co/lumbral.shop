import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { tenantRepository } from "@/lib/repositories/tenant.repository";
import { landingRepository } from "@/lib/repositories/landing.repository";
import { templateAssetRepository } from "@/lib/repositories/template-asset.repository";
import { MobileLandingEditor } from "@/components/dashboard/landing/MobileLandingEditor";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Mi Página — Luma",
};

export default async function DashboardLandingPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  const [tenant, editorState, templatePreviewImages, resolvedSearch] = await Promise.all([
    tenantRepository.findById(session.tenantId),
    landingRepository.getEditorLanding(session.tenantId),
    templateAssetRepository.getAllMap(),
    searchParams ?? Promise.resolve({} as { tab?: string }),
  ]);

  if (!tenant) redirect("/login");

  const cleanPhone = (tenant.whatsappNumber || tenant.phone || "").replace(/\D/g, "");
  const whatsappUrl = cleanPhone ? `https://wa.me/${cleanPhone}` : undefined;
  const initialTab =
    resolvedSearch?.tab === "theme" ||
    resolvedSearch?.tab === "hero" ||
    resolvedSearch?.tab === "slides" ||
    resolvedSearch?.tab === "popup" ||
    resolvedSearch?.tab === "template"
      ? resolvedSearch.tab
      : "template";

  return (
    <MobileLandingEditor
      tenantSlug={tenant.slug}
      businessName={tenant.name}
      logoUrl={tenant.logoUrl ?? null}
      whatsappUrl={whatsappUrl}
      initialPayload={editorState.payload}
      initialHasDraft={editorState.hasDraft}
      initialTab={initialTab}
      templatePreviewImages={templatePreviewImages}
    />
  );
}
