-- Add optional custom negotiated price per subscription (null = standard Plan.priceMonthly)
ALTER TABLE "Subscription" ADD COLUMN IF NOT EXISTS "customPriceCop" INTEGER;

ALTER TABLE "Subscription" DROP CONSTRAINT IF EXISTS "chk_subscription_custom_price_nonneg";
ALTER TABLE "Subscription" ADD CONSTRAINT "chk_subscription_custom_price_nonneg" CHECK ("customPriceCop" IS NULL OR "customPriceCop" >= 0);
