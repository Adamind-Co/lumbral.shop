-- Phase 4 Migration: Native Next.js/Prisma Inventory Engine, Lots & Expiry Alerts
-- Strict Multi-Tenant PostgreSQL RLS (private tenant access only)

BEGIN;

-- 1. Add trackLots toggle to Product
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "trackLots" BOOLEAN NOT NULL DEFAULT false;

-- 2. Create Warehouse
CREATE TABLE IF NOT EXISTS "Warehouse" (
  "id" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "tenantId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "address" TEXT,
  "isDefault" BOOLEAN NOT NULL DEFAULT false,
  "allowNegativeStock" BOOLEAN NOT NULL DEFAULT false,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "Warehouse_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "Warehouse" DROP CONSTRAINT IF EXISTS "Warehouse_tenantId_fkey";
ALTER TABLE "Warehouse" ADD CONSTRAINT "Warehouse_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE UNIQUE INDEX IF NOT EXISTS "Warehouse_tenantId_code_key" ON "Warehouse"("tenantId", "code");
CREATE INDEX IF NOT EXISTS "Warehouse_tenantId_isActive_idx" ON "Warehouse"("tenantId", "isActive");

-- 3. Create StorageLocation
CREATE TABLE IF NOT EXISTS "StorageLocation" (
  "id" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "tenantId" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "parentId" TEXT,
  "code" TEXT NOT NULL,
  "barcodeValue" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "locationType" TEXT NOT NULL DEFAULT 'STORAGE',
  "isPickable" BOOLEAN NOT NULL DEFAULT true,
  "isReceivable" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "printedAt" TIMESTAMP(3),
  CONSTRAINT "StorageLocation_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "StorageLocation" DROP CONSTRAINT IF EXISTS "StorageLocation_tenantId_fkey";
ALTER TABLE "StorageLocation" ADD CONSTRAINT "StorageLocation_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StorageLocation" DROP CONSTRAINT IF EXISTS "StorageLocation_warehouseId_fkey";
ALTER TABLE "StorageLocation" ADD CONSTRAINT "StorageLocation_warehouseId_fkey"
  FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StorageLocation" DROP CONSTRAINT IF EXISTS "StorageLocation_parentId_fkey";
ALTER TABLE "StorageLocation" ADD CONSTRAINT "StorageLocation_parentId_fkey"
  FOREIGN KEY ("parentId") REFERENCES "StorageLocation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE UNIQUE INDEX IF NOT EXISTS "StorageLocation_tenantId_warehouseId_code_key" ON "StorageLocation"("tenantId", "warehouseId", "code");
CREATE INDEX IF NOT EXISTS "StorageLocation_tenantId_warehouseId_isActive_idx" ON "StorageLocation"("tenantId", "warehouseId", "isActive");
CREATE INDEX IF NOT EXISTS "StorageLocation_tenantId_barcodeValue_idx" ON "StorageLocation"("tenantId", "barcodeValue");

-- 4. Create InventoryLot
CREATE TABLE IF NOT EXISTS "InventoryLot" (
  "id" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "tenantId" TEXT NOT NULL,
  "variantId" TEXT NOT NULL,
  "lotNumber" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3),
  "manufacturedAt" TIMESTAMP(3),
  "notes" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "InventoryLot_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "InventoryLot" DROP CONSTRAINT IF EXISTS "InventoryLot_tenantId_fkey";
ALTER TABLE "InventoryLot" ADD CONSTRAINT "InventoryLot_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InventoryLot" DROP CONSTRAINT IF EXISTS "InventoryLot_variantId_fkey";
ALTER TABLE "InventoryLot" ADD CONSTRAINT "InventoryLot_variantId_fkey"
  FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE UNIQUE INDEX IF NOT EXISTS "InventoryLot_tenantId_variantId_lotNumber_key" ON "InventoryLot"("tenantId", "variantId", "lotNumber");
CREATE INDEX IF NOT EXISTS "InventoryLot_tenantId_expiresAt_idx" ON "InventoryLot"("tenantId", "expiresAt");
CREATE INDEX IF NOT EXISTS "InventoryLot_tenantId_variantId_isActive_idx" ON "InventoryLot"("tenantId", "variantId", "isActive");

-- 5. Create StockBalance
CREATE TABLE IF NOT EXISTS "StockBalance" (
  "id" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "tenantId" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "locationId" TEXT NOT NULL,
  "variantId" TEXT NOT NULL,
  "lotId" TEXT,
  "lotKey" TEXT NOT NULL DEFAULT '',
  "qtyOnHand" DECIMAL(14, 4) NOT NULL DEFAULT 0,
  "qtyReserved" DECIMAL(14, 4) NOT NULL DEFAULT 0,
  "avgUnitCost" DECIMAL(14, 2) NOT NULL DEFAULT 0,
  CONSTRAINT "StockBalance_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "StockBalance" DROP CONSTRAINT IF EXISTS "StockBalance_tenantId_fkey";
ALTER TABLE "StockBalance" ADD CONSTRAINT "StockBalance_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StockBalance" DROP CONSTRAINT IF EXISTS "StockBalance_warehouseId_fkey";
ALTER TABLE "StockBalance" ADD CONSTRAINT "StockBalance_warehouseId_fkey"
  FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StockBalance" DROP CONSTRAINT IF EXISTS "StockBalance_locationId_fkey";
ALTER TABLE "StockBalance" ADD CONSTRAINT "StockBalance_locationId_fkey"
  FOREIGN KEY ("locationId") REFERENCES "StorageLocation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StockBalance" DROP CONSTRAINT IF EXISTS "StockBalance_variantId_fkey";
ALTER TABLE "StockBalance" ADD CONSTRAINT "StockBalance_variantId_fkey"
  FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StockBalance" DROP CONSTRAINT IF EXISTS "StockBalance_lotId_fkey";
ALTER TABLE "StockBalance" ADD CONSTRAINT "StockBalance_lotId_fkey"
  FOREIGN KEY ("lotId") REFERENCES "InventoryLot"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE UNIQUE INDEX IF NOT EXISTS "StockBalance_tenantId_warehouseId_locationId_variantId_lotKey_key"
  ON "StockBalance"("tenantId", "warehouseId", "locationId", "variantId", "lotKey");
CREATE INDEX IF NOT EXISTS "StockBalance_tenantId_variantId_idx" ON "StockBalance"("tenantId", "variantId");
CREATE INDEX IF NOT EXISTS "StockBalance_tenantId_lotId_idx" ON "StockBalance"("tenantId", "lotId");

-- 6. Create StockMovement
CREATE TABLE IF NOT EXISTS "StockMovement" (
  "id" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "tenantId" TEXT NOT NULL,
  "movementNumber" TEXT NOT NULL,
  "movementType" TEXT NOT NULL,
  "reasonCode" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "locationId" TEXT NOT NULL,
  "variantId" TEXT NOT NULL,
  "lotId" TEXT,
  "quantityDelta" DECIMAL(14, 4) NOT NULL,
  "balanceAfter" DECIMAL(14, 4) NOT NULL,
  "unitCost" DECIMAL(14, 2) NOT NULL DEFAULT 0,
  "totalCost" DECIMAL(14, 2) NOT NULL DEFAULT 0,
  "referenceType" TEXT,
  "referenceId" TEXT,
  "transferGroupId" TEXT,
  "note" TEXT,
  "actorUserId" TEXT,
  "idempotencyKey" TEXT,
  CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "StockMovement" DROP CONSTRAINT IF EXISTS "StockMovement_tenantId_fkey";
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StockMovement" DROP CONSTRAINT IF EXISTS "StockMovement_warehouseId_fkey";
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_warehouseId_fkey"
  FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StockMovement" DROP CONSTRAINT IF EXISTS "StockMovement_locationId_fkey";
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_locationId_fkey"
  FOREIGN KEY ("locationId") REFERENCES "StorageLocation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StockMovement" DROP CONSTRAINT IF EXISTS "StockMovement_variantId_fkey";
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_variantId_fkey"
  FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StockMovement" DROP CONSTRAINT IF EXISTS "StockMovement_lotId_fkey";
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_lotId_fkey"
  FOREIGN KEY ("lotId") REFERENCES "InventoryLot"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE UNIQUE INDEX IF NOT EXISTS "StockMovement_tenantId_movementNumber_key" ON "StockMovement"("tenantId", "movementNumber");
CREATE UNIQUE INDEX IF NOT EXISTS "StockMovement_tenantId_idempotencyKey_key" ON "StockMovement"("tenantId", "idempotencyKey");
CREATE INDEX IF NOT EXISTS "StockMovement_tenantId_createdAt_idx" ON "StockMovement"("tenantId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "StockMovement_tenantId_variantId_createdAt_idx" ON "StockMovement"("tenantId", "variantId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "StockMovement_tenantId_transferGroupId_idx" ON "StockMovement"("tenantId", "transferGroupId");

-- 7. Create InventoryCountSession & InventoryCountLine
CREATE TABLE IF NOT EXISTS "InventoryCountSession" (
  "id" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "tenantId" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "blindCount" BOOLEAN NOT NULL DEFAULT true,
  "createdByUserId" TEXT,
  "closedAt" TIMESTAMP(3),
  CONSTRAINT "InventoryCountSession_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "InventoryCountSession" DROP CONSTRAINT IF EXISTS "InventoryCountSession_tenantId_fkey";
ALTER TABLE "InventoryCountSession" ADD CONSTRAINT "InventoryCountSession_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InventoryCountSession" DROP CONSTRAINT IF EXISTS "InventoryCountSession_warehouseId_fkey";
ALTER TABLE "InventoryCountSession" ADD CONSTRAINT "InventoryCountSession_warehouseId_fkey"
  FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX IF NOT EXISTS "InventoryCountSession_tenantId_status_createdAt_idx"
  ON "InventoryCountSession"("tenantId", "status", "createdAt" DESC);

CREATE TABLE IF NOT EXISTS "InventoryCountLine" (
  "id" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "tenantId" TEXT NOT NULL,
  "sessionId" TEXT NOT NULL,
  "locationId" TEXT NOT NULL,
  "variantId" TEXT NOT NULL,
  "lotId" TEXT,
  "lotKey" TEXT NOT NULL DEFAULT '',
  "expectedQty" DECIMAL(14, 4) NOT NULL,
  "countedQty" DECIMAL(14, 4),
  "varianceQty" DECIMAL(14, 4),
  "reconciled" BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT "InventoryCountLine_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "InventoryCountLine" DROP CONSTRAINT IF EXISTS "InventoryCountLine_sessionId_fkey";
ALTER TABLE "InventoryCountLine" ADD CONSTRAINT "InventoryCountLine_sessionId_fkey"
  FOREIGN KEY ("sessionId") REFERENCES "InventoryCountSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InventoryCountLine" DROP CONSTRAINT IF EXISTS "InventoryCountLine_locationId_fkey";
ALTER TABLE "InventoryCountLine" ADD CONSTRAINT "InventoryCountLine_locationId_fkey"
  FOREIGN KEY ("locationId") REFERENCES "StorageLocation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InventoryCountLine" DROP CONSTRAINT IF EXISTS "InventoryCountLine_variantId_fkey";
ALTER TABLE "InventoryCountLine" ADD CONSTRAINT "InventoryCountLine_variantId_fkey"
  FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InventoryCountLine" DROP CONSTRAINT IF EXISTS "InventoryCountLine_lotId_fkey";
ALTER TABLE "InventoryCountLine" ADD CONSTRAINT "InventoryCountLine_lotId_fkey"
  FOREIGN KEY ("lotId") REFERENCES "InventoryLot"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE UNIQUE INDEX IF NOT EXISTS "InventoryCountLine_sessionId_locationId_variantId_lotKey_key"
  ON "InventoryCountLine"("sessionId", "locationId", "variantId", "lotKey");
CREATE INDEX IF NOT EXISTS "InventoryCountLine_tenantId_sessionId_idx" ON "InventoryCountLine"("tenantId", "sessionId");

-- 8. Create InventoryAlertRule
CREATE TABLE IF NOT EXISTS "InventoryAlertRule" (
  "id" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "tenantId" TEXT NOT NULL,
  "lowStockEnabled" BOOLEAN NOT NULL DEFAULT true,
  "defaultMinStock" DECIMAL(14, 4) NOT NULL DEFAULT 5,
  "expiryAlertEnabled" BOOLEAN NOT NULL DEFAULT true,
  "expiryWarningDays" INTEGER NOT NULL DEFAULT 30,
  "expiryCriticalDays" INTEGER NOT NULL DEFAULT 7,
  CONSTRAINT "InventoryAlertRule_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "InventoryAlertRule" DROP CONSTRAINT IF EXISTS "InventoryAlertRule_tenantId_fkey";
ALTER TABLE "InventoryAlertRule" ADD CONSTRAINT "InventoryAlertRule_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE UNIQUE INDEX IF NOT EXISTS "InventoryAlertRule_tenantId_key" ON "InventoryAlertRule"("tenantId");

-- 9. Create OutboxEvent
CREATE TABLE IF NOT EXISTS "OutboxEvent" (
  "id" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "tenantId" TEXT NOT NULL,
  "aggregateType" TEXT NOT NULL,
  "aggregateId" TEXT NOT NULL,
  "eventType" TEXT NOT NULL,
  "payloadJson" JSONB NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "OutboxEvent_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "OutboxEvent" DROP CONSTRAINT IF EXISTS "OutboxEvent_tenantId_fkey";
ALTER TABLE "OutboxEvent" ADD CONSTRAINT "OutboxEvent_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE INDEX IF NOT EXISTS "OutboxEvent_status_createdAt_idx" ON "OutboxEvent"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "OutboxEvent_tenantId_createdAt_idx" ON "OutboxEvent"("tenantId", "createdAt");

-- 10. Grant DML privileges to app_user
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
      "Warehouse",
      "StorageLocation",
      "InventoryLot",
      "StockBalance",
      "StockMovement",
      "InventoryCountSession",
      "InventoryCountLine",
      "InventoryAlertRule",
      "OutboxEvent"
    TO app_user;
  END IF;
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE NOTICE 'Skipping app_user inventory grant updates due to managed DB privileges.';
END $$;

-- 11. Strict Private Tenant RLS on all 9 inventory tables (NO public storefront read)
DO $$
DECLARE
  tbl text;
  inventory_tables text[] := ARRAY[
    'Warehouse',
    'StorageLocation',
    'InventoryLot',
    'StockBalance',
    'StockMovement',
    'InventoryCountSession',
    'InventoryCountLine',
    'InventoryAlertRule',
    'OutboxEvent'
  ];
BEGIN
  FOREACH tbl IN ARRAY inventory_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "inv_select_policy" ON %I;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "inv_insert_policy" ON %I;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "inv_update_policy" ON %I;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "inv_delete_policy" ON %I;', tbl);

    EXECUTE format(
      'CREATE POLICY "inv_select_policy" ON %I FOR SELECT USING ("tenantId" = app_current_tenant_id() OR app_is_platform_admin());',
      tbl
    );
    EXECUTE format(
      'CREATE POLICY "inv_insert_policy" ON %I FOR INSERT WITH CHECK ("tenantId" = app_current_tenant_id() OR app_is_platform_admin());',
      tbl
    );
    EXECUTE format(
      'CREATE POLICY "inv_update_policy" ON %I FOR UPDATE USING ("tenantId" = app_current_tenant_id() OR app_is_platform_admin()) WITH CHECK ("tenantId" = app_current_tenant_id() OR app_is_platform_admin());',
      tbl
    );
    EXECUTE format(
      'CREATE POLICY "inv_delete_policy" ON %I FOR DELETE USING ("tenantId" = app_current_tenant_id() OR app_is_platform_admin());',
      tbl
    );
  END LOOP;
END $$;

COMMIT;
