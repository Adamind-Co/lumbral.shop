import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";

vi.mock("@/lib/repositories/access.repository", () => ({
  accessRepository: {
    findAccessRows: vi.fn().mockResolvedValue({ overrides: [], role: null }),
  },
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  updateTag: vi.fn(),
  unstable_cache: (fn: unknown) => fn,
}));

vi.mock("@/lib/session", () => ({
  getSession: vi.fn(),
  deleteSession: vi.fn(),
  revalidateUserSession: vi.fn(),
}));

vi.mock("@/lib/repositories/tenant.repository", () => ({
  tenantRepository: {
    findById: vi.fn(),
    updateSettings: vi.fn(),
    updateBusinessHours: vi.fn(),
  },
}));

vi.mock("@/lib/storage", () => ({
  getStorageProvider: vi.fn(() => ({
    upload: vi.fn(),
    delete: vi.fn().mockResolvedValue(true),
  })),
}));

import { getSession } from "@/lib/session";
import { tenantRepository } from "@/lib/repositories/tenant.repository";
import {
  toggleAvailabilityAction,
  updateItemAction,
  deleteItemAction,
  createModifierGroupAction,
  deleteModifierOptionAction,
  addItemAction,
} from "@/app/actions/menu";
import { uploadImageAction, deleteImageAction } from "@/app/actions/storage";
import { updateStoreLinksAction, updateBusinessHoursAction } from "@/app/actions/settings";
import { buildLumaTenantContext } from "@/lib/storefront/tenant-context";
import { isReservedSlug } from "@/lib/slug";
import { GET as ogImageGet } from "@/app/api/og-image/route";
import { isAllowedOgHostname, isPrivateOrLocalHostname } from "@/lib/security/og-url";

const ACTIVE_TENANT = {
  id: "tenant-a",
  slug: "tienda-a",
  isActive: true,
  subscription: {
    status: "ACTIVE",
    currentPeriodStart: new Date(),
    currentPeriodEnd: new Date(Date.now() + 14 * 86400_000),
    plan: { key: "EMPRENDEDOR" },
  },
};

describe("Security Hardening Regression Suite", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("1. Auth & Mass-Assignment Lockdown (lib/auth.ts & invite-only)", () => {
    it("locks down additionalFields (input: false), disables public signup, and enforces databaseHooks", () => {
      const authSrc = fs.readFileSync(path.join(process.cwd(), "lib", "auth.ts"), "utf8");
      expect(authSrc).toContain("disableSignUp: true");
      expect(authSrc).toContain("minPasswordLength: 8");
      expect(authSrc).toMatch(/tenantId:\s*\{[^}]*input:\s*false/);
      expect(authSrc).toMatch(/role:\s*\{[^}]*input:\s*false/);
      expect(authSrc).toContain("databaseHooks:");
      expect(authSrc).toContain("isBlocked");
    });

    it("removes /register route and blocks reserved slugs", () => {
      const registerPath = path.join(process.cwd(), "app", "(auth)", "register", "page.tsx");
      expect(fs.existsSync(registerPath)).toBe(false);

      for (const slug of ["dashboard", "login", "register", "api", "a", "preview", "terms", "privacy"]) {
        expect(isReservedSlug(slug)).toBe(true);
      }
      expect(isReservedSlug("mi-floristeria-bogota")).toBe(false);
    });
  });

  describe("2. Unauthenticated & Locked-Out Guard on Menu Actions", () => {
    it("rejects all unauthenticated calls to menu mutations", async () => {
      vi.mocked(getSession).mockResolvedValue(null);

      expect((await toggleAvailabilityAction("item-1")).success).toBe(false);
      expect((await updateItemAction({ itemId: "item-1", name: "X", price: 100 })).success).toBe(false);
      expect((await deleteItemAction("item-1")).success).toBe(false);
      expect((await createModifierGroupAction({ menuItemId: "item-1", name: "Size" })).success).toBe(false);
      expect((await deleteModifierOptionAction("opt-1")).success).toBe(false);
    });

    it("rejects negative or non-finite prices on addItemAction", async () => {
      vi.mocked(getSession).mockResolvedValue({
        userId: "u-1",
        tenantId: "tenant-a",
        role: "OWNER",
        plan: "EMPRENDEDOR",
        planId: "p-1",
        expiresAt: new Date(Date.now() + 3600_000),
      });
      vi.mocked(tenantRepository.findById).mockResolvedValue(ACTIVE_TENANT as never);

      const negRes = await addItemAction({ categoryId: "cat-1", name: "Item", price: -500 });
      expect(negRes.success).toBe(false);
      const infRes = await addItemAction({ categoryId: "cat-1", name: "Item", price: Number.POSITIVE_INFINITY });
      expect(infRes.success).toBe(false);
    });
  });

  describe("3. Storage Upload & Delete Authorization", () => {
    it("rejects unauthenticated uploadImageAction and deleteImageAction", async () => {
      vi.mocked(getSession).mockResolvedValue(null);

      const fd = new FormData();
      fd.set("file", new File(["abc"], "pic.png", { type: "image/png" }));

      const uploadRes = await uploadImageAction(fd, "catalogo");
      expect(uploadRes).toHaveProperty("error");

      const deleteRes = await deleteImageAction("tenant-b/catalogo/pic.webp");
      expect(deleteRes.success).toBe(false);
    });

    it("blocks path traversal, unknown folders, SVG uploads, and non-admin writes to admin folders", async () => {
      vi.mocked(getSession).mockResolvedValue({
        userId: "u-1",
        email: "owner@tienda.co",
        emailVerified: true,
        tenantId: "tenant-a",
        role: "OWNER",
        plan: "EMPRENDEDOR",
        planId: "p-1",
        expiresAt: new Date(Date.now() + 3600_000),
      });
      vi.mocked(tenantRepository.findById).mockResolvedValue(ACTIVE_TENANT as never);

      const fd = new FormData();
      fd.set("file", new File(["abc"], "pic.png", { type: "image/png" }));

      expect(await uploadImageAction(fd, "../tenant-b")).toHaveProperty("error");
      expect(await uploadImageAction(fd, "random-folder")).toHaveProperty("error");
      expect(await uploadImageAction(fd, "payment-methods")).toHaveProperty("error");

      // "share" (link preview image) is allowed: it gets past the folder check to image validation
      expect(await uploadImageAction(fd, "share")).toEqual({
        error: "El archivo no es una imagen válida o está dañado.",
      });

      const svgFd = new FormData();
      svgFd.set("file", new File(["<svg/>"], "xss.svg", { type: "image/svg+xml" }));
      expect(await uploadImageAction(svgFd, "catalogo")).toHaveProperty("error");
    });

    it("prevents cross-tenant deletion in deleteImageAction", async () => {
      vi.mocked(getSession).mockResolvedValue({
        userId: "u-1",
        email: "owner@tienda.co",
        emailVerified: true,
        tenantId: "tenant-a",
        role: "OWNER",
        plan: "EMPRENDEDOR",
        planId: "p-1",
        expiresAt: new Date(Date.now() + 3600_000),
      });
      vi.mocked(tenantRepository.findById).mockResolvedValue(ACTIVE_TENANT as never);

      const crossRes = await deleteImageAction("tenant-b/catalogo/secret.webp");
      expect(crossRes.success).toBe(false);

      const traversalRes = await deleteImageAction("tenant-a/../tenant-b/secret.webp");
      expect(traversalRes.success).toBe(false);
    });
  });

  describe("4. Stored XSS Prevention & Business Hours Validation", () => {
    it("rejects javascript: URLs in updateStoreLinksAction and strips unsafe URLs in buildLumaTenantContext", async () => {
      vi.mocked(getSession).mockResolvedValue({
        userId: "u-1",
        tenantId: "tenant-a",
        role: "OWNER",
        plan: "EMPRENDEDOR",
        planId: "p-1",
        expiresAt: new Date(Date.now() + 3600_000),
      });
      vi.mocked(tenantRepository.findById).mockResolvedValue(ACTIVE_TENANT as never);

      const res = await updateStoreLinksAction({
        instagramUrl: "javascript:alert(document.cookie)",
        facebookUrl: "",
        tiktokUrl: "",
        websiteUrl: "",
      });
      expect(res.success).toBe(false);
      expect(tenantRepository.updateSettings).not.toHaveBeenCalled();

      const ctx = buildLumaTenantContext({
        id: "t1",
        slug: "t1",
        name: "Store",
        description: null,
        logoUrl: "javascript:alert(1)",
        coverUrl: null,
        phone: null,
        address: null,
        city: null,
        brandColor: "#000000",
        instagramUrl: "javascript:alert(1)",
        facebookUrl: "https://facebook.com/store",
        tiktokUrl: null,
        websiteUrl: "data:text/html,<script>alert(1)</script>",
        timezone: "America/Bogota",
        allowTakeout: true,
        allowDelivery: true,
        allowWhatsAppOrdering: true,
        whatsappNumber: null,
        businessHours: [],
      });

      expect(ctx.logoUrl).toBeNull();
      expect(ctx.instagramUrl).toBeNull();
      expect(ctx.websiteUrl).toBeNull();
      expect(ctx.facebookUrl).toBe("https://facebook.com/store");
    });

    it("rejects invalid business hours formats", async () => {
      vi.mocked(getSession).mockResolvedValue({
        userId: "u-1",
        tenantId: "tenant-a",
        role: "OWNER",
        plan: "EMPRENDEDOR",
        planId: "p-1",
        expiresAt: new Date(Date.now() + 3600_000),
      });
      vi.mocked(tenantRepository.findById).mockResolvedValue(ACTIVE_TENANT as never);

      const invalidDay = await updateBusinessHoursAction([
        { dayOfWeek: 9, openTime: "08:00", closeTime: "18:00" },
      ]);
      expect(invalidDay.success).toBe(false);

      const invalidTime = await updateBusinessHoursAction([
        { dayOfWeek: 1, openTime: "25:99", closeTime: "18:00" },
      ]);
      expect(invalidTime.success).toBe(false);
    });
  });

  describe("5. OG Image Proxy SSRF Guard", () => {
    it("blocks private IPs, bracketed IPv6 loopback, and non-allowlisted external hosts", async () => {
      expect(isPrivateOrLocalHostname("[::1]")).toBe(true);
      expect(isPrivateOrLocalHostname("fe80::1")).toBe(true);
      expect(isPrivateOrLocalHostname("169.254.169.254")).toBe(true);
      expect(isPrivateOrLocalHostname("100.64.0.1")).toBe(true);
      expect(isAllowedOgHostname("evil.attacker.com")).toBe(false);
      expect(isAllowedOgHostname("lumbral.shop")).toBe(true);

      const res1 = await ogImageGet(new Request("https://lumbral.shop/api/og-image?url=https://evil.attacker.com/a.png"));
      expect(res1.status).toBe(403);

      const res2 = await ogImageGet(new Request("https://lumbral.shop/api/og-image?url=http://[::1]:8080/a.png"));
      expect(res2.status).toBe(403);
    });
  });
});
