/*
  Warnings:

  - You are about to drop the `AnalyticsEvent` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `OrderTelemetry` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "AnalyticsEvent" DROP CONSTRAINT "AnalyticsEvent_tenantId_fkey";

-- DropForeignKey
ALTER TABLE "OrderTelemetry" DROP CONSTRAINT "OrderTelemetry_orderId_fkey";

-- DropForeignKey
ALTER TABLE "OrderTelemetry" DROP CONSTRAINT "OrderTelemetry_tenantId_fkey";

-- DropTable
DROP TABLE "AnalyticsEvent";

-- DropTable
DROP TABLE "OrderTelemetry";
