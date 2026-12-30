import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { tenantRepository } from "@/lib/repositories/tenant.repository";
import { landingRepository } from "@/lib/repositories/landing.repository";
import { menuRepository } from "@/lib/repositories/menu.repository";
import { templateAssetRepository } from "@/lib/repositories/template-asset.repository";
import { paymentMethodRepository } from "@/lib/repositories/payment-method.repository";
import {
  MobileLandingEditor,
  type EditorTab,
} from "@/components/dashboard/landing/MobileLandingEditor";
import type { Metadata } from "next";
import { requirePagePermission } from "@/lib/access/server";

export const metadata: Metadata = {
  title: "Diseño de Tienda — Lumbral",
};

function resolveInitialTab(rawTab?: string): EditorTab {
  switch (rawTab) {
    case "appearance":
    case "theme":
      return "appearance";
    case "hero":
    case "slides":
      return "hero";
    case "catalog":
    case "categories":
      return "catalog";
    case "popup":
      return "popup";
    default:
      return "template";
  }
}

export default async function DashboardTiendaDisenoPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  await requirePagePermission("store.design");
  const session = await getSession();
  if (!session) redirect("/login");

  const [tenant, editorState, templateSettings, fullMenu, resolvedSearch, availablePaymentMethods] = await Promise.all([
    tenantRepository.findById(session.tenantId),
    landingRepository.getEditorLanding(session.tenantId),
    templateAssetRepository.getAllSettings(),
    menuRepository.getFullMenu(session.tenantId),
    searchParams ?? Promise.resolve({} as { tab?: string }),
    paymentMethodRepository.listActive(),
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
  const initialTab = resolveInitialTab(resolvedSearch?.tab);

  return (
    <MobileLandingEditor
      tenantSlug={tenant.slug}
      businessName={tenant.name}
      city={tenant.city ?? null}
      logoUrl={tenant.logoUrl ?? null}
      whatsappUrl={whatsappUrl}
      initialPayload={editorState.payload}
      initialPublishedPayload={editorState.publishedPayload}
      initialHasDraft={editorState.hasDraft}
      initialTab={initialTab}
      templatePreviewImages={templateSettings.previewImages}
      disabledTemplateIds={templateSettings.disabledIds}
      initialCategories={rootCategories}
      availablePaymentMethods={availablePaymentMethods}
    />
  );
}
