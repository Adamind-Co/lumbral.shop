import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, fireEvent, cleanup, screen } from "@testing-library/react";
import { buildDefaultLandingPayload } from "@/lib/types/landing";
import { UrbanCatalogProductDetail } from "@/luma_templates/urban-catalog/components/UrbanCatalogProductDetail";
import { UrbanCategoryDrawer } from "@/luma_templates/urban-catalog/components/UrbanCategoryDrawer";
import { UrbanStoreFooter } from "@/luma_templates/urban-catalog/components/UrbanStoreFooter";
import {
  formatPhoneForDisplay,
  getStoreStatusSummary,
} from "@/luma_templates/urban-catalog/utils/formatHours";
import type { LumaCatalogItem, LumaTenantContext } from "@/luma_templates/contracts";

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

const SAMPLE_TENANT: LumaTenantContext = {
  id: "tenant-uc-1",
  slug: "urban-demo",
  name: "Urban Studio",
  description: "Moda urbana",
  logoUrl: null,
  coverUrl: null,
  phone: "3001112233",
  address: "Cra 15 # 80-10",
  city: "Bogotá",
  brandColor: "#111111",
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
  businessHours: [
    { dayOfWeek: 1, openTime: "09:00", closeTime: "19:00", isClosed: false },
    { dayOfWeek: 2, openTime: "09:00", closeTime: "19:00", isClosed: false },
  ],
};

const BASE_ITEM: LumaCatalogItem = {
  id: "uc-item-1",
  slug: "chaqueta-oversize",
  name: "Chaqueta Oversize",
  description: "Corta.",
  price: 189000,
  imageUrl: "https://example.com/jacket.jpg",
  categoryId: "cat-1",
  categoryName: "Chaquetas",
  isAvailable: true,
  isHighlighted: true,
};

describe("Urban Catalog refinements", () => {
  afterEach(() => {
    cleanup();
  });

  it("shows 'Ver más' / 'Ver menos' only when product description is long", () => {
    const landing = {
      ...buildDefaultLandingPayload(SAMPLE_TENANT.name),
      templateId: "urban-catalog" as const,
    };

    render(
      <UrbanCatalogProductDetail
        tenant={SAMPLE_TENANT}
        landing={landing}
        item={BASE_ITEM}
        relatedItems={[]}
      />
    );
    expect(screen.queryByRole("button", { name: /Ver más/i })).not.toBeInTheDocument();
    cleanup();

    const longDesc =
      "Chaqueta confeccionada en algodón pesado de 420gsm con costuras reforzadas, corte amplio estilo streetwear, bolsillos laterales funcionales y acabado prelavado para conservar su forma original tras cada uso.";

    render(
      <UrbanCatalogProductDetail
        tenant={SAMPLE_TENANT}
        landing={landing}
        item={{ ...BASE_ITEM, description: longDesc }}
        relatedItems={[]}
      />
    );

    const toggleBtn = screen.getByRole("button", { name: /Ver más/i });
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(toggleBtn);
    expect(screen.getByRole("button", { name: /Ver menos/i })).toHaveAttribute(
      "aria-expanded",
      "true"
    );
    expect(screen.getAllByText(longDesc)).toHaveLength(1);
  });

  it("renders single discount tag without 'Precio original', size guide link, smart CTA, and WhatsApp with size", () => {
    const landing = {
      ...buildDefaultLandingPayload(SAMPLE_TENANT.name),
      templateId: "urban-catalog" as const,
    };

    const itemWithSizes: LumaCatalogItem = {
      ...BASE_ITEM,
      price: 200000,
      compareAtPrice: 250000,
      images: [
        "https://example.com/1.jpg",
        "https://example.com/2.jpg",
        "https://example.com/3.jpg",
      ],
      modifierGroups: [
        {
          id: "grp-talla",
          name: "Talla",
          isRequired: true,
          minSelections: 1,
          maxSelections: 1,
          options: [
            { id: "opt-m", name: "M", priceExtra: 0, isAvailable: true },
            { id: "opt-l", name: "L", priceExtra: 0, isAvailable: false },
          ],
        },
      ],
      details: {
        recommendations: [
          {
            id: "rec-size",
            type: "size_guide",
            title: "Guía de tallas",
            content: "Medidas en centímetros.",
          },
        ],
      },
    };

    render(
      <UrbanCatalogProductDetail
        tenant={SAMPLE_TENANT}
        landing={landing}
        item={itemWithSizes}
        relatedItems={[
          {
            ...BASE_ITEM,
            id: "rel-1",
            slug: "pantalon-cargo",
            name: "Pantalón Cargo",
          },
        ]}
      />
    );

    expect(screen.getByText("1/3")).toBeInTheDocument();
    expect(screen.queryByText("Precio original")).not.toBeInTheDocument();
    expect(screen.queryByText("OBLIGATORIO")).not.toBeInTheDocument();
    expect(screen.getAllByText("-20%")).toHaveLength(1);
    expect(screen.getByText(/Ahorras \$ 50\.000/i)).toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: /Guía de tallas/i })
    ).toHaveLength(2);
    expect(screen.getByRole("button", { name: "L" })).toBeDisabled();

    const ctaBefore = screen.getByRole("button", { name: /Selecciona tu talla/i });
    expect(ctaBefore).not.toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "M" }));
    expect(screen.getByRole("button", { name: /Agregar al carrito/i })).toBeInTheDocument();

    const waLink = screen.getByRole("link", { name: /Consultar por WhatsApp/i });
    expect(decodeURIComponent(waLink.getAttribute("href") ?? "")).toContain("Talla: M");
  });

  it("keeps business hours collapsed behind 'Consultar horarios' in footer and sidebar drawer", () => {
    render(<UrbanStoreFooter tenant={SAMPLE_TENANT} categories={[]} />);

    expect(screen.queryByText("09:00 – 19:00")).not.toBeInTheDocument();
    const footerHoursBtn = screen.getByRole("button", { name: /Horarios/i });
    fireEvent.click(footerHoursBtn);
    expect(screen.getAllByText("09:00 – 19:00").length).toBeGreaterThan(0);
    cleanup();

    render(
      <UrbanCategoryDrawer
        tenantKey={SAMPLE_TENANT.id}
        tenant={SAMPLE_TENANT}
        categories={[]}
        primaryColor="#111111"
      />
    );
    fireEvent.click(screen.getByRole("button", { name: /Abrir menú de categorías/i }));
    expect(screen.queryByText("09:00 – 19:00")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Consultar horarios/i }));
    expect(screen.getAllByText("09:00 – 19:00").length).toBeGreaterThan(0);
  });

  it("calculates America/Bogota next opening, formats phone, links Google Maps, and hides missing merchant legal fields", () => {
    // 2026-12-11T20:00:00-05:00 is Friday 20:00 in America/Bogota (after 19:00 close)
    const fridayNight = new Date("2026-12-12T01:00:00.000Z");
    const status = getStoreStatusSummary(
      [
        { dayOfWeek: 5, openTime: "09:00", closeTime: "19:00" },
        { dayOfWeek: 6, openTime: "09:00", closeTime: "18:00" },
      ],
      false,
      "America/Bogota",
      fridayNight
    );
    expect(status.isOpen).toBe(false);
    expect(status.label).toBe("Cerrado · Abre mañana a las 9:00");

    expect(formatPhoneForDisplay("573193035676")).toEqual({
      display: "+57 319 303 5676",
      telHref: "tel:+573193035676",
    });

    render(
      <UrbanStoreFooter
        tenant={{
          ...SAMPLE_TENANT,
          phone: "573193035676",
          address: "Cra 43E #50 50",
          city: "Medellín, Antioquia",
        }}
        categories={[]}
      />
    );

    const mapsLink = screen.getByRole("link", { name: /Cra 43E #50 50/i });
    expect(mapsLink).toHaveAttribute(
      "href",
      expect.stringContaining("https://www.google.com/maps/search/?api=1&query=")
    );

    const telLink = screen.getByRole("link", { name: /\+57 319 303 5676/i });
    expect(telLink).toHaveAttribute("href", "tel:+573193035676");

    expect(screen.queryByText(/NIT /i)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /PQRS/i })).not.toBeInTheDocument();
    cleanup();

    render(
      <UrbanStoreFooter
        tenant={{
          ...SAMPLE_TENANT,
          legalName: "Radical Shoes S.A.S.",
          nit: "900123456-1",
          email: "hola@radicalshoes.co",
          returnsPolicyUrl: "https://radicalshoes.co/cambios",
          pqrsUrl: "https://radicalshoes.co/pqrs",
          sicUrl: "https://www.sic.gov.co",
        }}
        categories={[]}
      />
    );
    expect(screen.getByText(/Radical Shoes S\.A\.S\. · NIT 900123456-1/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "hola@radicalshoes.co" })).toHaveAttribute(
      "href",
      "mailto:hola@radicalshoes.co"
    );
    expect(screen.getByRole("link", { name: /Cambios y devoluciones/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "PQRS" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /SIC/i })).toBeInTheDocument();
  });
});
