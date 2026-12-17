import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, fireEvent, cleanup, screen } from "@testing-library/react";
import { buildDefaultLandingPayload } from "@/lib/types/landing";
import { TemplateRenderer } from "@/luma_templates/TemplateRenderer";
import { ProductDetailRenderer } from "@/luma_templates/ProductDetailRenderer";
import { BakeryCartDrawer } from "@/luma_templates/bakery-cakes/components/BakeryCartDrawer";
import {
  buildBakeryServiceParts,
  groupBusinessHours,
} from "@/luma_templates/bakery-cakes/utils/bakery-mapping";
import type {
  LumaCatalogCategory,
  LumaCatalogItem,
  LumaTenantContext,
} from "@/luma_templates/contracts";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    back: vi.fn(),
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

function makeTenant(overrides: Partial<LumaTenantContext> = {}): LumaTenantContext {
  return {
    id: "tenant-vit-1",
    slug: "mi-vitrina",
    name: "Tienda Demo",
    description: "Regalos y detalles",
    logoUrl: null,
    coverUrl: null,
    phone: "573193035676",
    address: "Cra 43E # 50-50",
    city: "Medellín",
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
    whatsappNumber: "573193035676",
    whatsappUrl: "https://wa.me/573193035676",
    timezone: "America/Bogota",
    isStoreOpen: true,
    businessHours: [
      { dayOfWeek: 1, openTime: "08:00", closeTime: "17:00" },
      { dayOfWeek: 2, openTime: "08:00", closeTime: "17:00" },
      { dayOfWeek: 3, openTime: "08:00", closeTime: "17:00" },
      { dayOfWeek: 4, openTime: "08:00", closeTime: "17:00" },
      { dayOfWeek: 5, openTime: "08:00", closeTime: "17:00" },
      { dayOfWeek: 6, openTime: "08:00", closeTime: "17:00" },
    ],
    ...overrides,
  };
}

function makeItems(count: number): LumaCatalogItem[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `vit-item-${idx + 1}`,
    slug: `producto-${idx + 1}`,
    name: `Producto ${idx + 1}`,
    description: `Descripción del producto ${idx + 1}`,
    price: 90000 + idx * 5000,
    imageUrl: `https://example.com/p-${idx + 1}.jpg`,
    categoryId: "cat-1",
    categoryName: "Destacados",
    isAvailable: true,
    isHighlighted: idx < 4,
  }));
}

describe("Plantilla La Vitrina (bakery-cakes)", () => {
  afterEach(() => {
    cleanup();
  });

  it("handles 0, 1, 3, and 20 products with adaptive layout and hides 'Más pedidos' below 4 items", async () => {
    const tenant = makeTenant({ name: "Zapatería Norte" });
    const landing = {
      ...buildDefaultLandingPayload(tenant.name),
      templateId: "bakery-cakes" as const,
    };

    // 0 products
    const el0 = await TemplateRenderer({ tenant, landing, categories: [] });
    render(el0);
    expect(screen.getByText(/Pronto tendremos novedades en Zapatería Norte/i)).toBeInTheDocument();
    expect(screen.queryByText("Más pedidos")).not.toBeInTheDocument();
    expect(screen.queryByText(/Horneado fresco/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Recogida en pastelería/i)).not.toBeInTheDocument();
    cleanup();

    // 1 product
    const cat1: LumaCatalogCategory[] = [
      { id: "cat-1", name: "Calzado", description: null, items: makeItems(1), subcategories: [] },
    ];
    const el1 = await TemplateRenderer({ tenant, landing, categories: cat1 });
    const render1 = render(el1);
    expect(screen.queryByText("Más pedidos")).not.toBeInTheDocument();
    expect(render1.container.querySelector('[class*="cardSingle"]')).not.toBeNull();
    cleanup();

    // 3 products
    const cat3: LumaCatalogCategory[] = [
      { id: "cat-1", name: "Calzado", description: null, items: makeItems(3), subcategories: [] },
    ];
    const el3 = await TemplateRenderer({ tenant, landing, categories: cat3 });
    const render3 = render(el3);
    expect(screen.queryByText("Más pedidos")).not.toBeInTheDocument();
    expect(render3.container.querySelector('[class*="gridCentered"]')).not.toBeNull();
    cleanup();

    // 20 products
    const cat20: LumaCatalogCategory[] = [
      { id: "cat-1", name: "Calzado", description: null, items: makeItems(20), subcategories: [] },
    ];
    const el20 = await TemplateRenderer({ tenant, landing, categories: cat20 });
    render(el20);
    expect(screen.getByText("Más pedidos")).toBeInTheDocument();
    expect(screen.getByText("Todo el catálogo")).toBeInTheDocument();
  });

  it("computes America/Bogota delivery availability with minLeadHours and groups business hours", () => {
    const tenant = makeTenant();
    // Friday 14:00 America/Bogota = 19:00 UTC
    const fridayAfternoon = new Date("2026-12-11T19:00:00.000Z");

    const immediate = buildBakeryServiceParts(tenant, 0, fridayAfternoon);
    expect(immediate.isOpen).toBe(true);
    expect(immediate.parts).toContain("Pide para hoy");

    // With 24h lead time, "Pide para hoy" must NOT appear
    const withLead = buildBakeryServiceParts(tenant, 24, fridayAfternoon);
    expect(withLead.parts).not.toContain("Pide para hoy");
    expect(withLead.parts).toContain("Anticipación mín. 24 h");

    const grouped = groupBusinessHours(tenant.businessHours);
    expect(grouped).toEqual(["Lunes a sábado, 08:00–17:00"]);
  });

  it("renders ProductDetail with counter, smart CTA, savings without 'Precio original', and WhatsApp with option", async () => {
    const tenant = makeTenant();
    const landing = {
      ...buildDefaultLandingPayload(tenant.name),
      templateId: "bakery-cakes" as const,
    };
    const item: LumaCatalogItem = {
      ...makeItems(1)[0],
      price: 100000,
      compareAtPrice: 120000,
      images: ["https://example.com/a.jpg", "https://example.com/b.jpg"],
      modifierGroups: [
        {
          id: "grp-talla",
          name: "Talla",
          isRequired: true,
          minSelections: 1,
          maxSelections: 1,
          options: [{ id: "opt-38", name: "38", priceExtra: 0, isAvailable: true }],
        },
      ],
    };

    const el = await ProductDetailRenderer({
      tenant,
      landing,
      item,
      relatedItems: [],
    });
    render(el);

    expect(screen.getByText("1/2")).toBeInTheDocument();
    expect(screen.queryByText("Precio original")).not.toBeInTheDocument();
    expect(screen.getByText(/Ahorras \$ 20\.000/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Selecciona tu talla/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "38" }));
    expect(screen.getByRole("button", { name: /Agregar al carrito/i })).toBeInTheDocument();

    const waLink = screen.getByRole("link", { name: /Consultar por WhatsApp/i });
    expect(decodeURIComponent(waLink.getAttribute("href") ?? "")).toContain("Talla: 38");
  });

  it("supports scheduling, lead time, delivery zones, and photo hint in BakeryCartDrawer", () => {
    const setCart = vi.fn();
    const onClose = vi.fn();
    const item = makeItems(1)[0];

    render(
      <BakeryCartDrawer
        tenantId="tenant-vit-1"
        isOpen={true}
        onClose={onClose}
        cart={[
          {
            id: "line-1",
            menuItem: {
              id: item.id,
              name: item.name,
              description: item.description,
              price: item.price,
              imageUrl: item.imageUrl,
            },
            quantity: 1,
            selections: {},
            subtotal: item.price,
          },
        ]}
        setCart={setCart}
        whatsappNumber="573193035676"
        minLeadHours={24}
        deliveryZonesInfo="Norte $6.000 · Centro $5.000"
      />
    );

    expect(screen.queryByRole("button", { name: "Hoy" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mañana" })).toBeInTheDocument();
    expect(screen.getByText(/Norte \$6\.000/i)).toBeInTheDocument();
    expect(screen.getByText(/foto de referencia/i)).toBeInTheDocument();
  });
});
