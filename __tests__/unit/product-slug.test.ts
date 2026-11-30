import { describe, it, expect } from "vitest";
import {
  buildProductSlug,
  ensureUniqueProductSlug,
  findCatalogItemBySlug,
} from "@/lib/slug";

describe("Product Slug Utilities", () => {
  it("builds short, descriptive slugs without CUID noise", () => {
    expect(buildProductSlug("Chaqueta Denim Clásica!", "clx9999abcdef")).toBe(
      "chaqueta-denim-clasica"
    );
    expect(buildProductSlug("Camiseta Niño / Niña — 100% Algodón")).toBe(
      "camiseta-nino-nina-100-algodon"
    );
  });

  it("deduplicates slugs cleanly within the same catalog", () => {
    const existing = ["camiseta-basica", "camiseta-basica-2"];
    expect(ensureUniqueProductSlug("Camiseta Básica", existing)).toBe(
      "camiseta-basica-3"
    );
  });

  it("resolves catalog items by explicit slug, computed slug, or legacy ID", () => {
    const items = [
      { id: "cmitest1234", slug: "buzo-capota", name: "Buzo con Capota" },
      { id: "cmitest5678", slug: null, name: "Gorra Urbana" },
    ];

    expect(findCatalogItemBySlug(items, "buzo-capota")?.id).toBe("cmitest1234");
    expect(findCatalogItemBySlug(items, "gorra-urbana")?.id).toBe("cmitest5678");
    expect(findCatalogItemBySlug(items, "cmitest1234")?.id).toBe("cmitest1234");
    expect(findCatalogItemBySlug(items, "inexistente")).toBeNull();
  });
});
