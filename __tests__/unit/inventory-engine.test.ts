import { describe, it, expect } from "vitest";
import {
  buildLocationBarcode,
  calculateWeightedAverageCost,
  evaluateInventoryAlerts,
  generateLocationBatch,
  InventoryDomainError,
  normalizeLocationCode,
  normalizeLotNumber,
  sortLockKeys,
  validateStockTransition,
} from "@/lib/modules/inventory/domain/inventory.rules";
import type {
  InventoryAlertRuleDTO,
  StockBalanceDTO,
} from "@/lib/modules/inventory/domain/inventory.types";
import type { MasterProductDTO } from "@/lib/modules/products/domain/product.types";

function makeProduct(overrides: Partial<MasterProductDTO> = {}): MasterProductDTO {
  return {
    id: overrides.id ?? "prod_1",
    tenantId: "tenant_1",
    internalCode: overrides.internalCode ?? "PRD-0001",
    barcode: null,
    name: overrides.name ?? "Leche Entera 1L",
    shortDescription: null,
    description: null,
    brand: null,
    productType: overrides.productType ?? "GOOD",
    unitOfMeasure: overrides.unitOfMeasure ?? "UND",
    trackInventory: overrides.trackInventory ?? true,
    trackLots: overrides.trackLots ?? true,
    unitCost: 3000,
    basePrice: 5000,
    taxRate: 0,
    minStockAlert: overrides.minStockAlert !== undefined ? overrides.minStockAlert : 10,
    status: overrides.status ?? "ACTIVE",
    stockOnHand: overrides.stockOnHand ?? 0,
    stockReserved: overrides.stockReserved ?? 0,
    stockAvailable: overrides.stockAvailable ?? 0,
    stockSyncedAt: null,
    imageUrl: null,
    images: [],
    variants: overrides.variants ?? [
      {
        id: "var_1",
        productId: overrides.id ?? "prod_1",
        sku: overrides.internalCode ?? "PRD-0001",
        barcode: null,
        title: "Estándar",
        attributesJson: null,
        unitCost: 3000,
        price: 5000,
        isDefault: true,
        isActive: true,
        stockOnHand: overrides.stockOnHand ?? 0,
        stockReserved: overrides.stockReserved ?? 0,
        stockAvailable: overrides.stockAvailable ?? 0,
        stockSyncedAt: null,
      },
    ],
    catalogPublications: [],
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

describe("Inventory Engine Domain Rules (TypeScript Hexagonal Core)", () => {
  it("computes weighted average unit cost on inbound and rejects non-positive inbound qty", () => {
    const first = calculateWeightedAverageCost(0, 0, 10, 2000);
    expect(first).toEqual({
      newQtyOnHand: 10,
      newAvgUnitCost: 2000,
      totalInventoryValue: 20000,
    });

    const second = calculateWeightedAverageCost(10, 2000, 10, 3000);
    expect(second).toEqual({
      newQtyOnHand: 20,
      newAvgUnitCost: 2500,
      totalInventoryValue: 50000,
    });

    expect(() => calculateWeightedAverageCost(20, 2500, -5, 2500)).toThrow(InventoryDomainError);
  });

  it("enforces non-negative stock boundaries unless allowNegative is enabled", () => {
    expect(validateStockTransition(10, 2, -5, false)).toEqual({
      newOnHand: 5,
      newReserved: 2,
      availableAfter: 3,
    });

    expect(() => validateStockTransition(3, 0, -5, false)).toThrow(InventoryDomainError);
    expect(() => validateStockTransition(5, 4, -2, false)).toThrow(InventoryDomainError);

    expect(validateStockTransition(3, 0, -5, true)).toEqual({
      newOnHand: -2,
      newReserved: 0,
      availableAfter: -2,
    });
  });

  it("sorts lock keys canonically for deadlock-free PostgreSQL FOR UPDATE", () => {
    const sorted = sortLockKeys([
      { warehouseId: "w2", locationId: "l1", variantId: "v1", lotKey: "lot_b" },
      { warehouseId: "w1", locationId: "l2", variantId: "v1", lotKey: "" },
      { warehouseId: "w1", locationId: "l1", variantId: "v2", lotKey: "lot_a" },
      { warehouseId: "w1", locationId: "l1", variantId: "v2", lotKey: "" },
    ]);

    expect(sorted.map((k) => `${k.warehouseId}:${k.locationId}:${k.variantId}:${k.lotKey}`)).toEqual([
      "w1:l1:v2:",
      "w1:l1:v2:lot_a",
      "w1:l2:v1:",
      "w2:l1:v1:lot_b",
    ]);
  });

  it("normalizes codes, barcodes, lot numbers and generates shelf location batches", () => {
    expect(normalizeLocationCode("  pas 01 / b ")).toBe("PAS-01-B");
    expect(normalizeLotNumber(" lot 2026 feb ")).toBe("LOT-2026-FEB");
    expect(buildLocationBarcode("bod-01", "a-01-01-01")).toBe("LOC:BOD-01:A-01-01-01");

    const batch = generateLocationBatch({
      zone: "a",
      aisleFrom: 1,
      aisleTo: 1,
      rackFrom: 1,
      rackTo: 2,
      levelFrom: 1,
      levelTo: 2,
    });
    expect(batch).toHaveLength(4);
    expect(batch[0]?.code).toBe("A-P01-E01-N1");
    expect(batch[3]?.code).toBe("A-P01-E02-N2");
  });

  it("evaluates low-stock, out-of-stock, and lot expiry alerts cleanly", () => {
    const now = new Date("2026-06-01T12:00:00.000Z");
    const rule: InventoryAlertRuleDTO = {
      id: "rule_1",
      tenantId: "tenant_1",
      lowStockEnabled: true,
      defaultMinStock: 5,
      expiryAlertEnabled: true,
      expiryWarningDays: 30,
      expiryCriticalDays: 7,
    };

    const products: MasterProductDTO[] = [
      makeProduct({
        id: "prod_oos",
        internalCode: "PRD-0001",
        name: "Café Molido",
        stockOnHand: 0,
        stockAvailable: 0,
        minStockAlert: 10,
      }),
      makeProduct({
        id: "prod_low",
        internalCode: "PRD-0002",
        name: "Yogurt Natural",
        stockOnHand: 4,
        stockAvailable: 4,
        minStockAlert: 8,
        variants: [
          {
            id: "var_low",
            productId: "prod_low",
            sku: "PRD-0002",
            barcode: null,
            title: "Estándar",
            attributesJson: null,
            unitCost: 2000,
            price: 4500,
            isDefault: true,
            isActive: true,
            stockOnHand: 4,
            stockReserved: 0,
            stockAvailable: 4,
            stockSyncedAt: null,
          },
        ],
      }),
      makeProduct({
        id: "prod_ok",
        internalCode: "PRD-0003",
        name: "Azúcar Morena",
        stockOnHand: 25,
        stockAvailable: 25,
        minStockAlert: 5,
        variants: [
          {
            id: "var_ok",
            productId: "prod_ok",
            sku: "PRD-0003",
            barcode: null,
            title: "Estándar",
            attributesJson: null,
            unitCost: 2000,
            price: 4000,
            isDefault: true,
            isActive: true,
            stockOnHand: 25,
            stockReserved: 0,
            stockAvailable: 25,
            stockSyncedAt: null,
          },
        ],
      }),
    ];

    const balances: StockBalanceDTO[] = [
      {
        id: "bal_1",
        warehouseId: "wh_1",
        locationId: "loc_1",
        variantId: "var_low",
        lotId: "lot_1",
        lot: {
          id: "lot_1",
          variantId: "var_low",
          lotNumber: "LOT-EXP-01",
          expiresAt: "2026-05-25T12:00:00.000Z", // expired 7 days ago
          manufacturedAt: null,
          notes: null,
          isActive: true,
        },
        qtyOnHand: 2,
        qtyReserved: 0,
        qtyAvailable: 2,
        avgUnitCost: 2000,
        updatedAt: "2026-06-01T00:00:00.000Z",
      },
      {
        id: "bal_2",
        warehouseId: "wh_1",
        locationId: "loc_1",
        variantId: "var_ok",
        lotId: "lot_2",
        lot: {
          id: "lot_2",
          variantId: "var_ok",
          lotNumber: "LOT-SOON-02",
          expiresAt: "2026-06-20T12:00:00.000Z", // 19 days left -> WARNING
          manufacturedAt: null,
          notes: null,
          isActive: true,
        },
        qtyOnHand: 25,
        qtyReserved: 0,
        qtyAvailable: 25,
        avgUnitCost: 2000,
        updatedAt: "2026-06-01T00:00:00.000Z",
      },
    ];

    const locationMap = new Map([["loc_1", "GEN-01"]]);
    const summary = evaluateInventoryAlerts({
      products,
      balances,
      locationCodeById: locationMap,
      rule,
      now,
    });

    expect(summary.stockAlerts).toHaveLength(2);
    expect(summary.stockAlerts.find((a) => a.productId === "prod_oos")?.kind).toBe("OUT_OF_STOCK");
    expect(summary.stockAlerts.find((a) => a.productId === "prod_low")?.kind).toBe("LOW_STOCK");

    expect(summary.expiryAlerts).toHaveLength(2);
    expect(summary.expiryAlerts.find((a) => a.lotNumber === "LOT-EXP-01")?.kind).toBe("LOT_EXPIRED");
    expect(summary.expiryAlerts.find((a) => a.lotNumber === "LOT-SOON-02")?.kind).toBe("LOT_EXPIRING_SOON");
    expect(summary.totalCritical).toBe(2); // 1 OUT_OF_STOCK + 1 LOT_EXPIRED
    expect(summary.totalWarning).toBe(2);  // 1 LOW_STOCK + 1 LOT_EXPIRING_SOON
    expect(summary.totalAlerts).toBe(4);
  });
});
