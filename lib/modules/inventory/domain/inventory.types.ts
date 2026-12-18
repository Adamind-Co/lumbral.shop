export type LocationType =
  | "DEFAULT"
  | "STORAGE"
  | "PICKING"
  | "RECEIVING"
  | "DISPATCH"
  | "QUARANTINE"
  | "DAMAGED";

export type MovementType =
  | "INBOUND"
  | "OUTBOUND"
  | "TRANSFER_OUT"
  | "TRANSFER_IN"
  | "ADJUSTMENT_IN"
  | "ADJUSTMENT_OUT"
  | "RESERVATION"
  | "RELEASE";

export type ReasonCode =
  | "PURCHASE"
  | "INITIAL_LOAD"
  | "SALE"
  | "CUSTOMER_RETURN"
  | "SUPPLIER_RETURN"
  | "DAMAGE"
  | "SHRINKAGE"
  | "CYCLE_COUNT"
  | "MANUAL_ADJUSTMENT"
  | "INTERNAL_TRANSFER";

export const MOVEMENT_TYPE_LABELS: Record<MovementType, string> = {
  INBOUND: "Entrada",
  OUTBOUND: "Salida",
  TRANSFER_OUT: "Traslado (salida)",
  TRANSFER_IN: "Traslado (entrada)",
  ADJUSTMENT_IN: "Ajuste (+)",
  ADJUSTMENT_OUT: "Ajuste (−)",
  RESERVATION: "Reserva",
  RELEASE: "Liberación",
};

export const REASON_CODE_LABELS: Record<ReasonCode, string> = {
  PURCHASE: "Llegada de compra",
  INITIAL_LOAD: "Inventario inicial",
  SALE: "Venta",
  CUSTOMER_RETURN: "Devolución de cliente",
  SUPPLIER_RETURN: "Devolución a proveedor",
  DAMAGE: "Producto dañado / vencido",
  SHRINKAGE: "Merma o pérdida",
  CYCLE_COUNT: "Conteo físico",
  MANUAL_ADJUSTMENT: "Ajuste rápido",
  INTERNAL_TRANSFER: "Cambio de ubicación",
};

export const LOCATION_TYPE_LABELS: Record<LocationType, string> = {
  DEFAULT: "General",
  STORAGE: "Almacenamiento",
  PICKING: "Despacho rápido",
  RECEIVING: "Recepción",
  DISPATCH: "Salida",
  QUARANTINE: "Revisión",
  DAMAGED: "Dañados / Vencidos",
};

export interface WarehouseDTO {
  id: string;
  tenantId: string;
  code: string;
  name: string;
  address: string | null;
  isDefault: boolean;
  allowNegativeStock: boolean;
  isActive: boolean;
  createdAt: string;
}

export interface StorageLocationDTO {
  id: string;
  warehouseId: string;
  parentId: string | null;
  code: string;
  barcodeValue: string;
  name: string;
  locationType: LocationType;
  isPickable: boolean;
  isReceivable: boolean;
  isActive: boolean;
  printedAt: string | null;
}

export interface InventoryLotDTO {
  id: string;
  variantId: string;
  lotNumber: string;
  expiresAt: string | null;
  manufacturedAt: string | null;
  notes: string | null;
  isActive: boolean;
}

export interface StockBalanceDTO {
  id: string;
  warehouseId: string;
  locationId: string;
  variantId: string;
  lotId: string | null;
  lot: InventoryLotDTO | null;
  qtyOnHand: number;
  qtyReserved: number;
  qtyAvailable: number;
  avgUnitCost: number;
  updatedAt: string;
}

export interface StockMovementDTO {
  id: string;
  movementNumber: string;
  movementType: MovementType;
  reasonCode: ReasonCode;
  warehouseId: string;
  locationId: string;
  variantId: string;
  lotId: string | null;
  lotNumber: string | null;
  lotExpiresAt: string | null;
  quantityDelta: number;
  balanceAfter: number;
  unitCost: number;
  totalCost: number;
  transferGroupId: string | null;
  note: string | null;
  actorUserId: string | null;
  createdAt: string;
}

export interface CountLineDTO {
  id: string;
  locationId: string;
  variantId: string;
  lotId: string | null;
  lotNumber: string | null;
  expectedQty: number | null;
  countedQty: number | null;
  varianceQty: number | null;
  reconciled: boolean;
}

export interface CountSessionDTO {
  id: string;
  warehouseId: string;
  title: string;
  status: string;
  blindCount: boolean;
  closedAt: string | null;
  createdAt: string;
  lines: CountLineDTO[];
}

export interface InventoryAlertRuleDTO {
  id: string;
  tenantId: string;
  lowStockEnabled: boolean;
  defaultMinStock: number;
  expiryAlertEnabled: boolean;
  expiryWarningDays: number;
  expiryCriticalDays: number;
}

export type InventoryAlertKind =
  | "OUT_OF_STOCK"
  | "LOW_STOCK"
  | "LOT_EXPIRED"
  | "LOT_EXPIRING_CRITICAL"
  | "LOT_EXPIRING_SOON";

export type InventoryAlertSeverity = "CRITICAL" | "WARNING";

export interface InventoryAlertItemDTO {
  id: string;
  kind: InventoryAlertKind;
  severity: InventoryAlertSeverity;
  productId: string;
  productName: string;
  internalCode: string;
  unitOfMeasure: string;
  variantId: string;
  sku: string;
  warehouseId: string | null;
  locationId: string | null;
  locationCode: string | null;
  lotId: string | null;
  lotNumber: string | null;
  expiresAt: string | null;
  daysRemaining: number | null;
  currentQty: number;
  thresholdQty: number | null;
  title: string;
  description: string;
}

export interface InventoryAlertsSummaryDTO {
  rule: InventoryAlertRuleDTO;
  stockAlerts: InventoryAlertItemDTO[];
  expiryAlerts: InventoryAlertItemDTO[];
  totalCritical: number;
  totalWarning: number;
  totalAlerts: number;
}

export interface LotInput {
  lotNumber: string;
  expiresAt?: string | null;
  manufacturedAt?: string | null;
  notes?: string | null;
}

export interface RecordMovementInput {
  movementType: MovementType;
  reasonCode: ReasonCode;
  warehouseId: string;
  locationId: string;
  variantId: string;
  quantity: number;
  unitCost?: number | null;
  note?: string | null;
  lotId?: string | null;
  lot?: LotInput | null;
  referenceType?: string | null;
  referenceId?: string | null;
  idempotencyKey?: string | null;
}

export interface QuickAdjustStockInput {
  productId: string;
  variantId?: string | null;
  direction: "ADD" | "SUBTRACT";
  quantity: number;
  reasonCode?: ReasonCode;
  unitCost?: number | null;
  note?: string | null;
  lotId?: string | null;
  lotNumber?: string | null;
  expiresAt?: string | null;
}

export interface RecordTransferInput {
  variantId: string;
  fromWarehouseId: string;
  fromLocationId: string;
  toWarehouseId: string;
  toLocationId: string;
  quantity: number;
  lotId?: string | null;
  note?: string | null;
  idempotencyKey?: string | null;
}

export interface UpdateAlertRuleInput {
  lowStockEnabled: boolean;
  defaultMinStock: number;
  expiryAlertEnabled: boolean;
  expiryWarningDays: number;
  expiryCriticalDays: number;
}

export interface InventoryWorkspaceSnapshot {
  warehouses: WarehouseDTO[];
  locations: StorageLocationDTO[];
  balances: StockBalanceDTO[];
  movements: StockMovementDTO[];
  counts: CountSessionDTO[];
  lots: InventoryLotDTO[];
  alerts: InventoryAlertsSummaryDTO;
}
