import type {
  CountSessionDTO,
  InventoryAlertRuleDTO,
  InventoryLotDTO,
  InventoryWorkspaceSnapshot,
  LocationType,
  QuickAdjustStockInput,
  RecordMovementInput,
  RecordTransferInput,
  StockBalanceDTO,
  StockMovementDTO,
  StorageLocationDTO,
  UpdateAlertRuleInput,
  WarehouseDTO,
} from "@/lib/modules/inventory/domain/inventory.types";
import type { MasterProductDTO } from "@/lib/modules/products/domain/product.types";

export interface InventoryRepositoryPort {
  ensureDefaultSetup(tenantId: string): Promise<{
    warehouse: WarehouseDTO;
    defaultLocation: StorageLocationDTO;
  }>;

  getWorkspaceSnapshot(
    tenantId: string,
    warehouseId?: string,
    preloadedProducts?: MasterProductDTO[]
  ): Promise<InventoryWorkspaceSnapshot>;

  listWarehouses(tenantId: string): Promise<WarehouseDTO[]>;

  createWarehouse(
    tenantId: string,
    input: {
      code: string;
      name: string;
      address?: string | null;
      allowNegativeStock?: boolean;
      isDefault?: boolean;
    }
  ): Promise<WarehouseDTO>;

  updateWarehouse(
    tenantId: string,
    warehouseId: string,
    input: Partial<{
      name: string;
      address: string | null;
      allowNegativeStock: boolean;
      isDefault: boolean;
      isActive: boolean;
    }>
  ): Promise<WarehouseDTO>;

  listLocations(tenantId: string, warehouseId: string): Promise<StorageLocationDTO[]>;

  createLocation(
    tenantId: string,
    warehouseId: string,
    input: {
      code: string;
      name: string;
      locationType?: LocationType;
      parentId?: string | null;
    }
  ): Promise<StorageLocationDTO>;

  batchGenerateLocations(
    tenantId: string,
    warehouseId: string,
    input: {
      zone: string;
      aisleFrom: number;
      aisleTo: number;
      rackFrom: number;
      rackTo: number;
      levelFrom: number;
      levelTo: number;
      locationType?: LocationType;
    }
  ): Promise<StorageLocationDTO[]>;

  markLocationsPrinted(
    tenantId: string,
    warehouseId: string,
    locationIds: string[]
  ): Promise<number>;

  listLots(tenantId: string, variantId?: string): Promise<InventoryLotDTO[]>;

  listBalances(
    tenantId: string,
    filters?: { warehouseId?: string; locationId?: string; variantId?: string }
  ): Promise<StockBalanceDTO[]>;

  listMovements(
    tenantId: string,
    filters?: { warehouseId?: string; variantId?: string; limit?: number }
  ): Promise<StockMovementDTO[]>;

  recordMovement(
    tenantId: string,
    actorUserId: string,
    input: RecordMovementInput
  ): Promise<StockMovementDTO>;

  quickAdjustProductStock(
    tenantId: string,
    actorUserId: string,
    input: QuickAdjustStockInput
  ): Promise<StockMovementDTO>;

  recordTransfer(
    tenantId: string,
    actorUserId: string,
    input: RecordTransferInput
  ): Promise<StockMovementDTO[]>;

  listCountSessions(tenantId: string): Promise<CountSessionDTO[]>;

  createCountSession(
    tenantId: string,
    actorUserId: string,
    input: { warehouseId: string; title: string; blindCount: boolean; locationIds?: string[] }
  ): Promise<CountSessionDTO>;

  saveCountLines(
    tenantId: string,
    sessionId: string,
    lines: Array<{ locationId: string; variantId: string; lotId?: string | null; countedQty: number }>
  ): Promise<CountSessionDTO>;

  reconcileCountSession(
    tenantId: string,
    actorUserId: string,
    sessionId: string
  ): Promise<CountSessionDTO>;

  getAlertRule(tenantId: string): Promise<InventoryAlertRuleDTO>;

  updateAlertRule(
    tenantId: string,
    input: UpdateAlertRuleInput
  ): Promise<InventoryAlertRuleDTO>;
}
