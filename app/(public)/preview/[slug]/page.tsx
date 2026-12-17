import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { isSuperAdmin } from "@/lib/admin-auth";
import { tenantRepository } from "@/lib/repositories/tenant.repository";
import { landingRepository } from "@/lib/repositories/landing.repository";
import { menuRepository } from "@/lib/repositories/menu.repository";
import { paymentMethodRepository } from "@/lib/repositories/payment-method.repository";
import { getCachedPublicMenu } from "@/lib/repositories/cached-data";
import { buildCatalogCategoriesFromMenu } from "@/lib/storefront/catalog-serializer";
import { buildLumaTenantContext } from "@/lib/storefront/tenant-context";
import { isTenantSubscriptionLockedOut } from "@/lib/storefront/storefront-data";
import { validateAndSanitizeLandingPayload } from "@/lib/storefront/core/landing-schema";
import { TemplateRenderer } from "@/luma_templates/TemplateRenderer";
import type { TemplateId } from "@/lib/types/landing";

export const dynamic = "force-dynamic";

interface PreviewPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    templateId?: string;
    draftState?: string;
    rev?: string;
  }>;
}

/**
 * Isolated draft-mode storefront preview rendered inside an <iframe> from MobileLandingEditor.
 * Supports real-time unsaved editor state via sanitized `draftState` query parameter.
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

  if (!isSuperAdmin(session) && (!tenant.isActive || isTenantSubscriptionLockedOut(tenant))) {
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
          color: "#991B1B",
        }}
      >
        Tu suscripción está vencida o suspendida. Renueva tu plan para previsualizar la tienda.
      </div>
    );
  }

  const useFreshMenu = Boolean(resolvedSearch.rev);
  const [editorState, menu] = await Promise.all([
    landingRepository.getEditorLanding(tenant.id),
    useFreshMenu
      ? menuRepository.getFullMenu(tenant.id)
      : getCachedPublicMenu(tenant.id),
  ]);

  let rawCandidate: unknown = editorState.payload;

  if (typeof resolvedSearch.draftState === "string" && resolvedSearch.draftState.trim()) {
    try {
      const parsed = JSON.parse(resolvedSearch.draftState);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        rawCandidate = parsed;
      }
    } catch {
      // Fallback safely to stored editor payload if query state is truncated or invalid
    }
  } else if (resolvedSearch.templateId) {
    rawCandidate = {
      ...editorState.payload,
      templateId: resolvedSearch.templateId as TemplateId,
    };
  }

  const sanitized = validateAndSanitizeLandingPayload(rawCandidate, tenant.name);
  const payload = await paymentMethodRepository.enrichLandingPayload({
    ...sanitized,
    footerConfig: editorState.payload.footerConfig,
  });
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
