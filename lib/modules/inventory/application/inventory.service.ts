import { prismaInventoryRepository } from "@/lib/modules/inventory/infrastructure/prisma-inventory.repository";
import type { InventoryRepositoryPort } from "@/lib/modules/inventory/ports/inventory.repository.port";
import type {
  InventoryWorkspaceSnapshot,
  LocationType,
  QuickAdjustStockInput,
  RecordMovementInput,
  RecordTransferInput,
  UpdateAlertRuleInput,
} from "@/lib/modules/inventory/domain/inventory.types";
import type { MasterProductDTO } from "@/lib/modules/products/domain/product.types";

export class InventoryService {
  constructor(private readonly repo: InventoryRepositoryPort) {}

  async getWorkspaceSnapshot(
    tenantId: string,
    warehouseId?: string,
    preloadedProducts?: MasterProductDTO[]
  ): Promise<InventoryWorkspaceSnapshot> {
    return this.repo.getWorkspaceSnapshot(tenantId, warehouseId, preloadedProducts);
  }

  async listWarehouses(tenantId: string) {
    return this.repo.listWarehouses(tenantId);
  }

  async createWarehouse(
    tenantId: string,
    input: {
      code: string;
      name: string;
      address?: string | null;
      allowNegativeStock?: boolean;
      isDefault?: boolean;
    }
  ) {
    return this.repo.createWarehouse(tenantId, input);
  }

  async listLocations(tenantId: string, warehouseId: string) {
    return this.repo.listLocations(tenantId, warehouseId);
  }

  async createLocation(
    tenantId: string,
    warehouseId: string,
    input: { code: string; name: string; locationType?: LocationType }
  ) {
    return this.repo.createLocation(tenantId, warehouseId, input);
  }

  async batchGenerateLocations(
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
  ) {
    return this.repo.batchGenerateLocations(tenantId, warehouseId, input);
  }

  async markLocationsPrinted(tenantId: string, warehouseId: string, locationIds: string[]) {
    return this.repo.markLocationsPrinted(tenantId, warehouseId, locationIds);
  }

  async recordMovement(tenantId: string, actorUserId: string, input: RecordMovementInput) {
    return this.repo.recordMovement(tenantId, actorUserId, input);
  }

  async quickAdjustProductStock(
    tenantId: string,
    actorUserId: string,
    input: QuickAdjustStockInput
  ) {
    return this.repo.quickAdjustProductStock(tenantId, actorUserId, input);
  }

  async recordTransfer(tenantId: string, actorUserId: string, input: RecordTransferInput) {
    return this.repo.recordTransfer(tenantId, actorUserId, input);
  }

  async createCountSession(
    tenantId: string,
    actorUserId: string,
    input: { warehouseId: string; title: string; blindCount: boolean; locationIds?: string[] }
  ) {
    return this.repo.createCountSession(tenantId, actorUserId, input);
  }

  async saveCountLines(
    tenantId: string,
    sessionId: string,
    lines: Array<{ locationId: string; variantId: string; lotId?: string | null; countedQty: number }>
  ) {
    return this.repo.saveCountLines(tenantId, sessionId, lines);
  }

  async reconcileCountSession(tenantId: string, actorUserId: string, sessionId: string) {
    return this.repo.reconcileCountSession(tenantId, actorUserId, sessionId);
  }

  async updateAlertRule(tenantId: string, input: UpdateAlertRuleInput) {
    return this.repo.updateAlertRule(tenantId, input);
  }
}

export const inventoryService = new InventoryService(prismaInventoryRepository);
