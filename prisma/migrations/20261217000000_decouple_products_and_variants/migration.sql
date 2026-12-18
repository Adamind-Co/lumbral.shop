-- Phase 1 Migration: Decouple Product Master (PIM), ProductVariant & CatalogItem
-- Lossless Expand -> Backfill -> Enforce + PostgreSQL RLS Hardening

BEGIN;

-- 1. Expand "Product" with direct tenantId + ERP/PIM columns and make categoryId nullable
ALTER TABLE "Product" ALTER COLUMN "categoryId" DROP NOT NULL;
ALTER TABLE "Product" ALTER COLUMN "price" SET DEFAULT 0;

ALTER TABLE "Product" DROP CONSTRAINT IF EXISTS "Product_categoryId_fkey";
ALTER TABLE "Product" ADD CONSTRAINT "Product_categoryId_fkey"
  FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Product"
  ADD COLUMN IF NOT EXISTS "tenantId" TEXT,
  ADD COLUMN IF NOT EXISTS "internalCode" TEXT,
  ADD COLUMN IF NOT EXISTS "barcode" TEXT,
  ADD COLUMN IF NOT EXISTS "shortDescription" TEXT,
  ADD COLUMN IF NOT EXISTS "brand" TEXT,
  ADD COLUMN IF NOT EXISTS "productType" TEXT NOT NULL DEFAULT 'GOOD',
  ADD COLUMN IF NOT EXISTS "unitOfMeasure" TEXT NOT NULL DEFAULT 'UND',
  ADD COLUMN IF NOT EXISTS "trackInventory" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "unitCost" DECIMAL(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "basePrice" DECIMAL(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "taxRate" DECIMAL(5, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "minStockAlert" DECIMAL(14, 4),
  ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3);

-- 2. Backfill tenantId, internalCode, and basePrice for existing products
UPDATE "Product" p
SET "tenantId" = c."tenantId"
FROM "Category" cat
JOIN "Catalog" c ON c."id" = cat."catalogId"
WHERE p."categoryId" = cat."id"
  AND p."tenantId" IS NULL;

WITH ranked_products AS (
  SELECT
    p."id",
    ROW_NUMBER() OVER (PARTITION BY p."tenantId" ORDER BY p."createdAt" ASC, p."id" ASC) AS rn
  FROM "Product" p
  WHERE p."internalCode" IS NULL
)
UPDATE "Product" p
SET "internalCode" = 'PRD-' || LPAD(rp.rn::text, 4, '0')
FROM ranked_products rp
WHERE p."id" = rp."id";

UPDATE "Product"
SET "basePrice" = ROUND(GREATEST(COALESCE("price", 0), 0)::numeric, 2)
WHERE "basePrice" = 0 AND COALESCE("price", 0) > 0;

-- 3. Enforce NOT NULL + FKs + Indexes on "Product"
ALTER TABLE "Product" ALTER COLUMN "tenantId" SET NOT NULL;
ALTER TABLE "Product" ALTER COLUMN "internalCode" SET NOT NULL;

ALTER TABLE "Product" DROP CONSTRAINT IF EXISTS "Product_tenantId_fkey";
ALTER TABLE "Product" ADD CONSTRAINT "Product_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE UNIQUE INDEX IF NOT EXISTS "Product_tenantId_internalCode_key" ON "Product"("tenantId", "internalCode");
CREATE INDEX IF NOT EXISTS "Product_tenantId_status_deletedAt_idx" ON "Product"("tenantId", "status", "deletedAt");
CREATE INDEX IF NOT EXISTS "Product_tenantId_barcode_idx" ON "Product"("tenantId", "barcode");

-- 4. Create "ProductVariant"
CREATE TABLE IF NOT EXISTS "ProductVariant" (
  "id" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "tenantId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "sku" TEXT NOT NULL,
  "barcode" TEXT,
  "title" TEXT NOT NULL DEFAULT 'Estándar',
  "attributesJson" JSONB,
  "unitCost" DECIMAL(14, 2),
  "price" DECIMAL(14, 2),
  "isDefault" BOOLEAN NOT NULL DEFAULT false,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "ProductVariant_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "ProductVariant" DROP CONSTRAINT IF EXISTS "ProductVariant_tenantId_fkey";
ALTER TABLE "ProductVariant" ADD CONSTRAINT "ProductVariant_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ProductVariant" DROP CONSTRAINT IF EXISTS "ProductVariant_productId_fkey";
ALTER TABLE "ProductVariant" ADD CONSTRAINT "ProductVariant_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE UNIQUE INDEX IF NOT EXISTS "ProductVariant_tenantId_sku_key" ON "ProductVariant"("tenantId", "sku");
CREATE INDEX IF NOT EXISTS "ProductVariant_productId_isActive_idx" ON "ProductVariant"("productId", "isActive");
CREATE INDEX IF NOT EXISTS "ProductVariant_tenantId_barcode_idx" ON "ProductVariant"("tenantId", "barcode");

-- 5. Create "CatalogItem"
CREATE TABLE IF NOT EXISTS "CatalogItem" (
  "id" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "tenantId" TEXT NOT NULL,
  "catalogId" TEXT NOT NULL,
  "categoryId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "slug" TEXT,
  "displayName" TEXT,
  "displayPrice" DECIMAL(14, 2),
  "compareAtPrice" DECIMAL(14, 2),
  "discountJson" JSONB,
  "stockPolicy" TEXT NOT NULL DEFAULT 'IGNORE',
  "isPublished" BOOLEAN NOT NULL DEFAULT true,
  "isAvailable" BOOLEAN NOT NULL DEFAULT true,
  "isHighlighted" BOOLEAN NOT NULL DEFAULT false,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "CatalogItem_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "CatalogItem" DROP CONSTRAINT IF EXISTS "CatalogItem_tenantId_fkey";
ALTER TABLE "CatalogItem" ADD CONSTRAINT "CatalogItem_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "CatalogItem" DROP CONSTRAINT IF EXISTS "CatalogItem_catalogId_fkey";
ALTER TABLE "CatalogItem" ADD CONSTRAINT "CatalogItem_catalogId_fkey"
  FOREIGN KEY ("catalogId") REFERENCES "Catalog"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "CatalogItem" DROP CONSTRAINT IF EXISTS "CatalogItem_categoryId_fkey";
ALTER TABLE "CatalogItem" ADD CONSTRAINT "CatalogItem_categoryId_fkey"
  FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "CatalogItem" DROP CONSTRAINT IF EXISTS "CatalogItem_productId_fkey";
ALTER TABLE "CatalogItem" ADD CONSTRAINT "CatalogItem_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE UNIQUE INDEX IF NOT EXISTS "CatalogItem_catalogId_productId_key" ON "CatalogItem"("catalogId", "productId");
CREATE INDEX IF NOT EXISTS "CatalogItem_tenantId_catalogId_idx" ON "CatalogItem"("tenantId", "catalogId");
CREATE INDEX IF NOT EXISTS "CatalogItem_categoryId_isPublished_isAvailable_sortOrder_idx" ON "CatalogItem"("categoryId", "isPublished", "isAvailable", "sortOrder");
CREATE INDEX IF NOT EXISTS "CatalogItem_catalogId_slug_idx" ON "CatalogItem"("catalogId", "slug");

-- 6. Backfill default ProductVariant per existing Product
INSERT INTO "ProductVariant" (
  "id",
  "createdAt",
  "updatedAt",
  "tenantId",
  "productId",
  "sku",
  "barcode",
  "title",
  "unitCost",
  "price",
  "isDefault",
  "isActive"
)
SELECT
  'var_' || substr(md5(p."id"), 1, 20),
  p."createdAt",
  CURRENT_TIMESTAMP,
  p."tenantId",
  p."id",
  p."internalCode",
  p."barcode",
  'Estándar',
  p."unitCost",
  p."basePrice",
  true,
  true
FROM "Product" p
WHERE NOT EXISTS (
  SELECT 1 FROM "ProductVariant" pv WHERE pv."productId" = p."id"
);

-- 7. Backfill CatalogItem for existing categorized Products
INSERT INTO "CatalogItem" (
  "id",
  "createdAt",
  "updatedAt",
  "tenantId",
  "catalogId",
  "categoryId",
  "productId",
  "slug",
  "displayPrice",
  "compareAtPrice",
  "discountJson",
  "stockPolicy",
  "isPublished",
  "isAvailable",
  "isHighlighted",
  "sortOrder"
)
SELECT
  'cit_' || substr(md5(cat."catalogId" || ':' || p."id"), 1, 20),
  p."createdAt",
  CURRENT_TIMESTAMP,
  p."tenantId",
  cat."catalogId",
  cat."id",
  p."id",
  p."slug",
  p."basePrice",
  CASE WHEN p."compareAtPrice" IS NOT NULL THEN ROUND(p."compareAtPrice"::numeric, 2) ELSE NULL END,
  p."discountJson",
  'IGNORE',
  true,
  p."isAvailable",
  p."isHighlighted",
  p."sortOrder"
FROM "Product" p
JOIN "Category" cat ON cat."id" = p."categoryId"
WHERE p."categoryId" IS NOT NULL
ON CONFLICT ("catalogId", "productId") DO NOTHING;

-- 8. Ensure app_user has DML permissions on new tables
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "ProductVariant", "CatalogItem" TO app_user;
  END IF;
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE NOTICE 'Skipping app_user grant updates due to managed DB privileges.';
END $$;

-- 9. Update RLS policies for Product, ProductVariant, CatalogItem, ProductOptionGroup, ProductOption
-- Product: direct tenantId check + public storefront read
ALTER TABLE "Product" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Product" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "product_select_policy" ON "Product";
DROP POLICY IF EXISTS "product_insert_policy" ON "Product";
DROP POLICY IF EXISTS "product_update_policy" ON "Product";
DROP POLICY IF EXISTS "product_delete_policy" ON "Product";

CREATE POLICY "product_select_policy" ON "Product"
  FOR SELECT
  USING ("tenantId" = app_current_tenant_id() OR app_is_platform_admin() OR app_is_public_storefront());

CREATE POLICY "product_insert_policy" ON "Product"
  FOR INSERT
  WITH CHECK ("tenantId" = app_current_tenant_id() OR app_is_platform_admin());

CREATE POLICY "product_update_policy" ON "Product"
  FOR UPDATE
  USING ("tenantId" = app_current_tenant_id() OR app_is_platform_admin())
  WITH CHECK ("tenantId" = app_current_tenant_id() OR app_is_platform_admin());

CREATE POLICY "product_delete_policy" ON "Product"
  FOR DELETE
  USING ("tenantId" = app_current_tenant_id() OR app_is_platform_admin());

-- ProductVariant: direct tenantId check + public storefront read
ALTER TABLE "ProductVariant" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ProductVariant" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pv_select_policy" ON "ProductVariant";
DROP POLICY IF EXISTS "pv_insert_policy" ON "ProductVariant";
DROP POLICY IF EXISTS "pv_update_policy" ON "ProductVariant";
DROP POLICY IF EXISTS "pv_delete_policy" ON "ProductVariant";

CREATE POLICY "pv_select_policy" ON "ProductVariant"
  FOR SELECT
  USING ("tenantId" = app_current_tenant_id() OR app_is_platform_admin() OR app_is_public_storefront());

CREATE POLICY "pv_insert_policy" ON "ProductVariant"
  FOR INSERT
  WITH CHECK ("tenantId" = app_current_tenant_id() OR app_is_platform_admin());

CREATE POLICY "pv_update_policy" ON "ProductVariant"
  FOR UPDATE
  USING ("tenantId" = app_current_tenant_id() OR app_is_platform_admin())
  WITH CHECK ("tenantId" = app_current_tenant_id() OR app_is_platform_admin());

CREATE POLICY "pv_delete_policy" ON "ProductVariant"
  FOR DELETE
  USING ("tenantId" = app_current_tenant_id() OR app_is_platform_admin());

-- CatalogItem: direct tenantId check + public storefront read
ALTER TABLE "CatalogItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CatalogItem" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "ci_select_policy" ON "CatalogItem";
DROP POLICY IF EXISTS "ci_insert_policy" ON "CatalogItem";
DROP POLICY IF EXISTS "ci_update_policy" ON "CatalogItem";
DROP POLICY IF EXISTS "ci_delete_policy" ON "CatalogItem";

CREATE POLICY "ci_select_policy" ON "CatalogItem"
  FOR SELECT
  USING ("tenantId" = app_current_tenant_id() OR app_is_platform_admin() OR app_is_public_storefront());

CREATE POLICY "ci_insert_policy" ON "CatalogItem"
  FOR INSERT
  WITH CHECK ("tenantId" = app_current_tenant_id() OR app_is_platform_admin());

CREATE POLICY "ci_update_policy" ON "CatalogItem"
  FOR UPDATE
  USING ("tenantId" = app_current_tenant_id() OR app_is_platform_admin())
  WITH CHECK ("tenantId" = app_current_tenant_id() OR app_is_platform_admin());

CREATE POLICY "ci_delete_policy" ON "CatalogItem"
  FOR DELETE
  USING ("tenantId" = app_current_tenant_id() OR app_is_platform_admin());

-- ProductOptionGroup: join Product.tenantId directly (supports uncategorized products)
DROP POLICY IF EXISTS "pog_select_policy" ON "ProductOptionGroup";
DROP POLICY IF EXISTS "pog_insert_policy" ON "ProductOptionGroup";
DROP POLICY IF EXISTS "pog_update_policy" ON "ProductOptionGroup";
DROP POLICY IF EXISTS "pog_delete_policy" ON "ProductOptionGroup";

CREATE POLICY "pog_select_policy" ON "ProductOptionGroup"
  FOR SELECT
  USING (
    app_is_platform_admin() OR app_is_public_storefront()
    OR EXISTS (
      SELECT 1 FROM "Product" p
      WHERE p."id" = "ProductOptionGroup"."productId" AND p."tenantId" = app_current_tenant_id()
    )
  );

CREATE POLICY "pog_insert_policy" ON "ProductOptionGroup"
  FOR INSERT
  WITH CHECK (
    app_is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM "Product" p
      WHERE p."id" = "ProductOptionGroup"."productId" AND p."tenantId" = app_current_tenant_id()
    )
  );

CREATE POLICY "pog_update_policy" ON "ProductOptionGroup"
  FOR UPDATE
  USING (
    app_is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM "Product" p
      WHERE p."id" = "ProductOptionGroup"."productId" AND p."tenantId" = app_current_tenant_id()
    )
  )
  WITH CHECK (
    app_is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM "Product" p
      WHERE p."id" = "ProductOptionGroup"."productId" AND p."tenantId" = app_current_tenant_id()
    )
  );

CREATE POLICY "pog_delete_policy" ON "ProductOptionGroup"
  FOR DELETE
  USING (
    app_is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM "Product" p
      WHERE p."id" = "ProductOptionGroup"."productId" AND p."tenantId" = app_current_tenant_id()
    )
  );

-- ProductOption: join ProductOptionGroup -> Product.tenantId
DROP POLICY IF EXISTS "po_select_policy" ON "ProductOption";
DROP POLICY IF EXISTS "po_insert_policy" ON "ProductOption";
DROP POLICY IF EXISTS "po_update_policy" ON "ProductOption";
DROP POLICY IF EXISTS "po_delete_policy" ON "ProductOption";

CREATE POLICY "po_select_policy" ON "ProductOption"
  FOR SELECT
  USING (
    app_is_platform_admin() OR app_is_public_storefront()
    OR EXISTS (
      SELECT 1 FROM "ProductOptionGroup" pg
      JOIN "Product" p ON p."id" = pg."productId"
      WHERE pg."id" = "ProductOption"."groupId" AND p."tenantId" = app_current_tenant_id()
    )
  );

CREATE POLICY "po_insert_policy" ON "ProductOption"
  FOR INSERT
  WITH CHECK (
    app_is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM "ProductOptionGroup" pg
      JOIN "Product" p ON p."id" = pg."productId"
      WHERE pg."id" = "ProductOption"."groupId" AND p."tenantId" = app_current_tenant_id()
    )
  );

CREATE POLICY "po_update_policy" ON "ProductOption"
  FOR UPDATE
  USING (
    app_is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM "ProductOptionGroup" pg
      JOIN "Product" p ON p."id" = pg."productId"
      WHERE pg."id" = "ProductOption"."groupId" AND p."tenantId" = app_current_tenant_id()
    )
  )
  WITH CHECK (
    app_is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM "ProductOptionGroup" pg
      JOIN "Product" p ON p."id" = pg."productId"
      WHERE pg."id" = "ProductOption"."groupId" AND p."tenantId" = app_current_tenant_id()
    )
  );

CREATE POLICY "po_delete_policy" ON "ProductOption"
  FOR DELETE
  USING (
    app_is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM "ProductOptionGroup" pg
      JOIN "Product" p ON p."id" = pg."productId"
      WHERE pg."id" = "ProductOption"."groupId" AND p."tenantId" = app_current_tenant_id()
    )
  );

COMMIT;
