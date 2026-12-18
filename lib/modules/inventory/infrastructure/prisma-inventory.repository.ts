import { randomUUID } from "crypto";
import type { Prisma } from "../../../../generated/prisma/client";
import { withTenant } from "@/lib/db/rls";
import {
  buildLocationBarcode,
  calculateWeightedAverageCost,
  evaluateInventoryAlerts,
  generateLocationBatch,
  InventoryDomainError,
  normalizeLocationCode,
  normalizeLotNumber,
  roundMoney,
  roundQty,
  sortLockKeys,
  validateStockTransition,
} from "@/lib/modules/inventory/domain/inventory.rules";
import type {
  CountSessionDTO,
  InventoryAlertRuleDTO,
  InventoryLotDTO,
  InventoryWorkspaceSnapshot,
  LocationType,
  MovementType,
  QuickAdjustStockInput,
  ReasonCode,
  RecordMovementInput,
  RecordTransferInput,
  StockBalanceDTO,
  StockMovementDTO,
  StorageLocationDTO,
  UpdateAlertRuleInput,
  WarehouseDTO,
} from "@/lib/modules/inventory/domain/inventory.types";
import type { InventoryRepositoryPort } from "@/lib/modules/inventory/ports/inventory.repository.port";
import type { MasterProductDTO } from "@/lib/modules/products/domain/product.types";
import { prismaProductRepository } from "@/lib/modules/products/infrastructure/prisma-product.repository";

function newMovementNumber(): string {
  const stamp = new Date().toISOString().replace(/[-:TZ.]/g, "").slice(2, 14);
  const rand = randomUUID().replace(/-/g, "").slice(0, 4).toUpperCase();
  return `MOV-${stamp}-${rand}`;
}

function mapWarehouse(row: {
  id: string;
  tenantId: string;
  code: string;
  name: string;
  address: string | null;
  isDefault: boolean;
  allowNegativeStock: boolean;
  isActive: boolean;
  createdAt: Date;
}): WarehouseDTO {
  return {
    id: row.id,
    tenantId: row.tenantId,
    code: row.code,
    name: row.name,
    address: row.address,
    isDefault: row.isDefault,
    allowNegativeStock: row.allowNegativeStock,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapLocation(row: {
  id: string;
  warehouseId: string;
  parentId: string | null;
  code: string;
  barcodeValue: string;
  name: string;
  locationType: string;
  isPickable: boolean;
  isReceivable: boolean;
  isActive: boolean;
  printedAt: Date | null;
}): StorageLocationDTO {
  return {
    id: row.id,
    warehouseId: row.warehouseId,
    parentId: row.parentId,
    code: row.code,
    barcodeValue: row.barcodeValue,
    name: row.name,
    locationType: row.locationType as LocationType,
    isPickable: row.isPickable,
    isReceivable: row.isReceivable,
    isActive: row.isActive,
    printedAt: row.printedAt ? row.printedAt.toISOString() : null,
  };
}

function mapLot(row: {
  id: string;
  variantId: string;
  lotNumber: string;
  expiresAt: Date | null;
  manufacturedAt: Date | null;
  notes: string | null;
  isActive: boolean;
}): InventoryLotDTO {
  return {
    id: row.id,
    variantId: row.variantId,
    lotNumber: row.lotNumber,
    expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    manufacturedAt: row.manufacturedAt ? row.manufacturedAt.toISOString() : null,
    notes: row.notes,
    isActive: row.isActive,
  };
}

function mapBalance(row: {
  id: string;
  warehouseId: string;
  locationId: string;
  variantId: string;
  lotId: string | null;
  lot: {
    id: string;
    variantId: string;
    lotNumber: string;
    expiresAt: Date | null;
    manufacturedAt: Date | null;
    notes: string | null;
    isActive: boolean;
  } | null;
  qtyOnHand: Prisma.Decimal | number;
  qtyReserved: Prisma.Decimal | number;
  avgUnitCost: Prisma.Decimal | number;
  updatedAt: Date;
}): StockBalanceDTO {
  const qtyOnHand = roundQty(Number(row.qtyOnHand));
  const qtyReserved = roundQty(Number(row.qtyReserved));
  return {
    id: row.id,
    warehouseId: row.warehouseId,
    locationId: row.locationId,
    variantId: row.variantId,
    lotId: row.lotId,
    lot: row.lot ? mapLot(row.lot) : null,
    qtyOnHand,
    qtyReserved,
    qtyAvailable: roundQty(qtyOnHand - qtyReserved),
    avgUnitCost: roundMoney(Number(row.avgUnitCost)),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapMovement(row: {
  id: string;
  movementNumber: string;
  movementType: string;
  reasonCode: string;
  warehouseId: string;
  locationId: string;
  variantId: string;
  lotId: string | null;
  lot: { lotNumber: string; expiresAt: Date | null } | null;
  quantityDelta: Prisma.Decimal | number;
  balanceAfter: Prisma.Decimal | number;
  unitCost: Prisma.Decimal | number;
  totalCost: Prisma.Decimal | number;
  transferGroupId: string | null;
  note: string | null;
  actorUserId: string | null;
  createdAt: Date;
}): StockMovementDTO {
  return {
    id: row.id,
    movementNumber: row.movementNumber,
    movementType: row.movementType as MovementType,
    reasonCode: row.reasonCode as ReasonCode,
    warehouseId: row.warehouseId,
    locationId: row.locationId,
    variantId: row.variantId,
    lotId: row.lotId,
    lotNumber: row.lot?.lotNumber ?? null,
    lotExpiresAt: row.lot?.expiresAt ? row.lot.expiresAt.toISOString() : null,
    quantityDelta: roundQty(Number(row.quantityDelta)),
    balanceAfter: roundQty(Number(row.balanceAfter)),
    unitCost: roundMoney(Number(row.unitCost)),
    totalCost: roundMoney(Number(row.totalCost)),
    transferGroupId: row.transferGroupId,
    note: row.note,
    actorUserId: row.actorUserId,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapAlertRule(row: {
  id: string;
  tenantId: string;
  lowStockEnabled: boolean;
  defaultMinStock: Prisma.Decimal | number;
  expiryAlertEnabled: boolean;
  expiryWarningDays: number;
  expiryCriticalDays: number;
}): InventoryAlertRuleDTO {
  return {
    id: row.id,
    tenantId: row.tenantId,
    lowStockEnabled: row.lowStockEnabled,
    defaultMinStock: roundQty(Number(row.defaultMinStock)),
    expiryAlertEnabled: row.expiryAlertEnabled,
    expiryWarningDays: row.expiryWarningDays,
    expiryCriticalDays: row.expiryCriticalDays,
  };
}

async function ensureDefaultSetupInTx(
  tx: Prisma.TransactionClient,
  tenantId: string
): Promise<{
  warehouse: WarehouseDTO;
  defaultLocation: StorageLocationDTO;
}> {
  let warehouse = await tx.warehouse.findFirst({
    where: { tenantId, isActive: true },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });

  if (!warehouse) {
    warehouse = await tx.warehouse.create({
      data: {
        tenantId,
        code: "BOD-01",
        name: "Bodega Principal",
        isDefault: true,
        allowNegativeStock: false,
        isActive: true,
      },
    });
  }

  let defaultLocation = await tx.storageLocation.findFirst({
    where: { tenantId, warehouseId: warehouse.id, isActive: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });

  if (!defaultLocation) {
    defaultLocation = await tx.storageLocation.create({
      data: {
        tenantId,
        warehouseId: warehouse.id,
        code: "GENERAL",
        barcodeValue: buildLocationBarcode(warehouse.code, "GENERAL"),
        name: "Ubicación General",
        locationType: "DEFAULT",
        isPickable: true,
        isReceivable: true,
        sortOrder: 0,
        isActive: true,
      },
    });
  }

  return {
    warehouse: mapWarehouse(warehouse),
    defaultLocation: mapLocation(defaultLocation),
  };
}

async function ensureAlertRuleInTx(
  tx: Prisma.TransactionClient,
  tenantId: string
): Promise<InventoryAlertRuleDTO> {
  const existing = await tx.inventoryAlertRule.findUnique({
    where: { tenantId },
  });
  if (existing) return mapAlertRule(existing);

  const created = await tx.inventoryAlertRule.create({
    data: {
      tenantId,
      lowStockEnabled: true,
      defaultMinStock: 5,
      expiryAlertEnabled: true,
      expiryWarningDays: 30,
      expiryCriticalDays: 7,
    },
  });
  return mapAlertRule(created);
}

async function ensureAndLockBalanceInTx(
  tx: Prisma.TransactionClient,
  params: {
    tenantId: string;
    warehouseId: string;
    locationId: string;
    variantId: string;
    lotId: string | null;
  }
) {
  const lotKey = params.lotId ?? "";
  await tx.stockBalance.upsert({
    where: {
      tenantId_warehouseId_locationId_variantId_lotKey: {
        tenantId: params.tenantId,
        warehouseId: params.warehouseId,
        locationId: params.locationId,
        variantId: params.variantId,
        lotKey,
      },
    },
    update: {},
    create: {
      tenantId: params.tenantId,
      warehouseId: params.warehouseId,
      locationId: params.locationId,
      variantId: params.variantId,
      lotId: params.lotId,
      lotKey,
      qtyOnHand: 0,
      qtyReserved: 0,
      avgUnitCost: 0,
    },
  });

  // Acquire PostgreSQL row-level lock and return balance columns in a single round-trip
  const lockedRows = await tx.$queryRaw<
    Array<{
      id: string;
      qtyOnHand: Prisma.Decimal | number;
      qtyReserved: Prisma.Decimal | number;
      avgUnitCost: Prisma.Decimal | number;
    }>
  >`
    SELECT "id", "qtyOnHand", "qtyReserved", "avgUnitCost"
    FROM "StockBalance"
    WHERE "tenantId" = ${params.tenantId}
      AND "warehouseId" = ${params.warehouseId}
      AND "locationId" = ${params.locationId}
      AND "variantId" = ${params.variantId}
      AND "lotKey" = ${lotKey}
    FOR UPDATE
  `;

  if (!lockedRows[0]) {
    throw new InventoryDomainError("No se pudo bloquear el saldo de inventario.", "LOCK_FAILED");
  }

  return lockedRows[0];
}

async function syncProductStockProjectionInTx(
  tx: Prisma.TransactionClient,
  tenantId: string,
  variantIds: string[]
) {
  const uniqueVariantIds = Array.from(new Set(variantIds.map((v) => v.trim()).filter(Boolean)));
  if (uniqueVariantIds.length === 0) return;

  const balances = await tx.stockBalance.findMany({
    where: { tenantId, variantId: { in: uniqueVariantIds } },
    select: { variantId: true, qtyOnHand: true, qtyReserved: true },
  });

  const byVariant = new Map<string, { onHand: number; reserved: number }>();
  for (const id of uniqueVariantIds) {
    byVariant.set(id, { onHand: 0, reserved: 0 });
  }
  for (const b of balances) {
    const entry = byVariant.get(b.variantId) ?? { onHand: 0, reserved: 0 };
    entry.onHand = roundQty(entry.onHand + Number(b.qtyOnHand));
    entry.reserved = roundQty(entry.reserved + Number(b.qtyReserved));
    byVariant.set(b.variantId, entry);
  }

  const now = new Date();
  for (const [variantId, totals] of byVariant.entries()) {
    await tx.productVariant.updateMany({
      where: { id: variantId, tenantId },
      data: {
        stockOnHand: totals.onHand,
        stockReserved: totals.reserved,
        stockAvailable: roundQty(totals.onHand - totals.reserved),
        stockSyncedAt: now,
      },
    });
  }

  const touchedVariants = await tx.productVariant.findMany({
    where: { tenantId, id: { in: uniqueVariantIds } },
    select: { productId: true },
  });
  const productIds = Array.from(new Set(touchedVariants.map((v) => v.productId)));

  for (const productId of productIds) {
    const allProductVariants = await tx.productVariant.findMany({
      where: { tenantId, productId, isActive: true },
      select: { stockOnHand: true, stockReserved: true, stockAvailable: true },
    });

    const sumOnHand = roundQty(
      allProductVariants.reduce((sum, v) => sum + Number(v.stockOnHand), 0)
    );
    const sumReserved = roundQty(
      allProductVariants.reduce((sum, v) => sum + Number(v.stockReserved), 0)
    );
    const sumAvailable = roundQty(
      allProductVariants.reduce((sum, v) => sum + Number(v.stockAvailable), 0)
    );

    await tx.product.updateMany({
      where: { id: productId, tenantId },
      data: {
        stockOnHand: sumOnHand,
        stockReserved: sumReserved,
        stockAvailable: sumAvailable,
        stockSyncedAt: now,
      },
    });
  }
}

async function resolveLotForMovementInTx(
  tx: Prisma.TransactionClient,
  tenantId: string,
  variantId: string,
  input: RecordMovementInput
): Promise<string | null> {
  if (input.lotId) {
    const found = await tx.inventoryLot.findFirst({
      where: { id: input.lotId, tenantId, variantId },
      select: { id: true },
    });
    if (!found) {
      throw new InventoryDomainError("Lote no encontrado para este producto.", "NOT_FOUND");
    }
    return found.id;
  }

  if (input.lot && input.lot.lotNumber.trim()) {
    const lotNumber = normalizeLotNumber(input.lot.lotNumber);
    const expiresAt = input.lot.expiresAt ? new Date(input.lot.expiresAt) : null;
    if (expiresAt && Number.isNaN(expiresAt.getTime())) {
      throw new InventoryDomainError("Fecha de vencimiento inválida.", "INVALID_DATE");
    }
    const manufacturedAt = input.lot.manufacturedAt ? new Date(input.lot.manufacturedAt) : null;

    const upserted = await tx.inventoryLot.upsert({
      where: {
        tenantId_variantId_lotNumber: {
          tenantId,
          variantId,
          lotNumber,
        },
      },
      update: {
        ...(expiresAt !== null ? { expiresAt } : {}),
        ...(manufacturedAt !== null ? { manufacturedAt } : {}),
        ...(input.lot.notes ? { notes: input.lot.notes.trim() } : {}),
        isActive: true,
      },
      create: {
        tenantId,
        variantId,
        lotNumber,
        expiresAt,
        manufacturedAt,
        notes: input.lot.notes?.trim() || null,
        isActive: true,
      },
      select: { id: true },
    });
    return upserted.id;
  }

  return null;
}

async function recordMovementInTx(
  tx: Prisma.TransactionClient,
  tenantId: string,
  actorUserId: string,
  input: RecordMovementInput
): Promise<StockMovementDTO> {
  const cleanIdem = input.idempotencyKey?.trim() || null;
  if (cleanIdem) {
    const existing = await tx.stockMovement.findFirst({
      where: { tenantId, idempotencyKey: cleanIdem },
      include: { lot: { select: { lotNumber: true, expiresAt: true } } },
    });
    if (existing) return mapMovement(existing);
  }

  const qQty = roundQty(Number(input.quantity));
  if (!Number.isFinite(qQty) || qQty <= 0) {
    throw new InventoryDomainError("La cantidad debe ser mayor a cero.", "INVALID_QUANTITY");
  }

  const [warehouse, location, variant] = await Promise.all([
    tx.warehouse.findFirst({
      where: { id: input.warehouseId, tenantId, isActive: true },
    }),
    tx.storageLocation.findFirst({
      where: {
        id: input.locationId,
        warehouseId: input.warehouseId,
        tenantId,
        isActive: true,
      },
    }),
    tx.productVariant.findFirst({
      where: { id: input.variantId, tenantId, isActive: true },
      include: { product: { select: { unitCost: true } } },
    }),
  ]);

  if (!warehouse) {
    throw new InventoryDomainError("Bodega no encontrada o inactiva.", "NOT_FOUND");
  }
  if (!location) {
    throw new InventoryDomainError("Ubicación no encontrada o inactiva.", "NOT_FOUND");
  }
  if (!variant) {
    throw new InventoryDomainError("Producto o presentación no encontrado.", "NOT_FOUND");
  }

  const isInbound =
    input.movementType === "INBOUND" || input.movementType === "ADJUSTMENT_IN";
  const isOutbound =
    input.movementType === "OUTBOUND" || input.movementType === "ADJUSTMENT_OUT";

  if (!isInbound && !isOutbound) {
    throw new InventoryDomainError(
      "Usa traslado entre ubicaciones para mover inventario de un lugar a otro.",
      "INVALID_MOVEMENT_TYPE"
    );
  }

  const resolvedLotId = await resolveLotForMovementInTx(
    tx,
    tenantId,
    variant.id,
    input
  );

  const bal = await ensureAndLockBalanceInTx(tx, {
    tenantId,
    warehouseId: warehouse.id,
    locationId: location.id,
    variantId: variant.id,
    lotId: resolvedLotId,
  });

  const delta = isInbound ? qQty : -qQty;
  const fallbackCost =
    Number(bal.avgUnitCost) > 0
      ? Number(bal.avgUnitCost)
      : Number(variant.unitCost ?? variant.product.unitCost ?? 0);

  const effectiveUnitCost =
    input.unitCost !== null && input.unitCost !== undefined
      ? roundMoney(Number(input.unitCost))
      : roundMoney(fallbackCost);

  let balanceAfter: number;
  if (isInbound) {
    const cpp = calculateWeightedAverageCost(
      Number(bal.qtyOnHand),
      Number(bal.avgUnitCost),
      qQty,
      effectiveUnitCost
    );
    await tx.stockBalance.update({
      where: { id: bal.id },
      data: {
        qtyOnHand: cpp.newQtyOnHand,
        avgUnitCost: cpp.newAvgUnitCost,
      },
    });
    balanceAfter = cpp.newQtyOnHand;
  } else {
    const transition = validateStockTransition(
      Number(bal.qtyOnHand),
      Number(bal.qtyReserved),
      delta,
      warehouse.allowNegativeStock
    );
    await tx.stockBalance.update({
      where: { id: bal.id },
      data: { qtyOnHand: transition.newOnHand },
    });
    balanceAfter = transition.newOnHand;
  }

  const totalCost = roundMoney(qQty * effectiveUnitCost);

  const movement = await tx.stockMovement.create({
    data: {
      tenantId,
      movementNumber: newMovementNumber(),
      movementType: input.movementType,
      reasonCode: input.reasonCode,
      warehouseId: warehouse.id,
      locationId: location.id,
      variantId: variant.id,
      lotId: resolvedLotId,
      quantityDelta: delta,
      balanceAfter,
      unitCost: effectiveUnitCost,
      totalCost,
      referenceType: input.referenceType ?? "MANUAL",
      referenceId: input.referenceId ?? null,
      note: input.note?.trim() || null,
      actorUserId,
      idempotencyKey: cleanIdem,
    },
    include: {
      lot: { select: { lotNumber: true, expiresAt: true } },
    },
  });

  await tx.outboxEvent.create({
    data: {
      tenantId,
      aggregateType: "StockMovement",
      aggregateId: movement.id,
      eventType: "inventory.movement_recorded",
      payloadJson: {
        movementId: movement.id,
        movementType: movement.movementType,
        warehouseId: warehouse.id,
        locationId: location.id,
        variantId: variant.id,
        lotId: resolvedLotId,
        quantityDelta: delta,
        balanceAfter,
      },
    },
  });

  await syncProductStockProjectionInTx(tx, tenantId, [variant.id]);
  return mapMovement(movement);
}

function mapCountSession(row: {
  id: string;
  warehouseId: string;
  title: string;
  status: string;
  blindCount: boolean;
  closedAt: Date | null;
  createdAt: Date;
  lines: Array<{
    id: string;
    locationId: string;
    variantId: string;
    lotId: string | null;
    lot: { lotNumber: string } | null;
    expectedQty: Prisma.Decimal | number;
    countedQty: Prisma.Decimal | number | null;
    varianceQty: Prisma.Decimal | number | null;
    reconciled: boolean;
  }>;
}): CountSessionDTO {
  const hideExpected = row.blindCount && row.status === "OPEN";
  return {
    id: row.id,
    warehouseId: row.warehouseId,
    title: row.title,
    status: row.status,
    blindCount: row.blindCount,
    closedAt: row.closedAt ? row.closedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    lines: row.lines.map((line) => ({
      id: line.id,
      locationId: line.locationId,
      variantId: line.variantId,
      lotId: line.lotId,
      lotNumber: line.lot?.lotNumber ?? null,
      expectedQty: hideExpected ? null : roundQty(Number(line.expectedQty)),
      countedQty:
        line.countedQty !== null && line.countedQty !== undefined
          ? roundQty(Number(line.countedQty))
          : null,
      varianceQty:
        hideExpected || line.varianceQty === null || line.varianceQty === undefined
          ? null
          : roundQty(Number(line.varianceQty)),
      reconciled: line.reconciled,
    })),
  };
}

export class PrismaInventoryRepository implements InventoryRepositoryPort {
  async ensureDefaultSetup(tenantId: string) {
    return withTenant(tenantId, (tx) => ensureDefaultSetupInTx(tx, tenantId));
  }

  async getWorkspaceSnapshot(
    tenantId: string,
    warehouseId?: string,
    preloadedProducts?: MasterProductDTO[]
  ): Promise<InventoryWorkspaceSnapshot> {
    const products =
      preloadedProducts ??
      (await prismaProductRepository.listByTenant(tenantId, { status: "ACTIVE" })).products;

    const snapshot = await withTenant(tenantId, async (tx) => {
      const [initialWarehouses, existingRule] = await Promise.all([
        tx.warehouse.findMany({
          where: { tenantId },
          orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
        }),
        tx.inventoryAlertRule.findUnique({ where: { tenantId } }),
      ]);

      let warehousesRows = initialWarehouses;
      let targetWarehouse =
        (warehouseId ? warehousesRows.find((w) => w.isActive && w.id === warehouseId) : null) ??
        warehousesRows.find((w) => w.isActive) ??
        null;

      if (!targetWarehouse) {
        const createdWh = await tx.warehouse.create({
          data: {
            tenantId,
            code: "BOD-01",
            name: "Bodega Principal",
            isDefault: true,
            allowNegativeStock: false,
            isActive: true,
          },
        });
        warehousesRows = [createdWh, ...warehousesRows];
        targetWarehouse = createdWh;
      }

      const rule = existingRule
        ? mapAlertRule(existingRule)
        : mapAlertRule(
            await tx.inventoryAlertRule.create({
              data: {
                tenantId,
                lowStockEnabled: true,
                defaultMinStock: 5,
                expiryAlertEnabled: true,
                expiryWarningDays: 30,
                expiryCriticalDays: 7,
              },
            })
          );

      const targetWarehouseId = targetWarehouse.id;

      const [initialLocationsRows, allBalancesRows, movementsRows, countsRows, lotsRows] =
        await Promise.all([
          tx.storageLocation.findMany({
            where: { tenantId },
            orderBy: [{ sortOrder: "asc" }, { code: "asc" }],
          }),
          tx.stockBalance.findMany({
            where: { tenantId },
            include: { lot: true },
            orderBy: [{ updatedAt: "desc" }],
          }),
          tx.stockMovement.findMany({
            where: { tenantId, warehouseId: targetWarehouseId },
            include: { lot: { select: { lotNumber: true, expiresAt: true } } },
            orderBy: [{ createdAt: "desc" }],
            take: 120,
          }),
          tx.inventoryCountSession.findMany({
            where: { tenantId },
            include: {
              lines: {
                include: { lot: { select: { lotNumber: true } } },
              },
            },
            orderBy: [{ createdAt: "desc" }],
            take: 30,
          }),
          tx.inventoryLot.findMany({
            where: { tenantId, isActive: true },
            orderBy: [{ expiresAt: "asc" }, { createdAt: "desc" }],
          }),
        ]);

      let allLocationsRows = initialLocationsRows;
      if (!allLocationsRows.some((l) => l.warehouseId === targetWarehouseId && l.isActive)) {
        const defaultLoc = await tx.storageLocation.create({
          data: {
            tenantId,
            warehouseId: targetWarehouseId,
            code: "GENERAL",
            barcodeValue: buildLocationBarcode(targetWarehouse.code, "GENERAL"),
            name: "Ubicación General",
            locationType: "DEFAULT",
            isPickable: true,
            isReceivable: true,
            sortOrder: 0,
            isActive: true,
          },
        });
        allLocationsRows = [defaultLoc, ...allLocationsRows];
      }

      const locationsRows = allLocationsRows.filter((l) => l.warehouseId === targetWarehouseId);
      const balancesRows = allBalancesRows.filter((b) => b.warehouseId === targetWarehouseId);

      return {
        rule,
        warehouses: warehousesRows.map(mapWarehouse),
        locations: locationsRows.map(mapLocation),
        allLocationCodes: new Map(allLocationsRows.map((l) => [l.id, l.code])),
        balances: balancesRows.map(mapBalance),
        allBalances: allBalancesRows.map(mapBalance),
        movements: movementsRows.map(mapMovement),
        counts: countsRows.map(mapCountSession),
        lots: lotsRows.map(mapLot),
      };
    });

    const alerts = evaluateInventoryAlerts({
      products,
      balances: snapshot.allBalances,
      locationCodeById: snapshot.allLocationCodes,
      rule: snapshot.rule,
    });

    return {
      warehouses: snapshot.warehouses,
      locations: snapshot.locations,
      balances: snapshot.balances,
      movements: snapshot.movements,
      counts: snapshot.counts,
      lots: snapshot.lots,
      alerts,
    };
  }

  async listWarehouses(tenantId: string): Promise<WarehouseDTO[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx.warehouse.findMany({
        where: { tenantId },
        orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
      });
      return rows.map(mapWarehouse);
    });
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
  ): Promise<WarehouseDTO> {
    const cleanCode = normalizeLocationCode(input.code);
    const cleanName = input.name.trim();
    if (cleanName.length < 2) {
      throw new InventoryDomainError("El nombre de la bodega debe tener al menos 2 caracteres.");
    }

    return withTenant(tenantId, async (tx) => {
      const existing = await tx.warehouse.findFirst({
        where: { tenantId, code: cleanCode },
        select: { id: true },
      });
      if (existing) {
        throw new InventoryDomainError(
          `Ya existe una bodega con el código ${cleanCode}.`,
          "DUPLICATE_WAREHOUSE"
        );
      }

      const count = await tx.warehouse.count({ where: { tenantId } });
      const resolvedDefault = Boolean(input.isDefault) || count === 0;
      if (resolvedDefault) {
        await tx.warehouse.updateMany({
          where: { tenantId },
          data: { isDefault: false },
        });
      }

      const wh = await tx.warehouse.create({
        data: {
          tenantId,
          code: cleanCode,
          name: cleanName,
          address: input.address?.trim() || null,
          isDefault: resolvedDefault,
          allowNegativeStock: Boolean(input.allowNegativeStock),
          isActive: true,
        },
      });

      await tx.storageLocation.create({
        data: {
          tenantId,
          warehouseId: wh.id,
          code: "GENERAL",
          barcodeValue: buildLocationBarcode(cleanCode, "GENERAL"),
          name: "Ubicación General",
          locationType: "DEFAULT",
          isPickable: true,
          isReceivable: true,
          sortOrder: 0,
          isActive: true,
        },
      });

      return mapWarehouse(wh);
    });
  }

  async updateWarehouse(
    tenantId: string,
    warehouseId: string,
    input: Partial<{
      name: string;
      address: string | null;
      allowNegativeStock: boolean;
      isDefault: boolean;
      isActive: boolean;
    }>
  ): Promise<WarehouseDTO> {
    return withTenant(tenantId, async (tx) => {
      const existing = await tx.warehouse.findFirst({
        where: { id: warehouseId, tenantId },
      });
      if (!existing) {
        throw new InventoryDomainError("Bodega no encontrada.", "NOT_FOUND");
      }

      if (input.isDefault) {
        await tx.warehouse.updateMany({
          where: { tenantId },
          data: { isDefault: false },
        });
      }

      const updated = await tx.warehouse.update({
        where: { id: warehouseId },
        data: {
          ...(input.name !== undefined ? { name: input.name.trim() } : {}),
          ...(input.address !== undefined ? { address: input.address?.trim() || null } : {}),
          ...(input.allowNegativeStock !== undefined
            ? { allowNegativeStock: input.allowNegativeStock }
            : {}),
          ...(input.isDefault !== undefined ? { isDefault: input.isDefault } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      });
      return mapWarehouse(updated);
    });
  }

  async listLocations(tenantId: string, warehouseId: string): Promise<StorageLocationDTO[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx.storageLocation.findMany({
        where: { tenantId, warehouseId },
        orderBy: [{ sortOrder: "asc" }, { code: "asc" }],
      });
      return rows.map(mapLocation);
    });
  }

  async createLocation(
    tenantId: string,
    warehouseId: string,
    input: {
      code: string;
      name: string;
      locationType?: LocationType;
      parentId?: string | null;
    }
  ): Promise<StorageLocationDTO> {
    const cleanCode = normalizeLocationCode(input.code);
    return withTenant(tenantId, async (tx) => {
      const wh = await tx.warehouse.findFirst({
        where: { id: warehouseId, tenantId },
      });
      if (!wh) {
        throw new InventoryDomainError("Bodega no encontrada.", "NOT_FOUND");
      }

      const duplicate = await tx.storageLocation.findFirst({
        where: { tenantId, warehouseId, code: cleanCode },
        select: { id: true },
      });
      if (duplicate) {
        throw new InventoryDomainError(
          `La ubicación ${cleanCode} ya existe en esta bodega.`,
          "DUPLICATE_LOCATION"
        );
      }

      const created = await tx.storageLocation.create({
        data: {
          tenantId,
          warehouseId,
          parentId: input.parentId ?? null,
          code: cleanCode,
          barcodeValue: buildLocationBarcode(wh.code, cleanCode),
          name: input.name.trim() || cleanCode,
          locationType: input.locationType ?? "STORAGE",
          isPickable: true,
          isReceivable: true,
          isActive: true,
        },
      });
      return mapLocation(created);
    });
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
  ): Promise<StorageLocationDTO[]> {
    const specs = generateLocationBatch(input);

    return withTenant(tenantId, async (tx) => {
      const wh = await tx.warehouse.findFirst({
        where: { id: warehouseId, tenantId },
      });
      if (!wh) {
        throw new InventoryDomainError("Bodega no encontrada.", "NOT_FOUND");
      }

      const existing = await tx.storageLocation.findMany({
        where: { tenantId, warehouseId },
        select: { code: true },
      });
      const taken = new Set(existing.map((e) => e.code));

      const created: StorageLocationDTO[] = [];
      for (let idx = 0; idx < specs.length; idx += 1) {
        const spec = specs[idx];
        if (taken.has(spec.code)) continue;
        const row = await tx.storageLocation.create({
          data: {
            tenantId,
            warehouseId,
            code: spec.code,
            barcodeValue: buildLocationBarcode(wh.code, spec.code),
            name: spec.name,
            locationType: spec.locationType,
            isPickable: true,
            isReceivable: true,
            sortOrder: idx + 1,
            isActive: true,
          },
        });
        created.push(mapLocation(row));
      }
      return created;
    });
  }

  async markLocationsPrinted(
    tenantId: string,
    warehouseId: string,
    locationIds: string[]
  ): Promise<number> {
    if (locationIds.length === 0) return 0;
    return withTenant(tenantId, async (tx) => {
      const res = await tx.storageLocation.updateMany({
        where: {
          tenantId,
          warehouseId,
          id: { in: locationIds },
        },
        data: { printedAt: new Date() },
      });
      return res.count;
    });
  }

  async listLots(tenantId: string, variantId?: string): Promise<InventoryLotDTO[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx.inventoryLot.findMany({
        where: {
          tenantId,
          isActive: true,
          ...(variantId ? { variantId } : {}),
        },
        orderBy: [{ expiresAt: "asc" }, { createdAt: "desc" }],
      });
      return rows.map(mapLot);
    });
  }

  async listBalances(
    tenantId: string,
    filters?: { warehouseId?: string; locationId?: string; variantId?: string }
  ): Promise<StockBalanceDTO[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx.stockBalance.findMany({
        where: {
          tenantId,
          ...(filters?.warehouseId ? { warehouseId: filters.warehouseId } : {}),
          ...(filters?.locationId ? { locationId: filters.locationId } : {}),
          ...(filters?.variantId ? { variantId: filters.variantId } : {}),
        },
        include: { lot: true },
        orderBy: [{ updatedAt: "desc" }],
      });
      return rows.map(mapBalance);
    });
  }

  async listMovements(
    tenantId: string,
    filters?: { warehouseId?: string; variantId?: string; limit?: number }
  ): Promise<StockMovementDTO[]> {
    const safeLimit = Math.max(1, Math.min(filters?.limit ?? 100, 500));
    return withTenant(tenantId, async (tx) => {
      const rows = await tx.stockMovement.findMany({
        where: {
          tenantId,
          ...(filters?.warehouseId ? { warehouseId: filters.warehouseId } : {}),
          ...(filters?.variantId ? { variantId: filters.variantId } : {}),
        },
        include: { lot: { select: { lotNumber: true, expiresAt: true } } },
        orderBy: [{ createdAt: "desc" }],
        take: safeLimit,
      });
      return rows.map(mapMovement);
    });
  }

  async recordMovement(
    tenantId: string,
    actorUserId: string,
    input: RecordMovementInput
  ): Promise<StockMovementDTO> {
    return withTenant(tenantId, (tx) =>
      recordMovementInTx(tx, tenantId, actorUserId, input)
    );
  }

  async quickAdjustProductStock(
    tenantId: string,
    actorUserId: string,
    input: QuickAdjustStockInput
  ): Promise<StockMovementDTO> {
    return withTenant(tenantId, async (tx) => {
      const { warehouse, defaultLocation } = await ensureDefaultSetupInTx(tx, tenantId);

      const product = await tx.product.findFirst({
        where: { id: input.productId, tenantId, deletedAt: null },
        include: {
          variants: {
            where: { isActive: true },
            orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
          },
        },
      });
      if (!product) {
        throw new InventoryDomainError("Producto no encontrado.", "NOT_FOUND");
      }

      const targetVariant =
        (input.variantId
          ? product.variants.find((v) => v.id === input.variantId)
          : product.variants[0]) ?? null;
      if (!targetVariant) {
        throw new InventoryDomainError("Presentación del producto no encontrada.", "NOT_FOUND");
      }

      let locationId = defaultLocation.id;
      let warehouseId = warehouse.id;
      let lotId = input.lotId ?? null;

      // When subtracting without an explicit location, pick the location/lot that actually holds stock (FEFO: earliest expiry first)
      if (input.direction === "SUBTRACT") {
        const candidateBalances = await tx.stockBalance.findMany({
          where: {
            tenantId,
            variantId: targetVariant.id,
            qtyOnHand: { gt: 0 },
            ...(lotId ? { lotId } : {}),
          },
          include: { lot: { select: { expiresAt: true } } },
          orderBy: [{ qtyOnHand: "desc" }],
        });

        if (candidateBalances.length > 0) {
          candidateBalances.sort((a, b) => {
            const expA = a.lot?.expiresAt ? a.lot.expiresAt.getTime() : Number.MAX_SAFE_INTEGER;
            const expB = b.lot?.expiresAt ? b.lot.expiresAt.getTime() : Number.MAX_SAFE_INTEGER;
            if (expA !== expB) return expA - expB;
            return Number(b.qtyOnHand) - Number(a.qtyOnHand);
          });
          warehouseId = candidateBalances[0].warehouseId;
          locationId = candidateBalances[0].locationId;
          if (!lotId && candidateBalances[0].lotId) {
            lotId = candidateBalances[0].lotId;
          }
        }
      }

      const movementType: MovementType =
        input.direction === "ADD" ? "INBOUND" : "OUTBOUND";
      const reasonCode: ReasonCode =
        input.reasonCode ?? (input.direction === "ADD" ? "PURCHASE" : "SALE");

      return recordMovementInTx(tx, tenantId, actorUserId, {
        movementType,
        reasonCode,
        warehouseId,
        locationId,
        variantId: targetVariant.id,
        quantity: input.quantity,
        unitCost: input.unitCost ?? Number(targetVariant.unitCost ?? product.unitCost),
        note: input.note,
        lotId,
        lot:
          !lotId && input.lotNumber?.trim()
            ? {
                lotNumber: input.lotNumber.trim(),
                expiresAt: input.expiresAt ?? null,
              }
            : null,
      });
    });
  }

  async recordTransfer(
    tenantId: string,
    actorUserId: string,
    input: RecordTransferInput
  ): Promise<StockMovementDTO[]> {
    if (
      input.fromWarehouseId === input.toWarehouseId &&
      input.fromLocationId === input.toLocationId
    ) {
      throw new InventoryDomainError(
        "La ubicación origen y destino deben ser diferentes.",
        "SAME_LOCATION"
      );
    }

    const qQty = roundQty(Number(input.quantity));
    if (!Number.isFinite(qQty) || qQty <= 0) {
      throw new InventoryDomainError("La cantidad debe ser mayor a cero.", "INVALID_QUANTITY");
    }

    return withTenant(tenantId, async (tx) => {
      const cleanIdem = input.idempotencyKey?.trim() || null;
      if (cleanIdem) {
        const [existingOut, existingIn] = await Promise.all([
          tx.stockMovement.findFirst({
            where: { tenantId, idempotencyKey: `${cleanIdem}:OUT` },
            include: { lot: { select: { lotNumber: true, expiresAt: true } } },
          }),
          tx.stockMovement.findFirst({
            where: { tenantId, idempotencyKey: `${cleanIdem}:IN` },
            include: { lot: { select: { lotNumber: true, expiresAt: true } } },
          }),
        ]);
        if (existingOut && existingIn) {
          return [mapMovement(existingOut), mapMovement(existingIn)];
        }
      }

      const [fromWh, toWh, fromLoc, toLoc] = await Promise.all([
        tx.warehouse.findFirst({ where: { id: input.fromWarehouseId, tenantId } }),
        tx.warehouse.findFirst({ where: { id: input.toWarehouseId, tenantId } }),
        tx.storageLocation.findFirst({
          where: { id: input.fromLocationId, warehouseId: input.fromWarehouseId, tenantId },
        }),
        tx.storageLocation.findFirst({
          where: { id: input.toLocationId, warehouseId: input.toWarehouseId, tenantId },
        }),
      ]);

      if (!fromWh || !toWh) {
        throw new InventoryDomainError("Bodega origen o destino no encontrada.", "NOT_FOUND");
      }
      if (!fromLoc || !toLoc) {
        throw new InventoryDomainError("Ubicación origen o destino no encontrada.", "NOT_FOUND");
      }

      const lotId = input.lotId ?? null;
      const lotKey = lotId ?? "";
      const orderedKeys = sortLockKeys([
        {
          warehouseId: input.fromWarehouseId,
          locationId: input.fromLocationId,
          variantId: input.variantId,
          lotKey,
        },
        {
          warehouseId: input.toWarehouseId,
          locationId: input.toLocationId,
          variantId: input.variantId,
          lotKey,
        },
      ]);

      const locked = new Map<string, Awaited<ReturnType<typeof ensureAndLockBalanceInTx>>>();
      for (const key of orderedKeys) {
        const bal = await ensureAndLockBalanceInTx(tx, {
          tenantId,
          warehouseId: key.warehouseId,
          locationId: key.locationId,
          variantId: key.variantId,
          lotId,
        });
        locked.set(`${key.warehouseId}|${key.locationId}`, bal);
      }

      const srcBal = locked.get(`${input.fromWarehouseId}|${input.fromLocationId}`)!;
      const dstBal = locked.get(`${input.toWarehouseId}|${input.toLocationId}`)!;

      const outTransition = validateStockTransition(
        Number(srcBal.qtyOnHand),
        Number(srcBal.qtyReserved),
        -qQty,
        fromWh.allowNegativeStock
      );
      await tx.stockBalance.update({
        where: { id: srcBal.id },
        data: { qtyOnHand: outTransition.newOnHand },
      });

      const transferCost = roundMoney(Number(srcBal.avgUnitCost));
      const cppDst = calculateWeightedAverageCost(
        Number(dstBal.qtyOnHand),
        Number(dstBal.avgUnitCost),
        qQty,
        transferCost
      );
      await tx.stockBalance.update({
        where: { id: dstBal.id },
        data: {
          qtyOnHand: cppDst.newQtyOnHand,
          avgUnitCost: cppDst.newAvgUnitCost,
        },
      });

      const transferGroupId = `trf_${randomUUID().replace(/-/g, "").slice(0, 18)}`;
      const totalCost = roundMoney(qQty * transferCost);

      const movOut = await tx.stockMovement.create({
        data: {
          tenantId,
          movementNumber: newMovementNumber(),
          movementType: "TRANSFER_OUT",
          reasonCode: "INTERNAL_TRANSFER",
          warehouseId: input.fromWarehouseId,
          locationId: input.fromLocationId,
          variantId: input.variantId,
          lotId,
          quantityDelta: -qQty,
          balanceAfter: outTransition.newOnHand,
          unitCost: transferCost,
          totalCost,
          referenceType: "TRANSFER_GROUP",
          referenceId: transferGroupId,
          transferGroupId,
          note: input.note?.trim() || null,
          actorUserId,
          idempotencyKey: cleanIdem ? `${cleanIdem}:OUT` : null,
        },
        include: { lot: { select: { lotNumber: true, expiresAt: true } } },
      });

      const movIn = await tx.stockMovement.create({
        data: {
          tenantId,
          movementNumber: newMovementNumber(),
          movementType: "TRANSFER_IN",
          reasonCode: "INTERNAL_TRANSFER",
          warehouseId: input.toWarehouseId,
          locationId: input.toLocationId,
          variantId: input.variantId,
          lotId,
          quantityDelta: qQty,
          balanceAfter: cppDst.newQtyOnHand,
          unitCost: transferCost,
          totalCost,
          referenceType: "TRANSFER_GROUP",
          referenceId: transferGroupId,
          transferGroupId,
          note: input.note?.trim() || null,
          actorUserId,
          idempotencyKey: cleanIdem ? `${cleanIdem}:IN` : null,
        },
        include: { lot: { select: { lotNumber: true, expiresAt: true } } },
      });

      await syncProductStockProjectionInTx(tx, tenantId, [input.variantId]);
      return [mapMovement(movOut), mapMovement(movIn)];
    });
  }

  async listCountSessions(tenantId: string): Promise<CountSessionDTO[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx.inventoryCountSession.findMany({
        where: { tenantId },
        include: {
          lines: { include: { lot: { select: { lotNumber: true } } } },
        },
        orderBy: [{ createdAt: "desc" }],
      });
      return rows.map(mapCountSession);
    });
  }

  async createCountSession(
    tenantId: string,
    actorUserId: string,
    input: { warehouseId: string; title: string; blindCount: boolean; locationIds?: string[] }
  ): Promise<CountSessionDTO> {
    const cleanTitle = input.title.trim();
    if (cleanTitle.length < 2) {
      throw new InventoryDomainError("El título del conteo debe tener al menos 2 caracteres.");
    }

    return withTenant(tenantId, async (tx) => {
      const wh = await tx.warehouse.findFirst({
        where: { id: input.warehouseId, tenantId },
        select: { id: true },
      });
      if (!wh) {
        throw new InventoryDomainError("Bodega no encontrada.", "NOT_FOUND");
      }

      const balances = await tx.stockBalance.findMany({
        where: {
          tenantId,
          warehouseId: input.warehouseId,
          ...(input.locationIds && input.locationIds.length > 0
            ? { locationId: { in: input.locationIds } }
            : {}),
        },
      });

      const created = await tx.inventoryCountSession.create({
        data: {
          tenantId,
          warehouseId: input.warehouseId,
          title: cleanTitle,
          status: "OPEN",
          blindCount: input.blindCount,
          createdByUserId: actorUserId,
          lines: {
            create: balances.map((b) => ({
              tenantId,
              locationId: b.locationId,
              variantId: b.variantId,
              lotId: b.lotId,
              lotKey: b.lotKey,
              expectedQty: b.qtyOnHand,
            })),
          },
        },
        include: {
          lines: { include: { lot: { select: { lotNumber: true } } } },
        },
      });

      return mapCountSession(created);
    });
  }

  async saveCountLines(
    tenantId: string,
    sessionId: string,
    lines: Array<{
      locationId: string;
      variantId: string;
      lotId?: string | null;
      countedQty: number;
    }>
  ): Promise<CountSessionDTO> {
    return withTenant(tenantId, async (tx) => {
      const cs = await tx.inventoryCountSession.findFirst({
        where: { id: sessionId, tenantId },
        include: { lines: true },
      });
      if (!cs) {
        throw new InventoryDomainError("Sesión de conteo no encontrada.", "NOT_FOUND");
      }
      if (cs.status !== "OPEN") {
        throw new InventoryDomainError(
          "Solo se pueden editar conteos abiertos.",
          "SESSION_CLOSED"
        );
      }

      const byKey = new Map(
        cs.lines.map((l) => [`${l.locationId}|${l.variantId}|${l.lotKey}`, l])
      );

      for (const entry of lines) {
        const counted = roundQty(Number(entry.countedQty));
        if (!Number.isFinite(counted) || counted < 0) {
          throw new InventoryDomainError("La cantidad contada no puede ser negativa.");
        }
        const lotKey = entry.lotId ?? "";
        const existing = byKey.get(`${entry.locationId}|${entry.variantId}|${lotKey}`);
        if (existing) {
          await tx.inventoryCountLine.update({
            where: { id: existing.id },
            data: {
              countedQty: counted,
              varianceQty: roundQty(counted - Number(existing.expectedQty)),
            },
          });
        } else {
          await tx.inventoryCountLine.create({
            data: {
              tenantId,
              sessionId: cs.id,
              locationId: entry.locationId,
              variantId: entry.variantId,
              lotId: entry.lotId ?? null,
              lotKey,
              expectedQty: 0,
              countedQty: counted,
              varianceQty: counted,
            },
          });
        }
      }

      const refreshed = await tx.inventoryCountSession.findUniqueOrThrow({
        where: { id: cs.id },
        include: {
          lines: { include: { lot: { select: { lotNumber: true } } } },
        },
      });
      return mapCountSession(refreshed);
    });
  }

  async reconcileCountSession(
    tenantId: string,
    actorUserId: string,
    sessionId: string
  ): Promise<CountSessionDTO> {
    return withTenant(tenantId, async (tx) => {
      const cs = await tx.inventoryCountSession.findFirst({
        where: { id: sessionId, tenantId },
        include: { lines: true },
      });
      if (!cs) {
        throw new InventoryDomainError("Sesión de conteo no encontrada.", "NOT_FOUND");
      }
      if (cs.status !== "OPEN") {
        throw new InventoryDomainError("Este conteo ya fue cerrado.", "SESSION_CLOSED");
      }

      for (const line of cs.lines) {
        if (line.countedQty === null || line.countedQty === undefined || line.reconciled) {
          continue;
        }
        const variance = roundQty(Number(line.countedQty) - Number(line.expectedQty));
        if (variance !== 0) {
          await recordMovementInTx(tx, tenantId, actorUserId, {
            movementType: variance > 0 ? "ADJUSTMENT_IN" : "ADJUSTMENT_OUT",
            reasonCode: "CYCLE_COUNT",
            warehouseId: cs.warehouseId,
            locationId: line.locationId,
            variantId: line.variantId,
            lotId: line.lotId,
            quantity: Math.abs(variance),
            note: `Ajuste por conteo físico: ${cs.title}`,
            referenceType: "COUNT_SESSION",
            referenceId: cs.id,
            idempotencyKey: `cnt:${cs.id}:${line.id}`,
          });
        }
        await tx.inventoryCountLine.update({
          where: { id: line.id },
          data: {
            varianceQty: variance,
            reconciled: true,
          },
        });
      }

      const closed = await tx.inventoryCountSession.update({
        where: { id: cs.id },
        data: {
          status: "RECONCILED",
          closedAt: new Date(),
        },
        include: {
          lines: { include: { lot: { select: { lotNumber: true } } } },
        },
      });
      return mapCountSession(closed);
    });
  }

  async getAlertRule(tenantId: string): Promise<InventoryAlertRuleDTO> {
    return withTenant(tenantId, (tx) => ensureAlertRuleInTx(tx, tenantId));
  }

  async updateAlertRule(
    tenantId: string,
    input: UpdateAlertRuleInput
  ): Promise<InventoryAlertRuleDTO> {
    const defaultMinStock = roundQty(Math.max(0, Number(input.defaultMinStock) || 0));
    const expiryWarningDays = Math.max(1, Math.min(365, Math.round(input.expiryWarningDays || 30)));
    const expiryCriticalDays = Math.max(
      0,
      Math.min(expiryWarningDays, Math.round(input.expiryCriticalDays || 7))
    );

    return withTenant(tenantId, async (tx) => {
      const saved = await tx.inventoryAlertRule.upsert({
        where: { tenantId },
        update: {
          lowStockEnabled: Boolean(input.lowStockEnabled),
          defaultMinStock,
          expiryAlertEnabled: Boolean(input.expiryAlertEnabled),
          expiryWarningDays,
          expiryCriticalDays,
        },
        create: {
          tenantId,
          lowStockEnabled: Boolean(input.lowStockEnabled),
          defaultMinStock,
          expiryAlertEnabled: Boolean(input.expiryAlertEnabled),
          expiryWarningDays,
          expiryCriticalDays,
        },
      });
      return mapAlertRule(saved);
    });
  }
}

export const prismaInventoryRepository = new PrismaInventoryRepository();
