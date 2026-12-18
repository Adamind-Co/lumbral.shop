import { describe, it, expect } from "vitest";
import {
  computeGrossMargin,
  evaluateCatalogStockPolicy,
  normalizeBarcode,
  normalizeInternalCode,
  ProductDomainError,
  validateMasterProductInput,
  type MasterProductDTO,
} from "@/lib/modules/products/domain/product.types";
import { ProductService } from "@/lib/modules/products/application/product.service";
import type {
  CatalogOptionCategory,
  ProductRepositoryPort,
} from "@/lib/modules/products/ports/product.repository.port";

function createInMemoryRepo(): ProductRepositoryPort {
  const store = new Map<string, MasterProductDTO>();
  let seq = 1;

  return {
    async listByTenant(tenantId) {
      const items = Array.from(store.values()).filter((p) => p.tenantId === tenantId);
      return {
        products: items,
        summary: {
          total: items.filter((i) => i.status === "ACTIVE").length,
          publishedCount: items.filter((i) => i.catalogPublications.length > 0).length,
          masterOnlyCount: items.filter((i) => i.catalogPublications.length === 0).length,
          trackedCount: items.filter((i) => i.trackInventory).length,
          archivedCount: items.filter((i) => i.status === "ARCHIVED").length,
        },
      };
    },
    async getProductsWorkspace(tenantId) {
      const { products, summary } = await this.listByTenant(tenantId);
      return {
        products,
        summary,
        suggestedCode: await this.suggestNextInternalCode(tenantId),
        catalogCategories: await this.listCatalogCategories(tenantId),
      };
    },
    async findById(tenantId, productId) {
      const found = store.get(productId);
      return found && found.tenantId === tenantId ? found : null;
    },
    async suggestNextInternalCode() {
      return `PRD-${String(seq).padStart(4, "0")}`;
    },
    async listCatalogCategories(): Promise<CatalogOptionCategory[]> {
      return [];
    },
    async create(tenantId, input) {
      const validated = validateMasterProductInput(input, { allowEmptyInternalCode: true });
      const id = `prod_${seq++}`;
      const code = validated.internalCode || `PRD-${String(seq).padStart(4, "0")}`;
      const dto: MasterProductDTO = {
        id,
        tenantId,
        internalCode: code,
        barcode: validated.barcode,
        name: validated.name,
        shortDescription: validated.shortDescription,
        description: validated.description,
        brand: validated.brand,
        productType: validated.productType,
        unitOfMeasure: validated.unitOfMeasure,
        trackInventory: validated.trackInventory,
        trackLots: validated.trackLots,
        unitCost: validated.unitCost,
        basePrice: validated.basePrice,
        taxRate: validated.taxRate,
        minStockAlert: validated.minStockAlert,
        status: "ACTIVE",
        stockOnHand: 0,
        stockReserved: 0,
        stockAvailable: 0,
        stockSyncedAt: null,
        imageUrl: validated.imageUrl,
        images: validated.images,
        variants: (validated.variants ?? [
          {
            sku: code,
            barcode: validated.barcode,
            title: "Estándar",
            attributesJson: null,
            unitCost: validated.unitCost,
            price: validated.basePrice,
            isDefault: true,
            isActive: true,
          },
        ]).map((v, idx) => ({
          id: `var_${id}_${idx}`,
          productId: id,
          sku: v.sku,
          barcode: v.barcode,
          title: v.title,
          attributesJson: v.attributesJson,
          unitCost: v.unitCost,
          price: v.price,
          isDefault: v.isDefault,
          isActive: v.isActive,
          stockOnHand: 0,
          stockReserved: 0,
          stockAvailable: 0,
          stockSyncedAt: null,
        })),
        catalogPublications: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      store.set(id, dto);
      return dto;
    },
    async update(tenantId, productId, input) {
      const existing = store.get(productId);
      if (!existing || existing.tenantId !== tenantId) {
        throw new ProductDomainError("Not found", "NOT_FOUND");
      }
      const updated: MasterProductDTO = {
        ...existing,
        ...(input.name ? { name: input.name } : {}),
        ...(input.basePrice !== undefined ? { basePrice: input.basePrice } : {}),
      };
      store.set(productId, updated);
      return updated;
    },
    async setStatus(tenantId, productId, status) {
      const existing = store.get(productId);
      if (!existing || existing.tenantId !== tenantId) {
        throw new ProductDomainError("Not found", "NOT_FOUND");
      }
      const updated: MasterProductDTO = { ...existing, status };
      store.set(productId, updated);
      return updated;
    },
    async publishToCatalog(tenantId, productId, input) {
      const existing = store.get(productId);
      if (!existing || existing.tenantId !== tenantId) {
        throw new ProductDomainError("Not found", "NOT_FOUND");
      }
      const updated: MasterProductDTO = {
        ...existing,
        catalogPublications: [
          {
            id: `pub_${productId}`,
            catalogId: input.catalogId ?? "cat_main",
            catalogName: "Catálogo Principal",
            categoryId: input.categoryId,
            categoryName: "Bebidas",
            slug: "cafe-origen",
            displayName: input.displayName ?? null,
            displayPrice: input.displayPrice ?? existing.basePrice,
            stockPolicy: input.stockPolicy ?? "IGNORE",
            isPublished: true,
            isAvailable: true,
          },
        ],
      };
      store.set(productId, updated);
      return updated;
    },
    async publishBatchToCatalog(tenantId, items) {
      const out: MasterProductDTO[] = [];
      for (const item of items) {
        out.push(await this.publishToCatalog(tenantId, item.productId, item.input));
      }
      return out;
    },
    async unpublishFromCatalog(tenantId, productId, catalogId) {
      const existing = store.get(productId);
      if (!existing || existing.tenantId !== tenantId) {
        throw new ProductDomainError("Not found", "NOT_FOUND");
      }
      const updated: MasterProductDTO = {
        ...existing,
        catalogPublications: existing.catalogPublications.filter(
          (c) => c.catalogId !== catalogId
        ),
      };
      store.set(productId, updated);
      return updated;
    },
    async unpublishLink(tenantId, productId, catalogId) {
      const existing = store.get(productId);
      if (!existing || existing.tenantId !== tenantId) return { deletedCount: 0 };
      const before = existing.catalogPublications.length;
      const filtered = existing.catalogPublications.filter((c) => c.catalogId !== catalogId);
      store.set(productId, { ...existing, catalogPublications: filtered });
      return { deletedCount: before - filtered.length };
    },
    async unpublishLinksBatch(tenantId, links) {
      let deletedCount = 0;
      for (const l of links) {
        const res = await this.unpublishLink(tenantId, l.productId, l.catalogId);
        deletedCount += res.deletedCount;
      }
      return { deletedCount };
    },
    async setStatusBatch(tenantId, updates) {
      let updatedCount = 0;
      for (const u of updates) {
        await this.setStatus(tenantId, u.productId, u.status);
        updatedCount += 1;
      }
      return { updatedCount };
    },
  };
}

describe("Product Master Domain & Service", () => {
  it("normalizes internal codes and barcodes cleanly", () => {
    expect(normalizeInternalCode("  prd 001 / a ")).toBe("PRD-001-A");
    expect(normalizeBarcode(" 770 1234 567890 ")).toBe("7701234567890");
    expect(normalizeBarcode("   ")).toBeNull();
  });

  it("computes gross profit and margin percentage", () => {
    expect(computeGrossMargin(15000, 25000)).toEqual({
      profit: 10000,
      marginPercent: 40,
    });
    expect(computeGrossMargin(0, 0)).toEqual({
      profit: 0,
      marginPercent: 0,
    });
  });

  it("rejects duplicate variant SKUs and invalid prices", () => {
    expect(() =>
      validateMasterProductInput({
        internalCode: "PRD-0001",
        name: "Camisa Lino",
        basePrice: 80000,
        variants: [
          { sku: "CAM-S", title: "S" },
          { sku: "cam-s", title: "S duplicada" },
        ],
      })
    ).toThrow(ProductDomainError);

    expect(() =>
      validateMasterProductInput({
        internalCode: "PRD-0002",
        name: "Camisa",
        basePrice: -10,
      })
    ).toThrow(ProductDomainError);
  });

  it("creates standalone product without catalog, then mounts and unmounts without deleting master", async () => {
    const service = new ProductService(createInMemoryRepo());
    const created = await service.create("tenant_1", {
      internalCode: "PRD-0010",
      name: "Café Especial 500g",
      unitOfMeasure: "UND",
      unitCost: 18000,
      basePrice: 32000,
      trackInventory: true,
    });

    expect(created.catalogPublications).toHaveLength(0);
    expect(created.variants).toHaveLength(1);
    expect(created.variants[0].isDefault).toBe(true);
    expect(created.variants[0].sku).toBe("PRD-0010");

    const published = await service.publishToCatalog("tenant_1", created.id, {
      catalogId: "cat_main",
      categoryId: "category_cafes",
      stockPolicy: "HIDE_WHEN_OOS",
    });
    expect(published.catalogPublications).toHaveLength(1);
    expect(published.catalogPublications[0].stockPolicy).toBe("HIDE_WHEN_OOS");

    const unpublished = await service.unpublishFromCatalog("tenant_1", created.id, "cat_main");
    expect(unpublished.catalogPublications).toHaveLength(0);
    expect(await service.findById("tenant_1", created.id)).not.toBeNull();
  });

  it("enforces trackLots only when product tracks inventory and is not a SERVICE", () => {
    const trackedWithLots = validateMasterProductInput({
      internalCode: "PRD-0020",
      name: "Yogurt Griego",
      basePrice: 12000,
      trackInventory: true,
      trackLots: true,
    });
    expect(trackedWithLots.trackInventory).toBe(true);
    expect(trackedWithLots.trackLots).toBe(true);

    const untracked = validateMasterProductInput({
      internalCode: "PRD-0021",
      name: "Bolsa Genérica",
      basePrice: 500,
      trackInventory: false,
      trackLots: true,
    });
    expect(untracked.trackInventory).toBe(false);
    expect(untracked.trackLots).toBe(false);

    const service = validateMasterProductInput({
      internalCode: "SRV-0001",
      name: "Asesoría Personalizada",
      productType: "SERVICE",
      basePrice: 50000,
      trackInventory: true,
      trackLots: true,
    });
    expect(service.trackInventory).toBe(false);
    expect(service.trackLots).toBe(false);
  });

  it("evaluates local catalog stock policies for storefront visibility", () => {
    expect(
      evaluateCatalogStockPolicy({
        isPublished: true,
        isCatalogAvailable: true,
        trackInventory: true,
        stockAvailable: 0,
        stockPolicy: "HIDE_WHEN_OOS",
      })
    ).toEqual({ visibleInStorefront: false, effectiveIsAvailable: false });

    expect(
      evaluateCatalogStockPolicy({
        isPublished: true,
        isCatalogAvailable: true,
        trackInventory: true,
        stockAvailable: 0,
        stockPolicy: "SHOW_OOS_BADGE",
      })
    ).toEqual({ visibleInStorefront: true, effectiveIsAvailable: false });

    expect(
      evaluateCatalogStockPolicy({
        isPublished: true,
        isCatalogAvailable: true,
        trackInventory: true,
        stockAvailable: 0,
        stockPolicy: "ALLOW_BACKORDER",
      })
    ).toEqual({ visibleInStorefront: true, effectiveIsAvailable: true });

    expect(
      evaluateCatalogStockPolicy({
        isPublished: true,
        isCatalogAvailable: true,
        trackInventory: false,
        stockAvailable: 0,
        stockPolicy: "HIDE_WHEN_OOS",
      })
    ).toEqual({ visibleInStorefront: true, effectiveIsAvailable: true });
  });
});
