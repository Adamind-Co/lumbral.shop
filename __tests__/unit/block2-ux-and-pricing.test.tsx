import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";

const {
  mockRequireActiveTenantSession,
  mockWithTenant,
  mockMediaAsset,
  mockProduct,
  mockCategory,
  mockTenant,
  mockLandingConfig,
} = vi.hoisted(() => ({
  mockRequireActiveTenantSession: vi.fn(),
  mockWithTenant: vi.fn(),
  mockMediaAsset: { findFirst: vi.fn(), delete: vi.fn() },
  mockProduct: { findMany: vi.fn() },
  mockCategory: { count: vi.fn() },
  mockTenant: { findFirst: vi.fn() },
  mockLandingConfig: { findUnique: vi.fn() },
}));

vi.mock("@/lib/tenant-guard", () => ({
  requireActiveTenantSession: () => mockRequireActiveTenantSession(),
}));

vi.mock("@/lib/session", () => ({
  getSession: vi.fn(),
}));

vi.mock("@/lib/db/rls", () => ({
  withTenant: (tenantId: string, fn: (tx: unknown) => Promise<unknown>) =>
    mockWithTenant(tenantId, fn),
}));

vi.mock("@/lib/storage", () => ({
  getStorageProvider: () => ({
    upload: vi.fn(),
    delete: vi.fn().mockResolvedValue(true),
  }),
}));

import { CartDrawer } from "@/components/public/CartDrawer";
import { StorePausedView } from "@/components/public/StorePausedView";
import { SubscriptionPlansCard } from "@/components/dashboard/settings/SubscriptionPlansCard";
import { deleteTenantMediaAction } from "@/app/actions/storage";
import { resolveSafeRedirectPath } from "@/lib/auth-redirect";
import type { StorefrontCartItem } from "@/lib/storefront/core/types";

const SAMPLE_CART: StorefrontCartItem[] = [
  {
    id: "cart-1",
    menuItem: {
      id: "prod-1",
      name: "Camiseta Clásica",
      description: null,
      price: 45000,
      imageUrl: null,
    },
    quantity: 1,
    selections: {},
    subtotal: 45000,
  },
];

describe("Block 2 UX, Storefront, Redirect, Media & Custom Pricing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireActiveTenantSession.mockResolvedValue({
      ok: true,
      session: { userId: "u-1", tenantId: "t-1", role: "TENANT_OWNER" },
    });
    mockWithTenant.mockImplementation(
      async (_tenantId: string, fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          mediaAsset: mockMediaAsset,
          product: mockProduct,
          category: mockCategory,
          tenant: mockTenant,
          landingConfig: mockLandingConfig,
        })
    );
  });

  it("CartDrawer respects allowDelivery and allowTakeout independently of allowWhatsAppOrdering", () => {
    const { rerender } = render(
      <CartDrawer
        tenantId="t-1"
        isOpen
        onClose={vi.fn()}
        cart={SAMPLE_CART}
        setCart={vi.fn()}
        allowTakeout={true}
        allowDelivery={false}
        allowWhatsAppOrdering={true}
        whatsappNumber="573001112233"
      />
    );

    expect(screen.getByRole("button", { name: /Para Recoger/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Domicilio/i })).not.toBeInTheDocument();

    rerender(
      <CartDrawer
        tenantId="t-1"
        isOpen
        onClose={vi.fn()}
        cart={SAMPLE_CART}
        setCart={vi.fn()}
        allowTakeout={false}
        allowDelivery={true}
        allowWhatsAppOrdering={true}
        whatsappNumber="573001112233"
      />
    );

    expect(screen.queryByRole("button", { name: /Para Recoger/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Domicilio/i })).toBeInTheDocument();

    rerender(
      <CartDrawer
        tenantId="t-1"
        isOpen
        onClose={vi.fn()}
        cart={SAMPLE_CART}
        setCart={vi.fn()}
        allowTakeout={false}
        allowDelivery={false}
        allowWhatsAppOrdering={true}
        whatsappNumber="573001112233"
      />
    );

    expect(screen.getByRole("button", { name: /Para Recoger/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Domicilio/i })).not.toBeInTheDocument();
  });

  it("StorePausedView renders clear paused storefront state and owner action", () => {
    render(<StorePausedView storeName="Boutique Sol" />);
    expect(screen.getByText(/Tienda temporalmente pausada/i)).toBeInTheDocument();
    expect(screen.getByText(/Boutique Sol/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Soy el dueño/i })).toHaveAttribute("href", "/login");
  });

  it("SubscriptionPlansCard shows negotiated customPriceCop with special agreement badge", () => {
    render(
      <SubscriptionPlansCard
        currentPlan="EMPRENDEDOR"
        planLabel="Plan Emprendedor"
        priceMonthly={20000}
        customPriceCop={15000}
        subscriptionStatus="ACTIVE"
        currentPeriodEnd={new Date("2026-12-31T00:00:00Z")}
        restaurantName="Tienda Norte"
        tenantSlug="tienda-norte"
      />
    );

    expect(screen.getByText("Tarifa especial acordada")).toBeInTheDocument();
    expect(screen.getByText(/\$\s*15\.000/)).toBeInTheDocument();
  });

  it("deleteTenantMediaAction prevents deleting an image referenced inside LandingConfig", async () => {
    const heroUrl = "https://cdn.lumbral.shop/t-1/hero/banner.webp";
    mockMediaAsset.findFirst.mockResolvedValue({
      id: "asset-1",
      tenantId: "t-1",
      url: heroUrl,
      key: "t-1/hero/banner.webp",
    });
    mockProduct.findMany.mockResolvedValue([]);
    mockCategory.count.mockResolvedValue(0);
    mockTenant.findFirst.mockResolvedValue(null);
    mockLandingConfig.findUnique.mockResolvedValue({
      heroConfig: { imageUrl: heroUrl },
      slidesConfig: [],
      settingsConfig: {},
      draftConfig: null,
    });

    const res = await deleteTenantMediaAction("asset-1");

    expect(res).toEqual(
      expect.objectContaining({
        success: false,
        inUse: true,
      })
    );
    expect(mockMediaAsset.delete).not.toHaveBeenCalled();
  });

  it("resolveSafeRedirectPath preserves internal paths and rejects open redirects or auth loops", () => {
    expect(resolveSafeRedirectPath("/dashboard/catalogo?tab=1")).toBe("/dashboard/catalogo?tab=1");
    expect(resolveSafeRedirectPath("https://evil.com/phish")).toBe("/dashboard/inicio");
    expect(resolveSafeRedirectPath("//evil.com/phish")).toBe("/dashboard/inicio");
    expect(resolveSafeRedirectPath("/\\evil.com")).toBe("/dashboard/inicio");
    expect(resolveSafeRedirectPath("/login")).toBe("/dashboard/inicio");
    expect(resolveSafeRedirectPath("/register?next=1")).toBe("/dashboard/inicio");
    expect(resolveSafeRedirectPath("/dashboard/plan\r\nLocation: evil")).toBe("/dashboard/inicio");
  });
});
