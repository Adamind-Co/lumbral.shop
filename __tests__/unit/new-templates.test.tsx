import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, fireEvent, cleanup, screen } from "@testing-library/react";
import { buildDefaultLandingPayload } from "@/lib/types/landing";
import { TemplateRenderer } from "@/luma_templates/TemplateRenderer";
import { ProductDetailRenderer } from "@/luma_templates/ProductDetailRenderer";
import { BakeryCartDrawer } from "@/luma_templates/bakery-cakes/components/BakeryCartDrawer";
import { PetCartDrawer } from "@/luma_templates/pet-market/components/PetCartDrawer";
import { ModernCartDrawer } from "@/luma_templates/modern-market/components/ModernCartDrawer";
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

const SAMPLE_ITEM: LumaCatalogItem = {
  id: "nt-item-1",
  slug: "torta-chocolate",
  name: "Torta de Chocolate",
  description: "Bizcocho húmedo con ganache semiamargo",
  price: 85000,
  imageUrl: "https://example.com/torta.jpg",
  categoryId: "nt-cat-1",
  categoryName: "Tortas Clásicas",
  isAvailable: true,
  isHighlighted: true,
  modifierGroups: [
    {
      id: "grp-size",
      name: "Porciones",
      isRequired: true,
      minSelections: 1,
      maxSelections: 1,
      options: [
        { id: "opt-10", name: "10 porciones", priceExtra: 0, isAvailable: true },
        { id: "opt-20", name: "20 porciones", priceExtra: 35000, isAvailable: true },
      ],
    },
  ],
};

const SAMPLE_CATEGORIES: LumaCatalogCategory[] = [
  {
    id: "nt-cat-1",
    name: "Tortas Clásicas",
    description: "Recetas artesanales",
    parentId: null,
    items: [SAMPLE_ITEM],
    subcategories: [],
  },
  {
    id: "nt-cat-2",
    name: "Cupcakes",
    description: "Por unidad o caja",
    parentId: null,
    items: [],
    subcategories: [],
  },
];

const SAMPLE_TENANT: LumaTenantContext = {
  id: "tenant-new-1",
  slug: "tienda-nueva",
  name: "Tienda Demo",
  description: "Tienda de prueba",
  logoUrl: null,
  coverUrl: null,
  phone: "3001112233",
  address: "Calle 10 # 20-30",
  city: "Bogotá",
  brandColor: "#6B2D26",
  instagramUrl: null,
  facebookUrl: null,
  tiktokUrl: null,
  websiteUrl: null,
  planKey: "PRO",
  isMenuOnly: false,
  isPlanMenuOnly: false,
  allowTakeout: true,
  allowDelivery: true,
  allowWhatsAppOrdering: true,
  whatsappNumber: "3001112233",
  whatsappUrl: "https://wa.me/573001112233",
  isStoreOpen: true,
  businessHours: [],
};

describe("New Templates: bakery-cakes, pet-market, modern-market", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders bakery-cakes Home and ProductDetail with configurable freshnessNote and customOrderBand", async () => {
    const landing = {
      ...buildDefaultLandingPayload(SAMPLE_TENANT.name),
      templateId: "bakery-cakes" as const,
      themeConfig: {
        ...buildDefaultLandingPayload(SAMPLE_TENANT.name).themeConfig,
        templateParamsById: {
          "bakery-cakes": {
            freshnessNote: "Elaboración artesanal bajo pedido.",
          },
        },
      },
    };

    const homeEl = await TemplateRenderer({
      tenant: SAMPLE_TENANT,
      landing,
      categories: SAMPLE_CATEGORIES,
    });
    render(homeEl);
    expect(screen.getByText(/algo personalizado/i)).toBeInTheDocument();
    expect(screen.queryByText(/Cupcakes \(0\)/i)).not.toBeInTheDocument();
    cleanup();

    const detailEl = await ProductDetailRenderer({
      tenant: SAMPLE_TENANT,
      landing,
      item: SAMPLE_ITEM,
      relatedItems: [],
    });
    render(detailEl);
    expect(screen.getByText(/Elaboración artesanal bajo pedido/i)).toBeInTheDocument();
  });

  it("renders pet-market Home with category strip and ProductDetail with careNote", async () => {
    const landing = {
      ...buildDefaultLandingPayload(SAMPLE_TENANT.name),
      templateId: "pet-market" as const,
    };

    const homeEl = await TemplateRenderer({
      tenant: SAMPLE_TENANT,
      landing,
      categories: SAMPLE_CATEGORIES,
    });
    render(homeEl);
    expect(screen.getByRole("navigation", { name: /Accesos por categoría/i })).toBeInTheDocument();
    cleanup();

    const detailEl = await ProductDetailRenderer({
      tenant: SAMPLE_TENANT,
      landing,
      item: SAMPLE_ITEM,
      relatedItems: [],
    });
    render(detailEl);
    expect(screen.getByText(/talla o presentación ideal/i)).toBeInTheDocument();
  });

  it("renders modern-market Home with hero carousel slides, benefits strip, and shippingNote", async () => {
    const landing = {
      ...buildDefaultLandingPayload(SAMPLE_TENANT.name),
      templateId: "modern-market" as const,
      slidesConfig: [
        {
          id: "s1",
          imageUrl: "https://example.com/slide1.jpg",
          title: "Nueva Temporada",
          subtitle: "Envíos a todo el país",
          ctaLabel: "Explorar",
          ctaUrl: "#mm-catalog-main",
          isActive: true,
          sortOrder: 0,
        },
      ],
    };

    const homeEl = await TemplateRenderer({
      tenant: SAMPLE_TENANT,
      landing,
      categories: SAMPLE_CATEGORIES,
    });
    render(homeEl);
    expect(screen.getByText("Nueva Temporada")).toBeInTheDocument();
    expect(screen.getByText("Compra directa y segura")).toBeInTheDocument();
    cleanup();

    const detailEl = await ProductDetailRenderer({
      tenant: SAMPLE_TENANT,
      landing,
      item: SAMPLE_ITEM,
      relatedItems: [],
    });
    render(detailEl);
    expect(screen.getByText(/Despacho coordinado por WhatsApp/i)).toBeInTheDocument();
  });

  it("renders and interacts with BakeryCartDrawer, PetCartDrawer, and ModernCartDrawer", () => {
    const setCart = vi.fn();
    const onClose = vi.fn();
    const cart = [
      {
        id: "line-1",
        menuItem: {
          id: SAMPLE_ITEM.id,
          name: SAMPLE_ITEM.name,
          description: SAMPLE_ITEM.description,
          price: SAMPLE_ITEM.price,
          imageUrl: SAMPLE_ITEM.imageUrl,
          modifierGroups: SAMPLE_ITEM.modifierGroups,
        },
        quantity: 1,
        selections: { "grp-size": ["opt-10"] },
        subtotal: 85000,
      },
    ];

    for (const Drawer of [BakeryCartDrawer, PetCartDrawer, ModernCartDrawer]) {
      render(
        <Drawer
          tenantId={SAMPLE_TENANT.id}
          isOpen={true}
          onClose={onClose}
          cart={cart}
          setCart={setCart}
          whatsappNumber="3001112233"
        />
      );
      expect(screen.getByText("Torta de Chocolate")).toBeInTheDocument();
      expect(screen.getByLabelText("Dirección de entrega")).toBeInTheDocument();

      fireEvent.click(screen.getByRole("tab", { name: /Recoger en tienda/i }));
      expect(screen.queryByLabelText("Dirección de entrega")).not.toBeInTheDocument();
      cleanup();
    }
  });
});
