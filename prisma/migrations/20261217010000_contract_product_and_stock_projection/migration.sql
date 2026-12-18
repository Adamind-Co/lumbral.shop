-- Phase 2 Contract Migration: Remove legacy coupled catalog columns from "Product"
-- and add CQRS materialized stock projection columns on "Product" and "ProductVariant".

BEGIN;

-- 1. Safety backfill: ensure any remaining Product with categoryId has a CatalogItem row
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

-- 2. Add materialized stock projection columns (CQRS read-model updated atomically by WMS)
ALTER TABLE "Product"
  ADD COLUMN IF NOT EXISTS "stockOnHand" DECIMAL(14, 4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "stockReserved" DECIMAL(14, 4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "stockAvailable" DECIMAL(14, 4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "stockSyncedAt" TIMESTAMP(3);

ALTER TABLE "ProductVariant"
  ADD COLUMN IF NOT EXISTS "stockOnHand" DECIMAL(14, 4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "stockReserved" DECIMAL(14, 4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "stockAvailable" DECIMAL(14, 4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "stockSyncedAt" TIMESTAMP(3);

-- 3. Drop legacy coupled catalog indexes, FK, and columns from "Product"
DROP INDEX IF EXISTS "Product_categoryId_isAvailable_sortOrder_idx";
DROP INDEX IF EXISTS "Product_categoryId_isHighlighted_idx";
DROP INDEX IF EXISTS "Product_categoryId_slug_idx";
ALTER TABLE "Product" DROP CONSTRAINT IF EXISTS "Product_categoryId_fkey";

ALTER TABLE "Product"
  DROP COLUMN IF EXISTS "categoryId",
  DROP COLUMN IF EXISTS "slug",
  DROP COLUMN IF EXISTS "price",
  DROP COLUMN IF EXISTS "compareAtPrice",
  DROP COLUMN IF EXISTS "discountJson",
  DROP COLUMN IF EXISTS "isAvailable",
  DROP COLUMN IF EXISTS "isHighlighted",
  DROP COLUMN IF EXISTS "sortOrder";

-- 4. Index stock availability for fast storefront/dashboard filtering
CREATE INDEX IF NOT EXISTS "Product_tenantId_stockAvailable_idx" ON "Product"("tenantId", "stockAvailable");

COMMIT;
