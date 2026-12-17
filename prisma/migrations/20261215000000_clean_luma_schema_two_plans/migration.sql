-- Luma Clean Schema Migration: Two Plans (DEMO / EMPRENDEDOR), User Blocking, Drop Legacy Restaurant-Fork Tables & Unused Columns
BEGIN;

-- 1. Add new columns before data migration
ALTER TABLE "Plan" ADD COLUMN IF NOT EXISTS "defaultDays" INTEGER NOT NULL DEFAULT 30;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "isBlocked" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "blockedAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "blockedReason" TEXT;

-- 2. Ensure canonical plans DEMO and EMPRENDEDOR exist
INSERT INTO "Plan" ("id", "createdAt", "updatedAt", "key", "label", "tag", "description", "priceMonthly", "defaultDays", "sortOrder", "isActive")
VALUES (
  'plan_luma_demo',
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP,
  'DEMO',
  'Demo',
  'DEMO',
  'Prueba gratuita por días configurables con acceso completo a Luma.',
  0,
  7,
  0,
  true
)
ON CONFLICT ("key") DO UPDATE SET
  "label" = COALESCE(NULLIF("Plan"."label", ''), 'Demo'),
  "priceMonthly" = 0,
  "defaultDays" = CASE WHEN "Plan"."defaultDays" <= 0 THEN 7 ELSE "Plan"."defaultDays" END,
  "sortOrder" = 0,
  "isActive" = true,
  "updatedAt" = CURRENT_TIMESTAMP;

INSERT INTO "Plan" ("id", "createdAt", "updatedAt", "key", "label", "tag", "description", "priceMonthly", "defaultDays", "sortOrder", "isActive")
VALUES (
  'plan_luma_emprendedor',
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP,
  'EMPRENDEDOR',
  'Plan Emprendedor',
  'EMPRENDEDOR',
  'Plan completo con catálogo ilimitado, diseño de tienda y pedidos por WhatsApp.',
  20000,
  30,
  1,
  true
)
ON CONFLICT ("key") DO UPDATE SET
  "label" = CASE WHEN "Plan"."label" IN ('', 'Lumbral Emprendedor', 'Emprendedor') THEN 'Plan Emprendedor' ELSE "Plan"."label" END,
  "priceMonthly" = CASE WHEN "Plan"."priceMonthly" <= 0 THEN 20000 ELSE "Plan"."priceMonthly" END,
  "defaultDays" = 30,
  "sortOrder" = 1,
  "isActive" = true,
  "updatedAt" = CURRENT_TIMESTAMP;

-- 3. Reassign any subscriptions pointing to legacy plans to EMPRENDEDOR, then delete legacy plans
UPDATE "Subscription"
SET "planId" = (SELECT "id" FROM "Plan" WHERE "key" = 'EMPRENDEDOR' LIMIT 1)
WHERE "planId" IN (SELECT "id" FROM "Plan" WHERE "key" NOT IN ('DEMO', 'EMPRENDEDOR'));

DELETE FROM "Plan" WHERE "key" NOT IN ('DEMO', 'EMPRENDEDOR');

-- 4. Backfill Subscription.currentPeriodEnd from trialEndsAt & normalize statuses
UPDATE "Subscription"
SET "currentPeriodEnd" = COALESCE("currentPeriodEnd", "trialEndsAt")
WHERE "currentPeriodEnd" IS NULL AND "trialEndsAt" IS NOT NULL;

UPDATE "Subscription"
SET "status" = CASE
  WHEN UPPER("status") IN ('PAST_DUE', 'CANCELLED', 'SUSPENDED') THEN 'SUSPENDED'
  WHEN UPPER("status") = 'TRIAL' THEN 'TRIAL'
  WHEN UPPER("status") = 'EXPIRED' THEN 'EXPIRED'
  ELSE 'ACTIVE'
END;

ALTER TABLE "Subscription" ALTER COLUMN "status" SET DEFAULT 'TRIAL';

-- 5. Normalize User roles to OWNER | SUPERADMIN
UPDATE "User"
SET "role" = CASE
  WHEN UPPER("role") = 'SUPERADMIN' THEN 'SUPERADMIN'
  ELSE 'OWNER'
END;

-- 6. Drop legacy restaurant-fork & override tables
DROP TABLE IF EXISTS "TenantFeatureOverride" CASCADE;
DROP TABLE IF EXISTS "OrderItem" CASCADE;
DROP TABLE IF EXISTS "Order" CASCADE;

-- 7. Drop unused columns across models
ALTER TABLE "Plan"
  DROP COLUMN IF EXISTS "tag",
  DROP COLUMN IF EXISTS "priceYearly",
  DROP COLUMN IF EXISTS "maxProducts",
  DROP COLUMN IF EXISTS "maxStaff",
  DROP COLUMN IF EXISTS "maxCatalogs",
  DROP COLUMN IF EXISTS "analyticsDays",
  DROP COLUMN IF EXISTS "hasAI",
  DROP COLUMN IF EXISTS "hasInventory",
  DROP COLUMN IF EXISTS "hasMultiLanguage",
  DROP COLUMN IF EXISTS "hasExportPDF",
  DROP COLUMN IF EXISTS "hasExportExcel",
  DROP COLUMN IF EXISTS "hasCustomBranding",
  DROP COLUMN IF EXISTS "hasWhatsApp",
  DROP COLUMN IF EXISTS "hasPrioritySupport";

ALTER TABLE "Subscription"
  DROP COLUMN IF EXISTS "trialEndsAt",
  DROP COLUMN IF EXISTS "cancelledAt",
  DROP COLUMN IF EXISTS "cancelReason",
  DROP COLUMN IF EXISTS "wompiSubscriptionId",
  DROP COLUMN IF EXISTS "wompiCustomerId",
  DROP COLUMN IF EXISTS "customMonthlyPrice",
  DROP COLUMN IF EXISTS "discountPercent",
  DROP COLUMN IF EXISTS "notes";

ALTER TABLE "BillingEvent"
  DROP COLUMN IF EXISTS "paymentMethod",
  DROP COLUMN IF EXISTS "reference";

ALTER TABLE "Tenant"
  DROP COLUMN IF EXISTS "slugLockedAt",
  DROP COLUMN IF EXISTS "slugChangedAt",
  DROP COLUMN IF EXISTS "currency",
  DROP COLUMN IF EXISTS "language",
  DROP COLUMN IF EXISTS "isMenuOnly",
  DROP COLUMN IF EXISTS "whatsappWaitlistEmail",
  DROP COLUMN IF EXISTS "monthlyOrders",
  DROP COLUMN IF EXISTS "notificationsRead";

ALTER TABLE "Tenant" ALTER COLUMN "brandColor" SET DEFAULT '#0B3B2E';
ALTER TABLE "Tenant" ALTER COLUMN "accentColor" SET DEFAULT '#D94E1F';

ALTER TABLE "Product"
  DROP COLUMN IF EXISTS "galleryUrls",
  DROP COLUMN IF EXISTS "sku",
  DROP COLUMN IF EXISTS "stockQuantity",
  DROP COLUMN IF EXISTS "tags";

ALTER TABLE "Category" DROP COLUMN IF EXISTS "emoji";
ALTER TABLE "LandingConfig" DROP COLUMN IF EXISTS "templateVersion";
ALTER TABLE "BusinessHour" DROP COLUMN IF EXISTS "isClosed";

-- 8. Indexes & Integrity Constraints
CREATE INDEX IF NOT EXISTS "Tenant_isActive_createdAt_idx" ON "Tenant"("isActive", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "User_isBlocked_idx" ON "User"("isBlocked");

ALTER TABLE "Plan" DROP CONSTRAINT IF EXISTS "chk_plan_key";
ALTER TABLE "Plan" ADD CONSTRAINT "chk_plan_key" CHECK ("key" IN ('DEMO', 'EMPRENDEDOR'));

ALTER TABLE "Plan" DROP CONSTRAINT IF EXISTS "chk_plan_price_nonneg";
ALTER TABLE "Plan" ADD CONSTRAINT "chk_plan_price_nonneg" CHECK ("priceMonthly" >= 0);

ALTER TABLE "Plan" DROP CONSTRAINT IF EXISTS "chk_plan_default_days";
ALTER TABLE "Plan" ADD CONSTRAINT "chk_plan_default_days" CHECK ("defaultDays" >= 1);

ALTER TABLE "User" DROP CONSTRAINT IF EXISTS "chk_user_role";
ALTER TABLE "User" ADD CONSTRAINT "chk_user_role" CHECK ("role" IN ('OWNER', 'SUPERADMIN'));

ALTER TABLE "Subscription" DROP CONSTRAINT IF EXISTS "chk_subscription_status";
ALTER TABLE "Subscription" ADD CONSTRAINT "chk_subscription_status" CHECK ("status" IN ('TRIAL', 'ACTIVE', 'EXPIRED', 'SUSPENDED'));

COMMIT;
