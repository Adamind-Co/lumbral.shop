import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act, cleanup } from "@testing-library/react";
import { LumaSearchBar } from "@/luma_templates/shared/LumaSearchBar";
import {
  LumaWelcomePopup,
  getWelcomePopupStorageKey,
} from "@/luma_templates/shared/LumaWelcomePopup";
import { ProductDetailRenderer } from "@/luma_templates/ProductDetailRenderer";
import { TemplateRenderer } from "@/luma_templates/TemplateRenderer";
import { LumaCategoryFilter } from "@/luma_templates/shared/LumaCategoryFilter";
import { clearCart } from "@/lib/storefront/core/cart-store";
import { buildDefaultLandingPayload, type TemplateId } from "@/lib/types/landing";
import type {
  LumaCatalogCategory,
  LumaCatalogItem,
  LumaTenantContext,
} from "@/luma_templates/contracts";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const CATEGORIES: LumaCatalogCategory[] = [
  {
    id: "c1",
    name: "Calzado",
    description: null,
    parentId: null,
    items: [
      {
        id: "p1",
        slug: "tenis-running",
        name: "Tenis Running",
        description: "Suela ultraligera",
        price: 180000,
        imageUrl: null,
        categoryId: "c1",
        categoryName: "Calzado",
        isAvailable: true,
        isHighlighted: false,
      },
    ],
    subcategories: [],
  },
];

const SAMPLE_ITEM: LumaCatalogItem = CATEGORIES[0].items[0];

const SAMPLE_TENANT: LumaTenantContext = {
  id: "tenant-core-1",
  slug: "tienda-uno",
  name: "Tienda Uno",
  description: "Moda urbana",
  logoUrl: null,
  coverUrl: null,
  phone: "3001234567",
  address: "Calle 10 # 5-20",
  city: "Medellín",
  brandColor: "#0F3D24",
  instagramUrl: null,
  facebookUrl: null,
  tiktokUrl: null,
  websiteUrl: null,
  planKey: "DEMO",
  // Even if legacy flags are false/true, Luma templates always keep the cart active
  isMenuOnly: true,
  isPlanMenuOnly: true,
  allowTakeout: true,
  allowDelivery: true,
  allowWhatsAppOrdering: false,
  whatsappNumber: "3001234567",
  whatsappUrl: "https://wa.me/573001234567",
  isStoreOpen: true,
  businessHours: [],
};

describe("Storefront Search, Pop-up Store Isolation, Per-Template Product Detail & Cart", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
    clearCart(SAMPLE_TENANT.id);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("waits 1000ms after typing stops before calling the search API (never per-letter)", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        query: "tenis",
        suggestions: [
          {
            id: "p1",
            slug: "tenis-running",
            name: "Tenis Running",
            price: 180000,
            pricing: {
              effectivePrice: 180000,
              originalPrice: null,
              hasDiscount: false,
              discountPercent: 0,
              savingsAmount: 0,
              badgeText: null,
              isExpired: false,
              endsAt: null,
            },
            imageUrl: null,
            categoryId: "c1",
            categoryName: "Calzado",
            subcategoryId: null,
            subcategoryName: null,
            matchedByFuzzy: false,
          },
        ],
        matchedCategories: [],
        didYouMean: null,
        totalMatches: 1,
        matchingItemIds: ["p1"],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <LumaSearchBar
        tenantSlug="mi-tienda"
        categories={CATEGORIES}
        debounceMs={1000}
        searchMode="remote"
      />
    );

    const input = screen.getByRole("combobox");

    fireEvent.change(input, { target: { value: "t" } });
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    fireEvent.change(input, { target: { value: "te" } });
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    fireEvent.change(input, { target: { value: "ten" } });
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    fireEvent.change(input, { target: { value: "tenis" } });

    expect(fetchMock).toHaveBeenCalledTimes(0);

    await act(async () => {
      vi.advanceTimersByTime(999);
    });
    expect(fetchMock).toHaveBeenCalledTimes(0);

    await act(async () => {
      vi.advanceTimersByTime(1);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toContain("/api/storefront/mi-tienda/search?q=tenis");
  });

  it("remembers popup dismissal per store per session (closing tienda-uno does not suppress tienda-dos)", async () => {
    const popupConfig = {
      enabled: true,
      imageUrl: "https://example.com/banner.webp",
      title: "Descuento de Lanzamiento",
      subtitle: "20% OFF hoy",
      ctaLabel: "Ir a comprar",
      ctaUrl: null,
      delayMs: 200,
    };

    const { unmount } = render(
      <LumaWelcomePopup tenantId="tenant-1" tenantSlug="tienda-uno" popup={popupConfig} />
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(250);
    });

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    // Before clicking close, sessionStorage does not mark it dismissed yet
    expect(sessionStorage.getItem(getWelcomePopupStorageKey("tienda-uno"))).toBeNull();

    // User closes the popup on tienda-uno
    fireEvent.click(screen.getByLabelText("Cerrar anuncio"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(sessionStorage.getItem(getWelcomePopupStorageKey("tienda-uno"))).toBe("1");

    unmount();

    // Revisiting tienda-uno in the same session must NOT show the popup again
    const { unmount: unmountReload } = render(
      <LumaWelcomePopup tenantId="tenant-1" tenantSlug="tienda-uno" popup={popupConfig} />
    );
    await act(async () => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    unmountReload();

    // Visiting tienda-dos in the same browser session MUST still show tienda-dos's popup
    render(
      <LumaWelcomePopup
        tenantId="tenant-2"
        tenantSlug="tienda-dos"
        popup={{ ...popupConfig, title: "Promo Tienda Dos" }}
      />
    );
    await act(async () => {
      vi.advanceTimersByTime(250);
    });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Promo Tienda Dos")).toBeInTheDocument();
  });

  it("renders a dedicated template-specific ProductDetail view with active cart for every TemplateId", async () => {
    const templateIds: TemplateId[] = [
      "editorial-clean",
      "boutique-minimal",
      "local-warm",
      "catalog-express",
      "floral-catalog",
    ];

    for (const templateId of templateIds) {
      sessionStorage.clear();
      clearCart(SAMPLE_TENANT.id);
      const landing = {
        ...buildDefaultLandingPayload(SAMPLE_TENANT.name, "#0F3D24", "#F25C19"),
        templateId,
      };

      const element = await ProductDetailRenderer({
        tenant: SAMPLE_TENANT,
        landing,
        item: SAMPLE_ITEM,
        relatedItems: [],
      });
      const { container, unmount } = render(element);

      expect(
        container.querySelector(`[data-template-product-detail="${templateId}"]`)
      ).toBeInTheDocument();

      // Cart header button and add-to-cart CTA must always be present
      expect(screen.getByLabelText("Abrir carrito")).toBeInTheDocument();
      const addBtn = screen.getByRole("button", { name: /Agregar al pedido/i });
      expect(addBtn).toBeInTheDocument();

      fireEvent.click(addBtn);
      // Cart drawer opens and contains the item
      expect(screen.getByText("Tu Pedido")).toBeInTheDocument();
      expect(screen.getAllByText("Tenis Running").length).toBeGreaterThanOrEqual(2);

      unmount();
      cleanup();
    }
  }, 15000);

  it("keeps cart enabled on storefront home across all 4 templates regardless of legacy ordering flags", async () => {
    const templateIds: TemplateId[] = [
      "editorial-clean",
      "boutique-minimal",
      "local-warm",
      "catalog-express",
      "floral-catalog",
    ];

    for (const templateId of templateIds) {
      sessionStorage.clear();
      clearCart(SAMPLE_TENANT.id);
      const landing = {
        ...buildDefaultLandingPayload(SAMPLE_TENANT.name, "#0F3D24", "#F25C19"),
        templateId,
      };

      const element = await TemplateRenderer({
        tenant: SAMPLE_TENANT,
        landing,
        categories: CATEGORIES,
      });
      const { container, unmount } = render(element);

      expect(container.querySelector(`[data-template="${templateId}"]`)).toBeInTheDocument();

      // Quick-add button on catalog product card must work across all templates
      const quickAddBtn = screen.getByLabelText("Agregar Tenis Running");
      expect(quickAddBtn).toBeInTheDocument();
      fireEvent.click(quickAddBtn);

      const stored = sessionStorage.getItem(`luma_cart_${SAMPLE_TENANT.id}`);
      expect(stored).toBeTruthy();
      expect(JSON.parse(stored!)).toHaveLength(1);

      unmount();
      cleanup();
    }
  }, 15000);

  it("displays subcategories even when a store has only 1 root category", () => {
    const onSelectSubcategory = vi.fn();
    render(
      <LumaCategoryFilter
        categories={[
          {
            id: "root-1",
            name: "Ropa",
            description: null,
            parentId: null,
            items: [],
            subcategories: [
              { id: "sub-1", name: "Camisas", description: null, parentId: "root-1", items: [] },
              { id: "sub-2", name: "Pantalones", description: null, parentId: "root-1", items: [] },
            ],
          },
        ]}
        selectedCategoryId="all"
        selectedSubcategoryId="all"
        onSelect={vi.fn()}
        onSelectSubcategory={onSelectSubcategory}
      />
    );

    expect(screen.getByText("Camisas")).toBeInTheDocument();
    expect(screen.getByText("Pantalones")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Camisas"));
    expect(onSelectSubcategory).toHaveBeenCalledWith("sub-1");
  });
});
