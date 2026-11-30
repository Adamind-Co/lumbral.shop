import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { isSuperAdmin } from "@/lib/admin-auth";
import { tenantRepository } from "@/lib/repositories/tenant.repository";
import { landingRepository } from "@/lib/repositories/landing.repository";
import { getCachedPublicMenu } from "@/lib/repositories/cached-data";
import { buildCatalogCategoriesFromMenu } from "@/lib/storefront/catalog-serializer";
import { buildLumaTenantContext } from "@/lib/storefront/tenant-context";
import { validateAndSanitizeLandingPayload } from "@/lib/storefront/core/landing-schema";
import { TemplateRenderer } from "@/luma_templates/TemplateRenderer";
import type { TemplateId } from "@/lib/types/landing";

export const dynamic = "force-dynamic";

interface PreviewPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ templateId?: string }>;
}

/**
 * Isolated draft-mode storefront preview rendered inside an <iframe> from MobileLandingEditor.
 * Guarantees real mobile viewport rendering and zero dashboard CSS/JS leakage.
 */
export default async function StorefrontPreviewPage({
  params,
  searchParams,
}: PreviewPageProps) {
  const { slug } = await params;
  const resolvedSearch = await searchParams;

  const [session, tenant] = await Promise.all([
    getSession(),
    tenantRepository.findBySlug(slug),
  ]);

  if (!tenant) notFound();

  if (!session || (session.tenantId !== tenant.id && !isSuperAdmin(session))) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
          textAlign: "center",
          fontSize: 14,
          color: "#64748B",
        }}
      >
        Inicia sesión con la cuenta de esta tienda para ver la vista previa.
      </div>
    );
  }

  const [editorState, menu] = await Promise.all([
    landingRepository.getEditorLanding(tenant.id),
    getCachedPublicMenu(tenant.id),
  ]);

  const overrideTemplate = resolvedSearch.templateId as TemplateId | undefined;
  const payload = validateAndSanitizeLandingPayload(
    overrideTemplate
      ? { ...editorState.payload, templateId: overrideTemplate }
      : editorState.payload,
    tenant.name
  );

  const categories = buildCatalogCategoriesFromMenu(menu);
  const tenantContext = buildLumaTenantContext(tenant);

  return (
    <TemplateRenderer
      tenant={tenantContext}
      landing={payload}
      categories={categories}
      isPreview={true}
    />
  );
}
