import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("@/lib/repositories/access.repository", () => ({
  accessRepository: {
    findAccessRows: vi.fn().mockResolvedValue({ overrides: [], role: null }),
  },
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache: (fn: unknown) => fn,
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock("@/lib/session", () => ({
  getSession: vi.fn(),
}));

vi.mock("@/lib/admin-auth", () => ({
  isSuperAdmin: vi.fn(),
}));

vi.mock("@/lib/repositories/template-asset.repository", () => ({
  templateAssetRepository: {
    getDisabledTemplateIds: vi.fn(),
    setTemplateEnabled: vi.fn(),
    upsertPreviewImage: vi.fn(),
    isTemplateEnabled: vi.fn(),
  },
}));

vi.mock("@/lib/repositories/landing.repository", () => ({
  landingRepository: {
    getEditorLanding: vi.fn(),
    saveDraft: vi.fn(),
    publishLanding: vi.fn(),
  },
}));

vi.mock("@/lib/repositories/tenant.repository", () => ({
  tenantRepository: {
    findById: vi.fn(),
  },
}));

vi.mock("@/app/actions/storage", () => ({
  uploadImageAction: vi.fn(),
}));

import { getSession } from "@/lib/session";
import { isSuperAdmin } from "@/lib/admin-auth";
import { templateAssetRepository } from "@/lib/repositories/template-asset.repository";
import { landingRepository } from "@/lib/repositories/landing.repository";
import { tenantRepository } from "@/lib/repositories/tenant.repository";
import { toggleTemplateEnabledAction } from "@/app/actions/template-assets";
import { saveLandingDraftAction } from "@/app/actions/landing";
import { LUMA_TEMPLATES } from "@/lib/templates/registry";
import { buildDefaultLandingPayload } from "@/lib/types/landing";
import { TemplatePreviewsManager } from "@/components/admin/templates/TemplatePreviewsManager";

describe("Admin Template Enable / Disable", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects toggleTemplateEnabledAction for non-superadmin users", async () => {
    vi.mocked(getSession).mockResolvedValue({
      userId: "u1",
      tenantId: "t1",
      role: "OWNER",
    } as never);
    vi.mocked(isSuperAdmin).mockReturnValue(false);

    const res = await toggleTemplateEnabledAction("editorial-clean", false);
    expect(res.success).toBe(false);
    expect(templateAssetRepository.setTemplateEnabled).not.toHaveBeenCalled();
  });

  it("prevents disabling the last remaining enabled template", async () => {
    vi.mocked(getSession).mockResolvedValue({
      userId: "admin-1",
      tenantId: "t1",
      role: "SUPERADMIN",
    } as never);
    vi.mocked(isSuperAdmin).mockReturnValue(true);

    const allExceptFirst = LUMA_TEMPLATES.slice(1).map((t) => t.id);
    vi.mocked(templateAssetRepository.getDisabledTemplateIds).mockResolvedValue(
      allExceptFirst
    );

    const res = await toggleTemplateEnabledAction(LUMA_TEMPLATES[0].id, false);
    expect(res.success).toBe(false);
    expect(res.message).toContain("al menos una plantilla habilitada");
    expect(templateAssetRepository.setTemplateEnabled).not.toHaveBeenCalled();
  });

  it("allows superadmin to disable and re-enable a template", async () => {
    vi.mocked(getSession).mockResolvedValue({
      userId: "admin-1",
      tenantId: "t1",
      role: "SUPERADMIN",
    } as never);
    vi.mocked(isSuperAdmin).mockReturnValue(true);
    vi.mocked(templateAssetRepository.getDisabledTemplateIds).mockResolvedValue([]);
    vi.mocked(templateAssetRepository.setTemplateEnabled).mockResolvedValue({} as never);

    const disableRes = await toggleTemplateEnabledAction("local-warm", false);
    expect(disableRes.success).toBe(true);
    expect(templateAssetRepository.setTemplateEnabled).toHaveBeenCalledWith(
      "local-warm",
      false
    );

    const enableRes = await toggleTemplateEnabledAction("local-warm", true);
    expect(enableRes.success).toBe(true);
    expect(templateAssetRepository.setTemplateEnabled).toHaveBeenCalledWith(
      "local-warm",
      true
    );
  });

  it("blocks switching to a disabled template in saveLandingDraftAction, while allowing edits on already-assigned disabled template", async () => {
    vi.mocked(getSession).mockResolvedValue({
      userId: "u1",
      tenantId: "tenant-1",
      role: "OWNER",
    } as never);
    vi.mocked(isSuperAdmin).mockReturnValue(false);
    vi.mocked(tenantRepository.findById).mockResolvedValue({
      id: "tenant-1",
      slug: "mi-tienda",
      isActive: true,
      subscription: {
        status: "ACTIVE",
        currentPeriodStart: new Date(),
        currentPeriodEnd: new Date(Date.now() + 14 * 86400_000),
        plan: { key: "EMPRENDEDOR" },
      },
    } as never);
    vi.mocked(templateAssetRepository.isTemplateEnabled).mockResolvedValue(false);

    const currentPayload = buildDefaultLandingPayload("Mi Tienda");
    currentPayload.templateId = "editorial-clean";

    vi.mocked(landingRepository.getEditorLanding).mockResolvedValue({
      payload: currentPayload,
      publishedPayload: currentPayload,
      hasDraft: false,
      publishedAt: null,
    });

    const switchPayload = {
      ...currentPayload,
      templateId: "local-warm" as const,
    };

    const blocked = await saveLandingDraftAction(switchPayload);
    expect(blocked.success).toBe(false);
    expect(blocked.message).toContain("deshabilitada");
    expect(landingRepository.saveDraft).not.toHaveBeenCalled();

    // Same templateId as current -> allowed
    const allowed = await saveLandingDraftAction(currentPayload);
    expect(allowed.success).toBe(true);
    expect(landingRepository.saveDraft).toHaveBeenCalled();
  });

  it("renders TemplatePreviewsManager with disabled state and toggles via server action", async () => {
    vi.mocked(getSession).mockResolvedValue({
      userId: "admin-1",
      tenantId: "t1",
      role: "SUPERADMIN",
    } as never);
    vi.mocked(isSuperAdmin).mockReturnValue(true);
    vi.mocked(templateAssetRepository.getDisabledTemplateIds).mockResolvedValue([
      "local-warm",
    ]);
    vi.mocked(templateAssetRepository.setTemplateEnabled).mockResolvedValue({} as never);

    render(
      <TemplatePreviewsManager
        initialPreviewImages={{}}
        initialDisabledIds={["local-warm"]}
      />
    );

    expect(
      screen.getByText(`${LUMA_TEMPLATES.length - 1} de ${LUMA_TEMPLATES.length} habilitadas`)
    ).toBeInTheDocument();
    expect(screen.getByText("Deshabilitada")).toBeInTheDocument();

    const enableBtn = screen.getByRole("button", { name: "Habilitar plantilla" });
    fireEvent.click(enableBtn);

    await waitFor(() => {
      expect(templateAssetRepository.setTemplateEnabled).toHaveBeenCalledWith(
        "local-warm",
        true
      );
    });
  });
});
