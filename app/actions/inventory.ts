"use server";

import { revalidatePath } from "next/cache";
import { revalidateMenuCache } from "@/lib/cache";
import { requireTenantPermission } from "@/lib/access/server";
import { inventoryService } from "@/lib/modules/inventory/application/inventory.service";
import { InventoryDomainError } from "@/lib/modules/inventory/domain/inventory.rules";
import { productService } from "@/lib/modules/products/application/product.service";
import type { MasterProductDTO } from "@/lib/modules/products/domain/product.types";
import type {
  CountSessionDTO,
  InventoryAlertRuleDTO,
  InventoryWorkspaceSnapshot,
  LocationType,
  QuickAdjustStockInput,
  RecordMovementInput,
  RecordTransferInput,
  StockMovementDTO,
  StorageLocationDTO,
  UpdateAlertRuleInput,
  WarehouseDTO,
} from "@/lib/modules/inventory/domain/inventory.types";

export interface InventoryActionResult<T = unknown> {
  success: boolean;
  message: string;
  data?: T;
}

function formatError(error: unknown, fallback: string): string {
  if (error instanceof InventoryDomainError) return error.message;
  console.error("[inventory-action]", error);
  if (error instanceof Error && error.message.trim().length > 0) return error.message;
  return fallback;
}

function revalidateInventoryAndCatalog(
  tenantId: string,
  slug?: string,
  options?: { skipInventoryPage?: boolean }
) {
  revalidateMenuCache(tenantId, slug);
  if (!options?.skipInventoryPage) {
    revalidatePath("/dashboard/inventario");
  }
  revalidatePath("/dashboard/productos");
  revalidatePath("/dashboard/catalogo");
  revalidatePath("/dashboard/inicio");
  revalidatePath("/dashboard/analitica");
}

export async function getInventorySnapshotAction(
  warehouseId?: string
): Promise<InventoryActionResult<InventoryWorkspaceSnapshot>> {
  const guard = await requireTenantPermission("inventory.view");
  if (!guard.ok) return { success: false, message: guard.error };

  try {
    const data = await inventoryService.getWorkspaceSnapshot(
      guard.session.tenantId,
      warehouseId
    );
    return { success: true, message: "OK", data };
  } catch (error) {
    return { success: false, message: formatError(error, "No se pudo cargar el inventario.") };
  }
}

export async function createWarehouseAction(input: {
  code: string;
  name: string;
  address?: string | null;
  allowNegativeStock?: boolean;
}): Promise<InventoryActionResult<WarehouseDTO>> {
  const guard = await requireTenantPermission("inventory.manage");
  if (!guard.ok) return { success: false, message: guard.error };

  try {
    const data = await inventoryService.createWarehouse(guard.session.tenantId, input);
    return { success: true, message: `Bodega "${data.name}" creada.`, data };
  } catch (error) {
    return { success: false, message: formatError(error, "No se pudo crear la bodega.") };
  }
}

export async function createLocationAction(
  warehouseId: string,
  input: { code: string; name: string; locationType: LocationType }
): Promise<InventoryActionResult<StorageLocationDTO>> {
  const guard = await requireTenantPermission("inventory.manage");
  if (!guard.ok) return { success: false, message: guard.error };

  try {
    const data = await inventoryService.createLocation(
      guard.session.tenantId,
      warehouseId,
      input
    );
    return { success: true, message: `Ubicación "${data.code}" creada.`, data };
  } catch (error) {
    return { success: false, message: formatError(error, "No se pudo crear la ubicación.") };
  }
}

export async function batchGenerateLocationsAction(
  warehouseId: string,
  input: {
    zone: string;
    aisleFrom: number;
    aisleTo: number;
    rackFrom: number;
    rackTo: number;
    levelFrom: number;
    levelTo: number;
    locationType: LocationType;
  }
): Promise<InventoryActionResult<StorageLocationDTO[]>> {
  const guard = await requireTenantPermission("inventory.manage");
  if (!guard.ok) return { success: false, message: guard.error };

  try {
    const data = await inventoryService.batchGenerateLocations(
      guard.session.tenantId,
      warehouseId,
      input
    );
    return {
      success: true,
      message: `${data.length} ubicaciones creadas.`,
      data,
    };
  } catch (error) {
    return {
      success: false,
      message: formatError(error, "No se pudieron generar las ubicaciones."),
    };
  }
}

export async function markLocationsPrintedAction(
  warehouseId: string,
  locationIds: string[]
): Promise<InventoryActionResult<{ updated: number }>> {
  const guard = await requireTenantPermission("inventory.manage");
  if (!guard.ok) return { success: false, message: guard.error };

  try {
    const updated = await inventoryService.markLocationsPrinted(
      guard.session.tenantId,
      warehouseId,
      locationIds
    );
    return { success: true, message: "Etiquetas marcadas como impresas.", data: { updated } };
  } catch (error) {
    return { success: false, message: formatError(error, "No se pudo registrar la impresión.") };
  }
}

export async function recordMovementAction(
  input: RecordMovementInput
): Promise<InventoryActionResult<StockMovementDTO>> {
  const guard = await requireTenantPermission("inventory.manage");
  if (!guard.ok) return { success: false, message: guard.error };

  try {
    const data = await inventoryService.recordMovement(
      guard.session.tenantId,
      guard.session.userId,
      input
    );
    revalidateInventoryAndCatalog(guard.session.tenantId, guard.tenant.slug, {
      skipInventoryPage: true,
    });
    return {
      success: true,
      message:
        data.quantityDelta >= 0
          ? `Entrada registrada (+${data.quantityDelta}).`
          : `Salida registrada (${data.quantityDelta}).`,
      data,
    };
  } catch (error) {
    return { success: false, message: formatError(error, "No se pudo registrar el movimiento.") };
  }
}

export async function quickAdjustProductStockAction(
  input: QuickAdjustStockInput
): Promise<InventoryActionResult<StockMovementDTO>> {
  const guard = await requireTenantPermission("inventory.manage");
  if (!guard.ok) return { success: false, message: guard.error };

  try {
    const data = await inventoryService.quickAdjustProductStock(
      guard.session.tenantId,
      guard.session.userId,
      input
    );
    revalidateInventoryAndCatalog(guard.session.tenantId, guard.tenant.slug);
    return {
      success: true,
      message:
        input.direction === "ADD"
          ? `Se sumaron ${input.quantity} unidades al inventario.`
          : `Se descontaron ${input.quantity} unidades del inventario.`,
      data,
    };
  } catch (error) {
    return { success: false, message: formatError(error, "No se pudo actualizar el stock.") };
  }
}

export async function recordTransferAction(
  input: RecordTransferInput
): Promise<InventoryActionResult<StockMovementDTO[]>> {
  const guard = await requireTenantPermission("inventory.manage");
  if (!guard.ok) return { success: false, message: guard.error };

  try {
    const data = await inventoryService.recordTransfer(
      guard.session.tenantId,
      guard.session.userId,
      input
    );
    revalidateInventoryAndCatalog(guard.session.tenantId, guard.tenant.slug, {
      skipInventoryPage: true,
    });
    return { success: true, message: "Producto movido de ubicación correctamente.", data };
  } catch (error) {
    return { success: false, message: formatError(error, "No se pudo mover el producto.") };
  }
}

export async function createCountSessionAction(input: {
  warehouseId: string;
  title: string;
  blindCount: boolean;
}): Promise<InventoryActionResult<CountSessionDTO>> {
  const guard = await requireTenantPermission("inventory.manage");
  if (!guard.ok) return { success: false, message: guard.error };

  try {
    const data = await inventoryService.createCountSession(
      guard.session.tenantId,
      guard.session.userId,
      input
    );
    return { success: true, message: `Conteo "${data.title}" iniciado.`, data };
  } catch (error) {
    return { success: false, message: formatError(error, "No se pudo iniciar el conteo.") };
  }
}

export async function saveCountLinesAction(
  sessionId: string,
  lines: Array<{ locationId: string; variantId: string; lotId?: string | null; countedQty: number }>
): Promise<InventoryActionResult<CountSessionDTO>> {
  const guard = await requireTenantPermission("inventory.manage");
  if (!guard.ok) return { success: false, message: guard.error };

  try {
    const data = await inventoryService.saveCountLines(guard.session.tenantId, sessionId, lines);
    return { success: true, message: "Cantidades contadas guardadas.", data };
  } catch (error) {
    return { success: false, message: formatError(error, "No se pudo guardar el conteo.") };
  }
}

export async function reconcileCountSessionAction(
  sessionId: string
): Promise<InventoryActionResult<CountSessionDTO>> {
  const guard = await requireTenantPermission("inventory.manage");
  if (!guard.ok) return { success: false, message: guard.error };

  try {
    const data = await inventoryService.reconcileCountSession(
      guard.session.tenantId,
      guard.session.userId,
      sessionId
    );
    revalidateInventoryAndCatalog(guard.session.tenantId, guard.tenant.slug, {
      skipInventoryPage: true,
    });
    return { success: true, message: "Conteo aplicado y existencias actualizadas.", data };
  } catch (error) {
    return { success: false, message: formatError(error, "No se pudo aplicar el conteo.") };
  }
}

export async function updateAlertRuleAction(
  input: UpdateAlertRuleInput
): Promise<InventoryActionResult<InventoryAlertRuleDTO>> {
  const guard = await requireTenantPermission("inventory.manage");
  if (!guard.ok) return { success: false, message: guard.error };

  try {
    const data = await inventoryService.updateAlertRule(guard.session.tenantId, input);
    return { success: true, message: "Reglas de alertas guardadas.", data };
  } catch (error) {
    return { success: false, message: formatError(error, "No se pudieron guardar las alertas.") };
  }
}

export async function updateProductInventoryConfigAction(
  productId: string,
  input: {
    trackInventory: boolean;
    trackLots: boolean;
    minStockAlert: number | null;
  }
): Promise<InventoryActionResult<MasterProductDTO>> {
  const guard = await requireTenantPermission("inventory.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  if (!productId?.trim()) return { success: false, message: "Producto inválido." };

  try {
    const data = await productService.update(guard.session.tenantId, productId.trim(), {
      trackInventory: input.trackInventory,
      trackLots: input.trackInventory ? input.trackLots : false,
      minStockAlert: input.minStockAlert,
    });
    revalidateInventoryAndCatalog(guard.session.tenantId, guard.tenant.slug, {
      skipInventoryPage: true,
    });
    return { success: true, message: "Configuración de inventario guardada.", data };
  } catch (error) {
    return {
      success: false,
      message: formatError(error, "No se pudo actualizar la configuración del producto."),
    };
  }
}
