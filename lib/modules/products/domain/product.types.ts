export const PRODUCT_TYPES = ["GOOD", "SERVICE", "KIT"] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number];

export const UNIT_OF_MEASURE_OPTIONS = [
  "UND",
  "KG",
  "GR",
  "LT",
  "ML",
  "MT",
  "CAJA",
  "PAQ",
] as const;
export type UnitOfMeasure = (typeof UNIT_OF_MEASURE_OPTIONS)[number];

export const PRODUCT_STATUSES = ["ACTIVE", "ARCHIVED"] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export const STOCK_POLICIES = [
  "IGNORE",
  "HIDE_WHEN_OOS",
  "SHOW_OOS_BADGE",
  "ALLOW_BACKORDER",
] as const;
export type StockPolicy = (typeof STOCK_POLICIES)[number];

export interface ProductVariantDTO {
  id: string;
  productId: string;
  sku: string;
  barcode: string | null;
  title: string;
  attributesJson: Record<string, string> | null;
  unitCost: number | null;
  price: number | null;
  isDefault: boolean;
  isActive: boolean;
  stockOnHand: number;
  stockReserved: number;
  stockAvailable: number;
  stockSyncedAt: string | null;
}

export interface CatalogPublicationDTO {
  id: string;
  catalogId: string;
  catalogName: string;
  categoryId: string;
  categoryName: string;
  slug: string | null;
  displayName: string | null;
  displayPrice: number | null;
  stockPolicy: StockPolicy;
  isPublished: boolean;
  isAvailable: boolean;
}

export interface MasterProductDTO {
  id: string;
  tenantId: string;
  internalCode: string;
  barcode: string | null;
  name: string;
  shortDescription: string | null;
  description: string | null;
  brand: string | null;
  productType: ProductType;
  unitOfMeasure: UnitOfMeasure;
  trackInventory: boolean;
  trackLots: boolean;
  unitCost: number;
  basePrice: number;
  taxRate: number;
  minStockAlert: number | null;
  status: ProductStatus;
  stockOnHand: number;
  stockReserved: number;
  stockAvailable: number;
  stockSyncedAt: string | null;
  imageUrl: string | null;
  images: string[];
  variants: ProductVariantDTO[];
  catalogPublications: CatalogPublicationDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface ProductListSummary {
  total: number;
  publishedCount: number;
  masterOnlyCount: number;
  trackedCount: number;
  archivedCount: number;
}

export interface ProductVariantInput {
  id?: string;
  sku: string;
  barcode?: string | null;
  title: string;
  attributesJson?: Record<string, string> | null;
  unitCost?: number | null;
  price?: number | null;
  isDefault?: boolean;
  isActive?: boolean;
}

export interface CreateMasterProductInput {
  internalCode?: string | null;
  barcode?: string | null;
  name: string;
  shortDescription?: string | null;
  description?: string | null;
  brand?: string | null;
  productType?: ProductType;
  unitOfMeasure?: UnitOfMeasure;
  trackInventory?: boolean;
  trackLots?: boolean;
  unitCost?: number;
  basePrice: number;
  taxRate?: number;
  minStockAlert?: number | null;
  imageUrl?: string | null;
  images?: string[];
  variants?: ProductVariantInput[];
}

export type UpdateMasterProductInput = Partial<CreateMasterProductInput> & {
  status?: ProductStatus;
};

export interface PublishToCatalogInput {
  catalogId?: string;
  categoryId: string;
  displayName?: string | null;
  displayPrice?: number | null;
  stockPolicy?: StockPolicy;
  isAvailable?: boolean;
}

export interface ListMasterProductsFilters {
  query?: string;
  status?: ProductStatus | "ALL";
  catalogState?: "ALL" | "PUBLISHED" | "UNPUBLISHED";
}

export function normalizeInternalCode(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "-")
    .replace(/[^A-Z0-9._-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function normalizeBarcode(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/\s+/g, "");
  return cleaned.length > 0 ? cleaned : null;
}

export function parseDecimalNumber(val: unknown, fallback = 0): number {
  if (val === null || val === undefined || val === "") return fallback;
  const parsed = Number(val);
  if (!Number.isFinite(parsed)) return fallback;
  return parsed;
}

export function roundMoney(val: number): number {
  if (!Number.isFinite(val) || val < 0) return 0;
  return Math.round(val * 100) / 100;
}

export function roundQty(val: number): number {
  if (!Number.isFinite(val) || val < 0) return 0;
  return Math.round(val * 10000) / 10000;
}

/**
 * Computes unit gross profit and gross margin percentage based on unit cost and base sale price.
 */
export function computeGrossMargin(
  unitCost: number,
  basePrice: number
): { profit: number; marginPercent: number } {
  const safeCost = roundMoney(Math.max(0, unitCost));
  const safePrice = roundMoney(Math.max(0, basePrice));
  const profit = roundMoney(safePrice - safeCost);
  if (safePrice <= 0) {
    return { profit: 0, marginPercent: 0 };
  }
  const marginPercent = Math.round(((safePrice - safeCost) / safePrice) * 1000) / 10;
  return { profit, marginPercent };
}

/**
 * Pure CQRS read-model evaluator for storefront visibility & availability.
 * Uses local PostgreSQL projected stock (`stockAvailable`) — zero calls to Python WMS.
 */
export function evaluateCatalogStockPolicy(input: {
  isPublished: boolean;
  isCatalogAvailable: boolean;
  trackInventory: boolean;
  stockAvailable: number;
  stockPolicy: string | null | undefined;
}): { visibleInStorefront: boolean; effectiveIsAvailable: boolean } {
  if (!input.isPublished) {
    return { visibleInStorefront: false, effectiveIsAvailable: false };
  }
  if (!input.isCatalogAvailable) {
    return { visibleInStorefront: false, effectiveIsAvailable: false };
  }
  if (!input.trackInventory) {
    return { visibleInStorefront: true, effectiveIsAvailable: true };
  }

  const available = Number.isFinite(input.stockAvailable) ? input.stockAvailable : 0;
  const policy = input.stockPolicy || "IGNORE";

  if (available <= 0) {
    if (policy === "HIDE_WHEN_OOS") {
      return { visibleInStorefront: false, effectiveIsAvailable: false };
    }
    if (policy === "SHOW_OOS_BADGE") {
      return { visibleInStorefront: true, effectiveIsAvailable: false };
    }
  }

  return { visibleInStorefront: true, effectiveIsAvailable: true };
}

export class ProductDomainError extends Error {
  readonly code: string;

  constructor(message: string, code = "PRODUCT_VALIDATION_ERROR") {
    super(message);
    this.name = "ProductDomainError";
    this.code = code;
  }
}

export interface NormalizedMasterProductPayload {
  internalCode: string;
  barcode: string | null;
  name: string;
  shortDescription: string | null;
  description: string | null;
  brand: string | null;
  productType: ProductType;
  unitOfMeasure: UnitOfMeasure;
  trackInventory: boolean;
  trackLots: boolean;
  unitCost: number;
  basePrice: number;
  taxRate: number;
  minStockAlert: number | null;
  imageUrl: string | null;
  images: string[];
  variants?: {
    id?: string;
    sku: string;
    barcode: string | null;
    title: string;
    attributesJson: Record<string, string> | null;
    unitCost: number | null;
    price: number | null;
    isDefault: boolean;
    isActive: boolean;
  }[];
}

export function validateMasterProductInput(
  input: CreateMasterProductInput,
  options?: { allowEmptyInternalCode?: boolean }
): NormalizedMasterProductPayload {
  const name = input.name?.trim() ?? "";
  if (name.length < 2 || name.length > 160) {
    throw new ProductDomainError("El nombre del producto debe tener entre 2 y 160 caracteres.");
  }

  const internalCode = normalizeInternalCode(input.internalCode);
  if (!options?.allowEmptyInternalCode && internalCode.length < 2) {
    throw new ProductDomainError("El código interno debe tener al menos 2 caracteres alfanuméricos.");
  }
  if (internalCode.length > 48) {
    throw new ProductDomainError("El código interno no puede superar 48 caracteres.");
  }

  const barcode = normalizeBarcode(input.barcode);
  if (barcode && barcode.length > 64) {
    throw new ProductDomainError("El código de barras no puede superar 64 caracteres.");
  }

  const rawUnitCost = parseDecimalNumber(input.unitCost, 0);
  if (rawUnitCost < 0) {
    throw new ProductDomainError("El costo unitario no puede ser negativo.");
  }
  const unitCost = roundMoney(rawUnitCost);

  const rawBasePrice = parseDecimalNumber(input.basePrice, -1);
  if (rawBasePrice < 0) {
    throw new ProductDomainError("El precio unitario de venta debe ser mayor o igual a 0.");
  }
  const basePrice = roundMoney(rawBasePrice);

  const rawTaxRate = parseDecimalNumber(input.taxRate, 0);
  if (rawTaxRate < 0 || rawTaxRate > 100) {
    throw new ProductDomainError("La tarifa de impuesto debe estar entre 0% y 100%.");
  }
  const taxRate = roundMoney(rawTaxRate);

  let minStockAlert: number | null = null;
  if (input.minStockAlert !== null && input.minStockAlert !== undefined && String(input.minStockAlert) !== "") {
    const parsedAlert = parseDecimalNumber(input.minStockAlert, -1);
    if (parsedAlert < 0) {
      throw new ProductDomainError("El stock mínimo de alerta no puede ser negativo.");
    }
    minStockAlert = roundQty(parsedAlert);
  }

  const productType: ProductType =
    input.productType && PRODUCT_TYPES.includes(input.productType) ? input.productType : "GOOD";

  const unitOfMeasure: UnitOfMeasure =
    input.unitOfMeasure && UNIT_OF_MEASURE_OPTIONS.includes(input.unitOfMeasure)
      ? input.unitOfMeasure
      : "UND";

  const trackInventory = productType === "SERVICE" ? false : input.trackInventory ?? true;
  const trackLots = trackInventory ? Boolean(input.trackLots) : false;

  const images = Array.isArray(input.images)
    ? Array.from(new Set(input.images.map((u) => u.trim()).filter(Boolean))).slice(0, 6)
    : [];
  const primaryImage = images[0] || input.imageUrl?.trim() || null;
  if (primaryImage && !images.includes(primaryImage)) {
    images.unshift(primaryImage);
  }

  let normalizedVariants: NormalizedMasterProductPayload["variants"];
  if (Array.isArray(input.variants) && input.variants.length > 0) {
    const seenSkus = new Set<string>();
    normalizedVariants = input.variants.map((v, idx) => {
      const sku = normalizeInternalCode(v.sku);
      if (sku.length < 2 || sku.length > 64) {
        throw new ProductDomainError(`La variante #${idx + 1} requiere un SKU válido (2 a 64 caracteres).`);
      }
      if (seenSkus.has(sku)) {
        throw new ProductDomainError(`El SKU "${sku}" está duplicado dentro del producto.`);
      }
      seenSkus.add(sku);

      const title = v.title?.trim() || (idx === 0 ? "Estándar" : `Variante ${idx + 1}`);
      let variantCost: number | null = null;
      if (v.unitCost !== null && v.unitCost !== undefined && String(v.unitCost) !== "") {
        const rawCost = parseDecimalNumber(v.unitCost, -1);
        if (rawCost < 0) {
          throw new ProductDomainError(`El costo de la variante "${title}" no puede ser negativo.`);
        }
        variantCost = roundMoney(rawCost);
      }

      let variantPrice: number | null = null;
      if (v.price !== null && v.price !== undefined && String(v.price) !== "") {
        const rawPrice = parseDecimalNumber(v.price, -1);
        if (rawPrice < 0) {
          throw new ProductDomainError(`El precio de la variante "${title}" no puede ser negativo.`);
        }
        variantPrice = roundMoney(rawPrice);
      }

      return {
        id: v.id?.trim() || undefined,
        sku,
        barcode: normalizeBarcode(v.barcode),
        title,
        attributesJson: v.attributesJson ?? null,
        unitCost: variantCost,
        price: variantPrice,
        isDefault: Boolean(v.isDefault) || idx === 0,
        isActive: v.isActive ?? true,
      };
    });
    if (!normalizedVariants.some((v) => v.isDefault)) {
      normalizedVariants[0].isDefault = true;
    }
  }

  return {
    internalCode,
    barcode,
    name,
    shortDescription: input.shortDescription?.trim().slice(0, 240) || null,
    description: input.description?.trim().slice(0, 4000) || null,
    brand: input.brand?.trim().slice(0, 100) || null,
    productType,
    unitOfMeasure,
    trackInventory,
    trackLots,
    unitCost,
    basePrice,
    taxRate,
    minStockAlert,
    imageUrl: primaryImage,
    images: images.slice(0, 6),
    variants: normalizedVariants,
  };
}
