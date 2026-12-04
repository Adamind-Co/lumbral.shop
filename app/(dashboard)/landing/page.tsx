import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { tenantRepository } from "@/lib/repositories/tenant.repository";
import { landingRepository } from "@/lib/repositories/landing.repository";
import { menuRepository } from "@/lib/repositories/menu.repository";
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

  const [tenant, editorState, templateSettings, fullMenu, resolvedSearch] = await Promise.all([
    tenantRepository.findById(session.tenantId),
    landingRepository.getEditorLanding(session.tenantId),
    templateAssetRepository.getAllSettings(),
    menuRepository.getFullMenu(session.tenantId),
    searchParams ?? Promise.resolve({} as { tab?: string }),
  ]);

  if (!tenant) redirect("/login");

  const rootCategories = (fullMenu?.categories ?? [])
    .filter((c) => !c.parentId)
    .map((c) => ({
      id: c.id,
      name: c.name,
      imageUrl: c.imageUrl ?? null,
    }));

  const cleanPhone = (tenant.whatsappNumber || tenant.phone || "").replace(/\D/g, "");
  const whatsappUrl = cleanPhone ? `https://wa.me/${cleanPhone}` : undefined;
  const initialTab =
    resolvedSearch?.tab === "theme" ||
    resolvedSearch?.tab === "hero" ||
    resolvedSearch?.tab === "categories" ||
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
      templatePreviewImages={templateSettings.previewImages}
      disabledTemplateIds={templateSettings.disabledIds}
      initialCategories={rootCategories}
    />
  );
}
