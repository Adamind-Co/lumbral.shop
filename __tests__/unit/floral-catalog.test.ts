import React from "react";
import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  FLORAL_PALETTES,
  contrastRatio,
  paletteToCssVars,
  resolvePalette,
  resolvePaletteByAccent,
} from "@/luma_templates/floral-catalog/utils/palettes";
import { FloralCartDrawer } from "@/luma_templates/floral-catalog/components/FloralCartDrawer";
import type { StorefrontCartItem } from "@/lib/storefront/core/types";
import { resolveFloralParams } from "@/luma_templates/floral-catalog/utils/config";
import {
  buildServiceLine,
  filterAndSortFloralItems,
  formatSpanish12h,
  getCategoryItemCount,
  getSizeGroup,
  getStartingPrice,
  groupInfoBlocks,
  sortCatalogItemsHighlightedFirst,
} from "@/luma_templates/floral-catalog/utils/floral-mapping";
import type { LumaCatalogItem } from "@/luma_templates/contracts";

function makeItem(overrides: Partial<LumaCatalogItem> = {}): LumaCatalogItem {
  return {
    id: "prod-1",
    slug: "ramo-primavera",
    name: "Ramo Primavera",
    description: "Rosas y eucalipto fresco",
    price: 85000,
    imageUrl: "https://example.com/ramo.jpg",
    images: ["https://example.com/ramo.jpg"],
    isAvailable: true,
    isHighlighted: false,
    ...overrides,
  };
}

describe("floral-catalog palettes & accessibility contrast", () => {
  it("enforces WCAG AA (>= 4.5:1) contrast on all curated palettes", () => {
    const entries = Object.values(FLORAL_PALETTES);
    expect(entries).toHaveLength(4);

    for (const palette of entries) {
      expect(contrastRatio(palette.accent, palette.accentForeground)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(palette.ink, palette.canvas)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("falls back to tallo when palette id is unknown and outputs expected CSS vars", () => {
    const fallback = resolvePalette("no-existe");
    expect(fallback.id).toBe("tallo");

    const vars = paletteToCssVars(resolvePalette("rosa-antiguo"));
    expect(vars["--fl-accent"]).toBe("#8E3B4F");
    expect(vars["--fl-canvas"]).toBe("#FBF6F4");
  });
});

describe("floral-catalog config resolution", () => {
  it("resolves defaults and clamps seasonalNote", () => {
    const defaults = resolveFloralParams(undefined);
    expect(defaults.paletteId).toBe("tallo");
    expect(defaults.desktopColumns).toBe("4");
    expect(defaults.imageRatio).toBe("4:5");
    expect(defaults.showServiceLine).toBe(true);
    expect(defaults.groupByOccasion).toBe(true);
    expect(defaults.showPromoBand).toBe(true);
    expect(defaults.showWhatsappFab).toBe(true);
    expect(defaults.trustCardChip).toBe("Tarjeta dedicatoria incluida");
    expect(defaults.seasonalNote).toContain("temporada");

    const custom = resolveFloralParams({
      palette: "terracota",
      desktopColumns: "3",
      imageRatio: "1:1",
      showServiceLine: false,
      groupByOccasion: false,
      showPromoBand: false,
      showWhatsappFab: false,
      promoBandText: "  Ayuda directa  ",
      trustCardChip: "  Dedicatoria gratis  ",
      seasonalNote: "  Nota personalizada  ",
    });
    expect(custom.paletteId).toBe("terracota");
    expect(custom.desktopColumns).toBe("3");
    expect(custom.imageRatio).toBe("1:1");
    expect(custom.showServiceLine).toBe(false);
    expect(custom.groupByOccasion).toBe(false);
    expect(custom.showPromoBand).toBe(false);
    expect(custom.showWhatsappFab).toBe(false);
    expect(custom.promoBandText).toBe("Ayuda directa");
    expect(custom.trustCardChip).toBe("Dedicatoria gratis");
    expect(custom.seasonalNote).toBe("Nota personalizada");
  });
});

describe("floral-catalog pure domain mapping", () => {
  it("identifies required single-selection size group with available options", () => {
    const itemWithSizes = makeItem({
      modifierGroups: [
        {
          id: "g-extras",
          name: "Extras",
          isRequired: false,
          minSelections: 0,
          maxSelections: 3,
          options: [{ id: "o-card", name: "Tarjeta", priceExtra: 5000, isAvailable: true }],
        },
        {
          id: "g-size",
          name: "Tamaño",
          isRequired: true,
          minSelections: 1,
          maxSelections: 1,
          options: [
            { id: "o-s", name: "Pequeño", priceExtra: 0, isAvailable: true },
            { id: "o-m", name: "Mediano", priceExtra: 25000, isAvailable: true },
          ],
        },
      ],
    });

    const sizeGroup = getSizeGroup(itemWithSizes);
    expect(sizeGroup?.id).toBe("g-size");

    const noSize = getSizeGroup(makeItem());
    expect(noSize).toBeNull();
  });

  it("computes starting price with lowest available size extra and detects range", () => {
    const item = makeItem({
      price: 100000,
      discount: { isActive: true, mode: "percentage", value: 10 },
      modifierGroups: [
        {
          id: "g-size",
          name: "Tamaño",
          isRequired: true,
          minSelections: 1,
          maxSelections: 1,
          options: [
            { id: "o-soldout", name: "Mini", priceExtra: 0, isAvailable: false },
            { id: "o-m", name: "Mediano", priceExtra: 15000, isAvailable: true },
            { id: "o-l", name: "Grande", priceExtra: 45000, isAvailable: true },
          ],
        },
      ],
    });

    const starting = getStartingPrice(item);
    expect(starting).toEqual({ amount: 105000, hasRange: true });

    const fixedSize = makeItem({
      price: 70000,
      modifierGroups: [
        {
          id: "g-size",
          name: "Tamaño",
          isRequired: true,
          minSelections: 1,
          maxSelections: 1,
          options: [{ id: "o-std", name: "Único", priceExtra: 0, isAvailable: true }],
        },
      ],
    });
    expect(getStartingPrice(fixedSize)).toEqual({ amount: 70000, hasRange: false });
  });

  it("groups product recommendation blocks by floral role", () => {
    const grouped = groupInfoBlocks({
      recommendations: [
        { id: "1", type: "materials", title: "Flores", content: "12 rosas" },
        { id: "2", type: "care", title: "Cuidados", content: "Cambiar agua cada 2 días" },
        { id: "3", type: "shipping", title: "Envío", content: "Entrega mismo día" },
        { id: "4", type: "custom", title: "Nota", content: "Incluye lazo" },
      ],
    });

    expect(grouped.includes).toHaveLength(1);
    expect(grouped.care).toHaveLength(1);
    expect(grouped.delivery).toHaveLength(1);
    expect(grouped.other).toHaveLength(1);
    expect(groupInfoBlocks(null)).toEqual({
      includes: [],
      care: [],
      delivery: [],
      other: [],
    });
  });

  it("builds factual service line and omits missing data", () => {
    // 2026-12-03T15:00:00-05:00 -> Thursday (dayOfWeek 4) at 15:00 Bogota time
    const thursday3pm = new Date("2026-12-03T20:00:00.000Z");

    expect(formatSpanish12h("19:00")).toBe("7:00 p. m.");
    expect(formatSpanish12h("09:30")).toBe("9:30 a. m.");

    const openWithCity = buildServiceLine(
      {
        businessHours: [{ dayOfWeek: 4, openTime: "08:00", closeTime: "19:00", isClosed: false }],
        allowDelivery: true,
        city: "Medellín",
      },
      thursday3pm
    );
    expect(openWithCity).toEqual(["Abierto hoy hasta 7:00 p. m.", "Entregas en Medellín"]);

    const closedNoDelivery = buildServiceLine(
      {
        businessHours: [{ dayOfWeek: 4, openTime: "08:00", closeTime: "12:00", isClosed: false }],
        allowDelivery: false,
        city: "Medellín",
      },
      thursday3pm
    );
    expect(closedNoDelivery).toEqual(["Cerrado ahora"]);

    const emptyAll = buildServiceLine(
      { businessHours: [], allowDelivery: true, city: null },
      thursday3pm
    );
    expect(emptyAll).toEqual([]);
  });

  it("sorts highlighted items first without duplicating them", () => {
    const sorted = sortCatalogItemsHighlightedFirst([
      makeItem({ id: "a", isHighlighted: false }),
      makeItem({ id: "b", isHighlighted: true }),
      makeItem({ id: "c", isHighlighted: false }),
      makeItem({ id: "d", isHighlighted: true }),
    ]);

    expect(sorted.map((i) => i.id)).toEqual(["b", "d", "a", "c"]);
  });
});

describe("resolvePaletteByAccent & FloralCartDrawer", () => {
  it("resolves matching curated palette by accent hex and falls back to tallo", () => {
    expect(resolvePaletteByAccent("#8e3b4f").id).toBe("rosa-antiguo");
    expect(resolvePaletteByAccent("#9A4A2E").id).toBe("terracota");
    expect(resolvePaletteByAccent("#123456").id).toBe("tallo");
    expect(resolvePaletteByAccent(null).id).toBe("tallo");
  });

  it("renders empty state and closes on continue browsing click", () => {
    const onClose = vi.fn();
    render(
      React.createElement(FloralCartDrawer, {
        tenantId: "t-1",
        isOpen: true,
        onClose,
        cart: [],
        setCart: vi.fn(),
        brandColor: "#2F4A3A",
      })
    );

    expect(screen.getByText("Tu Pedido")).toBeInTheDocument();
    expect(screen.getByText("Tu pedido está vacío")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Seguir viendo el catálogo" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("renders items, toggles cart note, and hides delivery address when pickup is selected", () => {
    const sampleCart: StorefrontCartItem[] = [
      {
        id: "line-1",
        menuItem: {
          id: "prod-1",
          name: "Ramo Primavera",
          description: "Rosas y eucalipto",
          price: 85000,
          imageUrl: "https://example.com/ramo.jpg",
          modifierGroups: [
            {
              id: "g-size",
              name: "Tamaño",
              isRequired: true,
              minSelections: 1,
              maxSelections: 1,
              options: [
                { id: "o-m", name: "Mediano", priceExtra: 15000, isAvailable: true },
              ],
            },
          ],
        },
        quantity: 2,
        selections: { "g-size": ["o-m"] },
        subtotal: 200000,
      },
    ];

    render(
      React.createElement(FloralCartDrawer, {
        tenantId: "t-1",
        isOpen: true,
        onClose: vi.fn(),
        cart: sampleCart,
        setCart: vi.fn(),
        brandColor: "#8E3B4F",
        allowDelivery: true,
        allowTakeout: true,
        whatsappNumber: "573001234567",
      })
    );

    expect(screen.getByText("Ramo Primavera")).toBeInTheDocument();
    expect(screen.getByText(/Mediano/)).toBeInTheDocument();
    expect(screen.getAllByText("$ 200.000").length).toBeGreaterThanOrEqual(2);

    // Address field visible for delivery by default
    expect(screen.getByLabelText("Dirección de entrega *")).toBeInTheDocument();

    // Switch to pickup -> address field hidden
    fireEvent.click(screen.getByRole("button", { name: "Recoger en tienda" }));
    expect(screen.queryByLabelText("Dirección de entrega *")).not.toBeInTheDocument();

    // Expand Shopify-style dedication / delivery note
    expect(screen.queryByLabelText("Dedicatoria o nota de entrega")).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: /Agregar dedicatoria o nota de entrega/i })
    );
    expect(screen.getByLabelText("Dedicatoria o nota de entrega")).toBeInTheDocument();
  });

  it("counts category items and filters/sorts by query, price range, and sort order", () => {
    const cheap = makeItem({ id: "i-1", name: "Mini Girasol", price: 55000, categoryId: "c-1" });
    const mid = makeItem({
      id: "i-2",
      name: "Caja Rosas",
      price: 120000,
      categoryId: "c-1",
      subcategoryId: "s-1",
    });
    const luxury = makeItem({
      id: "i-3",
      name: "Orquídea Imperial",
      price: 190000,
      categoryId: "c-2",
      isHighlighted: true,
    });

    expect(
      getCategoryItemCount({
        id: "c-1",
        name: "Amor",
        description: null,
        items: [cheap],
        subcategories: [
          { id: "s-1", name: "Cajas", description: null, items: [mid] },
        ],
      })
    ).toBe(2);

    const asc = filterAndSortFloralItems([cheap, mid, luxury], {
      categoryId: "all",
      subcategoryId: "all",
      searchQuery: "",
      priceRange: "all",
      sortBy: "price-asc",
    });
    expect(asc.map((i) => i.id)).toEqual(["i-1", "i-2", "i-3"]);

    const midOnly = filterAndSortFloralItems([cheap, mid, luxury], {
      categoryId: "all",
      subcategoryId: "all",
      searchQuery: "",
      priceRange: "80-150",
      sortBy: "featured",
    });
    expect(midOnly.map((i) => i.id)).toEqual(["i-2"]);

    const byQuery = filterAndSortFloralItems([cheap, mid, luxury], {
      categoryId: "all",
      subcategoryId: "all",
      searchQuery: "girasol",
      priceRange: "all",
      sortBy: "featured",
    });
    expect(byQuery.map((i) => i.id)).toEqual(["i-1"]);
  });
});
