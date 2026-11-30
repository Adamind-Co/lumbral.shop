-- Idempotent migration for subcategories, product slugs, discounts, product details, and template preview assets

-- 1. Category hierarchy (2-level: category -> subcategory)
ALTER TABLE "Category" ADD COLUMN IF NOT EXISTS "parentId" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Category_parentId_fkey'
  ) THEN
    ALTER TABLE "Category"
      ADD CONSTRAINT "Category_parentId_fkey"
      FOREIGN KEY ("parentId") REFERENCES "Category"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "Category_menuId_parentId_isActive_sortOrder_idx"
  ON "Category"("menuId", "parentId", "isActive", "sortOrder");

-- 2. E-commerce product fields on MenuItem
ALTER TABLE "MenuItem" ADD COLUMN IF NOT EXISTS "slug" TEXT;
ALTER TABLE "MenuItem" ADD COLUMN IF NOT EXISTS "discountJson" JSONB;
ALTER TABLE "MenuItem" ADD COLUMN IF NOT EXISTS "detailsJson" JSONB;

CREATE INDEX IF NOT EXISTS "MenuItem_categoryId_slug_idx"
  ON "MenuItem"("categoryId", "slug");

-- 3. Template preview assets (superadmin customizable preview images)
CREATE TABLE IF NOT EXISTS "TemplateAsset" (
  "templateId" TEXT NOT NULL,
  "previewImageUrl" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TemplateAsset_pkey" PRIMARY KEY ("templateId")
);
