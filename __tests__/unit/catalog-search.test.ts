import { describe, it, expect } from "vitest";
import { searchCatalog } from "@/lib/search/catalog-search";
import type { LumaCatalogCategory } from "@/luma_templates/contracts";

const SAMPLE_CATEGORIES: LumaCatalogCategory[] = [
  {
    id: "cat-ropa",
    name: "Ropa",
    description: "Prendas de temporada",
    parentId: null,
    items: [],
    subcategories: [
      {
        id: "sub-camisetas",
        name: "Camisetas",
        description: null,
        parentId: "cat-ropa",
        items: [
          {
            id: "item-1",
            slug: "camiseta-oversize-algodon",
            name: "Camiseta Oversize Algodón",
            description: "Tejido suave peinado de 240g",
            price: 68000,
            compareAtPrice: 85000,
            imageUrl: null,
            categoryId: "cat-ropa",
            categoryName: "Ropa",
            subcategoryId: "sub-camisetas",
            subcategoryName: "Camisetas",
            isAvailable: true,
            isHighlighted: true,
          },
          {
            id: "item-2",
            slug: "camiseta-basica-blanca",
            name: "Camiseta Básica Blanca",
            description: "Corte clásico unisex",
            price: 45000,
            imageUrl: null,
            categoryId: "cat-ropa",
            categoryName: "Ropa",
            subcategoryId: "sub-camisetas",
            subcategoryName: "Camisetas",
            isAvailable: true,
            isHighlighted: false,
          },
        ],
      },
      {
        id: "sub-pantalones",
        name: "Pantalones",
        description: null,
        parentId: "cat-ropa",
        items: [
          {
            id: "item-3",
            slug: "pantalon-cargo-oliva",
            name: "Pantalón Cargo Oliva",
            description: "Bolsillos laterales funcionales",
            price: 120000,
            imageUrl: null,
            categoryId: "cat-ropa",
            categoryName: "Ropa",
            subcategoryId: "sub-pantalones",
            subcategoryName: "Pantalones",
            isAvailable: true,
            isHighlighted: false,
          },
        ],
      },
    ],
  },
  {
    id: "cat-accesorios",
    name: "Accesorios",
    description: null,
    parentId: null,
    items: [
      {
        id: "item-4",
        slug: "gorra-bordada",
        name: "Gorra Bordada",
        description: "Algodón lavado",
        price: 38000,
        imageUrl: null,
        categoryId: "cat-accesorios",
        categoryName: "Accesorios",
        subcategoryId: null,
        subcategoryName: null,
        isAvailable: true,
        isHighlighted: false,
      },
    ],
  },
];

describe("Catalog Search Engine", () => {
  it("matches Spanish accents and diacritics seamlessly", () => {
    const res1 = searchCatalog(SAMPLE_CATEGORIES, "pantalon");
    expect(res1.totalMatches).toBe(1);
    expect(res1.suggestions[0].id).toBe("item-3");

    const res2 = searchCatalog(SAMPLE_CATEGORIES, "algodon");
    expect(res2.totalMatches).toBe(2);
    expect(res2.suggestions[0].name).toContain("Camiseta Oversize");
  });

  it("matches root categories and subcategories", () => {
    const res = searchCatalog(SAMPLE_CATEGORIES, "camisetas");
    expect(res.matchedCategories.length).toBeGreaterThan(0);
    expect(res.matchedCategories[0].name).toBe("Camisetas");
    expect(res.matchedCategories[0].parentName).toBe("Ropa");
    expect(res.totalMatches).toBe(2);
  });

  it("rescues typos using bounded fuzzy matching and exposes didYouMean", () => {
    const res = searchCatalog(SAMPLE_CATEGORIES, "camisita");
    expect(res.totalMatches).toBeGreaterThan(0);
    expect(res.suggestions[0].matchedByFuzzy).toBe(true);
    expect(res.didYouMean).toBeTruthy();
  });

  it("ranks exact/prefix name matches higher than description matches", () => {
    const res = searchCatalog(SAMPLE_CATEGORIES, "algodon");
    expect(res.suggestions[0].id).toBe("item-1");
    expect(res.suggestions[1].id).toBe("item-4");
  });

  it("respects categoryId and subcategoryId scoping", () => {
    const scoped = searchCatalog(SAMPLE_CATEGORIES, "algodon", {
      categoryId: "cat-ropa",
      subcategoryId: "sub-camisetas",
    });
    expect(scoped.totalMatches).toBe(1);
    expect(scoped.suggestions[0].id).toBe("item-1");
  });
});
