import type {
  InventoryAlertItemDTO,
  InventoryAlertRuleDTO,
  InventoryAlertsSummaryDTO,
  LocationType,
  StockBalanceDTO,
} from "@/lib/modules/inventory/domain/inventory.types";
import type { MasterProductDTO } from "@/lib/modules/products/domain/product.types";

export class InventoryDomainError extends Error {
  readonly code: string;

  constructor(message: string, code = "INVENTORY_DOMAIN_ERROR") {
    super(message);
    this.name = "InventoryDomainError";
    this.code = code;
  }
}

export const MAX_BATCH_LOCATIONS = 500;

export function roundMoney(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(val * 100) / 100;
}

export function roundQty(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(val * 10000) / 10000;
}

/**
 * Computes Weighted Average Cost (Costo Promedio Ponderado) on inbound stock.
 */
export function calculateWeightedAverageCost(
  currentQty: number,
  currentAvgCost: number,
  incomingQty: number,
  incomingUnitCost: number
): { newQtyOnHand: number; newAvgUnitCost: number; totalInventoryValue: number } {
  const qCur = roundQty(currentQty);
  const cCur = roundMoney(currentAvgCost);
  const qIn = roundQty(incomingQty);
  const cIn = roundMoney(incomingUnitCost);

  if (qIn <= 0) {
    throw new InventoryDomainError("La cantidad de entrada debe ser mayor a cero.", "INVALID_INBOUND_QTY");
  }
  if (cIn < 0) {
    throw new InventoryDomainError("El costo unitario no puede ser negativo.", "INVALID_UNIT_COST");
  }

  let newQty: number;
  let newAvg: number;

  if (qCur <= 0) {
    newQty = roundQty(qCur + qIn);
    newAvg = cIn;
  } else {
    const totalValue = qCur * cCur + qIn * cIn;
    newQty = roundQty(qCur + qIn);
    newAvg = roundMoney(totalValue / newQty);
  }

  return {
    newQtyOnHand: newQty,
    newAvgUnitCost: newAvg,
    totalInventoryValue: roundMoney(newQty * newAvg),
  };
}

/**
 * Validates stock on-hand transition against reserved stock and negative-stock policy.
 */
export function validateStockTransition(
  currentOnHand: number,
  currentReserved: number,
  delta: number,
  allowNegative = false
): { newOnHand: number; newReserved: number; availableAfter: number } {
  const onHand = roundQty(currentOnHand);
  const reserved = roundQty(currentReserved);
  const qDelta = roundQty(delta);

  if (reserved < 0) {
    throw new InventoryDomainError("El stock reservado no puede ser negativo.", "CORRUPT_RESERVED_STOCK");
  }

  const newOnHand = roundQty(onHand + qDelta);
  if (!allowNegative && newOnHand < 0) {
    throw new InventoryDomainError(
      `No hay suficientes existencias en esta ubicación (disponible: ${onHand}).`,
      "INSUFFICIENT_STOCK"
    );
  }

  if (!allowNegative && qDelta < 0 && roundQty(newOnHand - reserved) < 0) {
    throw new InventoryDomainError(
      `Parte del stock está reservado (disponible para retirar: ${roundQty(onHand - reserved)}).`,
      "STOCK_RESERVED"
    );
  }

  return {
    newOnHand,
    newReserved: reserved,
    availableAfter: roundQty(newOnHand - reserved),
  };
}

export interface StockLockKey {
  warehouseId: string;
  locationId: string;
  variantId: string;
  lotKey: string;
}

/**
 * Deterministically sorts lock keys to avoid PostgreSQL deadlocks across transfers/counts.
 */
export function sortLockKeys(keys: StockLockKey[]): StockLockKey[] {
  const seen = new Map<string, StockLockKey>();
  for (const k of keys) {
    const clean: StockLockKey = {
      warehouseId: k.warehouseId.trim(),
      locationId: k.locationId.trim(),
      variantId: k.variantId.trim(),
      lotKey: k.lotKey.trim(),
    };
    const composite = `${clean.warehouseId}|${clean.locationId}|${clean.variantId}|${clean.lotKey}`;
    seen.set(composite, clean);
  }
  return Array.from(seen.values()).sort((a, b) => {
    if (a.warehouseId !== b.warehouseId) return a.warehouseId.localeCompare(b.warehouseId);
    if (a.locationId !== b.locationId) return a.locationId.localeCompare(b.locationId);
    if (a.variantId !== b.variantId) return a.variantId.localeCompare(b.variantId);
    return a.lotKey.localeCompare(b.lotKey);
  });
}

export function normalizeLocationCode(raw: string): string {
  const cleaned = (raw || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "-")
    .replace(/[^A-Z0-9._-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (cleaned.length < 2 || cleaned.length > 64) {
    throw new InventoryDomainError(
      "El código de ubicación debe tener entre 2 y 64 caracteres.",
      "INVALID_LOCATION_CODE"
    );
  }
  return cleaned;
}

export function normalizeLotNumber(raw: string): string {
  const cleaned = (raw || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "-")
    .replace(/[^A-Z0-9._-]/g, "");

  if (cleaned.length < 1 || cleaned.length > 64) {
    throw new InventoryDomainError(
      "El número de lote debe tener entre 1 y 64 caracteres.",
      "INVALID_LOT_NUMBER"
    );
  }
  return cleaned;
}

export function buildLocationBarcode(warehouseCode: string, locationCode: string): string {
  const wh =
    (warehouseCode || "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, "") || "BOD";
  const loc = normalizeLocationCode(locationCode);
  return `LOC:${wh}:${loc}`;
}

export interface LocationBatchSpec {
  code: string;
  name: string;
  locationType: LocationType;
}

export function generateLocationBatch(params: {
  zone: string;
  aisleFrom: number;
  aisleTo: number;
  rackFrom: number;
  rackTo: number;
  levelFrom: number;
  levelTo: number;
  locationType?: LocationType;
}): LocationBatchSpec[] {
  const cleanZone = (params.zone || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  if (!cleanZone || cleanZone.length > 8) {
    throw new InventoryDomainError("La zona debe tener entre 1 y 8 caracteres.", "INVALID_ZONE");
  }
  if (params.aisleFrom < 1 || params.aisleTo < params.aisleFrom) {
    throw new InventoryDomainError("Rango de pasillos inválido.", "INVALID_AISLE_RANGE");
  }
  if (params.rackFrom < 1 || params.rackTo < params.rackFrom) {
    throw new InventoryDomainError("Rango de estantes inválido.", "INVALID_RACK_RANGE");
  }
  if (params.levelFrom < 1 || params.levelTo < params.levelFrom) {
    throw new InventoryDomainError("Rango de niveles inválido.", "INVALID_LEVEL_RANGE");
  }

  const total =
    (params.aisleTo - params.aisleFrom + 1) *
    (params.rackTo - params.rackFrom + 1) *
    (params.levelTo - params.levelFrom + 1);
  if (total > MAX_BATCH_LOCATIONS) {
    throw new InventoryDomainError(
      `El máximo permitido por lote es ${MAX_BATCH_LOCATIONS} ubicaciones (solicitadas: ${total}).`,
      "BATCH_LIMIT_EXCEEDED"
    );
  }

  const locType = params.locationType ?? "STORAGE";
  const specs: LocationBatchSpec[] = [];
  for (let aisle = params.aisleFrom; aisle <= params.aisleTo; aisle += 1) {
    for (let rack = params.rackFrom; rack <= params.rackTo; rack += 1) {
      for (let level = params.levelFrom; level <= params.levelTo; level += 1) {
        const aStr = String(aisle).padStart(2, "0");
        const rStr = String(rack).padStart(2, "0");
        specs.push({
          code: `${cleanZone}-P${aStr}-E${rStr}-N${level}`,
          name: `Zona ${cleanZone} · Pasillo ${aStr} · Estante ${rStr} · Nivel ${level}`,
          locationType: locType,
        });
      }
    }
  }
  return specs;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Pure alert evaluator combining product stock thresholds and lot expiration rules.
 */
export function evaluateInventoryAlerts(params: {
  products: MasterProductDTO[];
  balances: StockBalanceDTO[];
  locationCodeById?: Map<string, string>;
  rule: InventoryAlertRuleDTO;
  now?: Date;
}): InventoryAlertsSummaryDTO {
  const now = params.now ?? new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const { rule } = params;

  const stockAlerts: InventoryAlertItemDTO[] = [];
  const expiryAlerts: InventoryAlertItemDTO[] = [];

  // Map variants back to product for lot alerts
  const variantProductMap = new Map<
    string,
    { product: MasterProductDTO; sku: string }
  >();
  for (const product of params.products) {
    for (const v of product.variants) {
      variantProductMap.set(v.id, { product, sku: v.sku });
    }
  }

  // 1. Stock alerts (per active tracked product)
  if (rule.lowStockEnabled) {
    for (const product of params.products) {
      if (product.status !== "ACTIVE" || !product.trackInventory) continue;
      const threshold = product.minStockAlert ?? rule.defaultMinStock;
      const available = roundQty(product.stockAvailable);
      const defaultVariant = product.variants.find((v) => v.isDefault) ?? product.variants[0];
      if (!defaultVariant) continue;

      if (available <= 0) {
        stockAlerts.push({
          id: `stock-oos-${product.id}`,
          kind: "OUT_OF_STOCK",
          severity: "CRITICAL",
          productId: product.id,
          productName: product.name,
          internalCode: product.internalCode,
          unitOfMeasure: product.unitOfMeasure,
          variantId: defaultVariant.id,
          sku: defaultVariant.sku,
          warehouseId: null,
          locationId: null,
          locationCode: null,
          lotId: null,
          lotNumber: null,
          expiresAt: null,
          daysRemaining: null,
          currentQty: available,
          thresholdQty: threshold,
          title: "Sin existencias",
          description: `${product.name} llegó a 0 ${product.unitOfMeasure}.`,
        });
      } else if (threshold > 0 && available <= threshold) {
        stockAlerts.push({
          id: `stock-low-${product.id}`,
          kind: "LOW_STOCK",
          severity: "WARNING",
          productId: product.id,
          productName: product.name,
          internalCode: product.internalCode,
          unitOfMeasure: product.unitOfMeasure,
          variantId: defaultVariant.id,
          sku: defaultVariant.sku,
          warehouseId: null,
          locationId: null,
          locationCode: null,
          lotId: null,
          lotNumber: null,
          expiresAt: null,
          daysRemaining: null,
          currentQty: available,
          thresholdQty: threshold,
          title: "Stock bajo",
          description: `Quedan ${available} ${product.unitOfMeasure} (mínimo configurado: ${threshold}).`,
        });
      }
    }
  }

  // 2. Lot expiration alerts (per balance with stock > 0 and expiresAt)
  if (rule.expiryAlertEnabled) {
    for (const bal of params.balances) {
      if (bal.qtyOnHand <= 0 || !bal.lot?.expiresAt) continue;
      const expDate = new Date(bal.lot.expiresAt);
      if (Number.isNaN(expDate.getTime())) continue;

      const expUtc = Date.UTC(
        expDate.getUTCFullYear(),
        expDate.getUTCMonth(),
        expDate.getUTCDate()
      );
      const daysRemaining = Math.floor((expUtc - todayUtc) / MS_PER_DAY);
      const meta = variantProductMap.get(bal.variantId);
      if (!meta || meta.product.status !== "ACTIVE") continue;

      const locCode = params.locationCodeById?.get(bal.locationId) ?? null;

      if (daysRemaining < 0) {
        expiryAlerts.push({
          id: `lot-exp-${bal.id}`,
          kind: "LOT_EXPIRED",
          severity: "CRITICAL",
          productId: meta.product.id,
          productName: meta.product.name,
          internalCode: meta.product.internalCode,
          unitOfMeasure: meta.product.unitOfMeasure,
          variantId: bal.variantId,
          sku: meta.sku,
          warehouseId: bal.warehouseId,
          locationId: bal.locationId,
          locationCode: locCode,
          lotId: bal.lot.id,
          lotNumber: bal.lot.lotNumber,
          expiresAt: bal.lot.expiresAt,
          daysRemaining,
          currentQty: bal.qtyOnHand,
          thresholdQty: null,
          title: "Lote vencido",
          description: `Lote ${bal.lot.lotNumber} venció hace ${Math.abs(daysRemaining)} día(s).`,
        });
      } else if (daysRemaining <= rule.expiryCriticalDays) {
        expiryAlerts.push({
          id: `lot-crit-${bal.id}`,
          kind: "LOT_EXPIRING_CRITICAL",
          severity: "CRITICAL",
          productId: meta.product.id,
          productName: meta.product.name,
          internalCode: meta.product.internalCode,
          unitOfMeasure: meta.product.unitOfMeasure,
          variantId: bal.variantId,
          sku: meta.sku,
          warehouseId: bal.warehouseId,
          locationId: bal.locationId,
          locationCode: locCode,
          lotId: bal.lot.id,
          lotNumber: bal.lot.lotNumber,
          expiresAt: bal.lot.expiresAt,
          daysRemaining,
          currentQty: bal.qtyOnHand,
          thresholdQty: null,
          title: daysRemaining === 0 ? "Vence hoy" : `Vence en ${daysRemaining} día(s)`,
          description: `Lote ${bal.lot.lotNumber} (${bal.qtyOnHand} ${meta.product.unitOfMeasure}) en alerta crítica.`,
        });
      } else if (daysRemaining <= rule.expiryWarningDays) {
        expiryAlerts.push({
          id: `lot-warn-${bal.id}`,
          kind: "LOT_EXPIRING_SOON",
          severity: "WARNING",
          productId: meta.product.id,
          productName: meta.product.name,
          internalCode: meta.product.internalCode,
          unitOfMeasure: meta.product.unitOfMeasure,
          variantId: bal.variantId,
          sku: meta.sku,
          warehouseId: bal.warehouseId,
          locationId: bal.locationId,
          locationCode: locCode,
          lotId: bal.lot.id,
          lotNumber: bal.lot.lotNumber,
          expiresAt: bal.lot.expiresAt,
          daysRemaining,
          currentQty: bal.qtyOnHand,
          thresholdQty: null,
          title: `Vence en ${daysRemaining} día(s)`,
          description: `Lote ${bal.lot.lotNumber} (${bal.qtyOnHand} ${meta.product.unitOfMeasure}) próximo a vencer.`,
        });
      }
    }
  }

  stockAlerts.sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === "CRITICAL" ? -1 : 1;
    return a.currentQty - b.currentQty;
  });

  expiryAlerts.sort((a, b) => (a.daysRemaining ?? 9999) - (b.daysRemaining ?? 9999));

  const all = [...stockAlerts, ...expiryAlerts];
  const totalCritical = all.filter((a) => a.severity === "CRITICAL").length;
  const totalWarning = all.filter((a) => a.severity === "WARNING").length;

  return {
    rule,
    stockAlerts,
    expiryAlerts,
    totalCritical,
    totalWarning,
    totalAlerts: totalCritical + totalWarning,
  };
}
