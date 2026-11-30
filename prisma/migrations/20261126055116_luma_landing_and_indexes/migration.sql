-- AlterTable
ALTER TABLE "MenuItem" ADD COLUMN     "compareAtPrice" DOUBLE PRECISION,
ADD COLUMN     "imagesJson" JSONB,
ADD COLUMN     "sku" TEXT,
ADD COLUMN     "stock" INTEGER,
ADD COLUMN     "trackStock" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "variantsJson" JSONB;

-- AlterTable
ALTER TABLE "Tenant" ADD COLUMN     "businessCategory" TEXT NOT NULL DEFAULT 'GENERAL';

-- CreateTable
CREATE TABLE "LandingConfig" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "tenantId" TEXT NOT NULL,
    "templateId" TEXT NOT NULL DEFAULT 'editorial-clean',
    "heroConfig" JSONB NOT NULL,
    "slidesConfig" JSONB NOT NULL,
    "themeConfig" JSONB NOT NULL,
    "sectionsConfig" JSONB NOT NULL,
    "draftConfig" JSONB,
    "isPublished" BOOLEAN NOT NULL DEFAULT true,
    "publishedAt" TIMESTAMP(3),

    CONSTRAINT "LandingConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReusableModifierGroup" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "menuId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isRequired" BOOLEAN NOT NULL DEFAULT false,
    "minSelections" INTEGER NOT NULL DEFAULT 0,
    "maxSelections" INTEGER NOT NULL DEFAULT 1,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ReusableModifierGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReusableModifierOption" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "groupId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "priceExtra" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ReusableModifierOption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupportTicket" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "tenantId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "priority" TEXT NOT NULL DEFAULT 'MEDIUM',
    "category" TEXT NOT NULL DEFAULT 'GENERAL',
    "authorName" TEXT,
    "notes" TEXT,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "SupportTicket_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LandingConfig_tenantId_key" ON "LandingConfig"("tenantId");

-- CreateIndex
CREATE INDEX "LandingConfig_tenantId_isPublished_idx" ON "LandingConfig"("tenantId", "isPublished");

-- CreateIndex
CREATE INDEX "SupportTicket_tenantId_idx" ON "SupportTicket"("tenantId");

-- CreateIndex
CREATE INDEX "SupportTicket_status_idx" ON "SupportTicket"("status");

-- CreateIndex
CREATE INDEX "SupportTicket_priority_idx" ON "SupportTicket"("priority");

-- CreateIndex
CREATE INDEX "SupportTicket_createdAt_idx" ON "SupportTicket"("createdAt");

-- CreateIndex
CREATE INDEX "AnalyticsEvent_tenantId_createdAt_idx" ON "AnalyticsEvent"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "AnalyticsEvent_tenantId_event_idx" ON "AnalyticsEvent"("tenantId", "event");

-- CreateIndex
CREATE INDEX "AnalyticsEvent_sessionId_idx" ON "AnalyticsEvent"("sessionId");

-- CreateIndex
CREATE INDEX "AnalyticsEvent_createdAt_idx" ON "AnalyticsEvent"("createdAt");

-- CreateIndex
CREATE INDEX "BillingEvent_subscriptionId_createdAt_idx" ON "BillingEvent"("subscriptionId", "createdAt");

-- CreateIndex
CREATE INDEX "Category_menuId_isActive_sortOrder_idx" ON "Category"("menuId", "isActive", "sortOrder");

-- CreateIndex
CREATE INDEX "Menu_tenantId_isActive_sortOrder_idx" ON "Menu"("tenantId", "isActive", "sortOrder");

-- CreateIndex
CREATE INDEX "MenuItem_categoryId_isAvailable_sortOrder_idx" ON "MenuItem"("categoryId", "isAvailable", "sortOrder");

-- CreateIndex
CREATE INDEX "MenuItem_categoryId_isHighlighted_idx" ON "MenuItem"("categoryId", "isHighlighted");

-- CreateIndex
CREATE INDEX "MenuItemModifierGroup_menuItemId_sortOrder_idx" ON "MenuItemModifierGroup"("menuItemId", "sortOrder");

-- CreateIndex
CREATE INDEX "MenuItemModifierOption_groupId_isAvailable_sortOrder_idx" ON "MenuItemModifierOption"("groupId", "isAvailable", "sortOrder");

-- CreateIndex
CREATE INDEX "Order_tenantId_status_createdAt_idx" ON "Order"("tenantId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "Order_tenantId_orderNumber_idx" ON "Order"("tenantId", "orderNumber");

-- CreateIndex
CREATE INDEX "OrderItem_orderId_idx" ON "OrderItem"("orderId");

-- CreateIndex
CREATE INDEX "OrderItem_menuItemId_idx" ON "OrderItem"("menuItemId");

-- CreateIndex
CREATE INDEX "OrderStatusHistory_orderId_createdAt_idx" ON "OrderStatusHistory"("orderId", "createdAt");

-- CreateIndex
CREATE INDEX "Table_tenantId_isActive_sortOrder_idx" ON "Table"("tenantId", "isActive", "sortOrder");

-- CreateIndex
CREATE INDEX "User_tenantId_idx" ON "User"("tenantId");

-- AddForeignKey
ALTER TABLE "LandingConfig" ADD CONSTRAINT "LandingConfig_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReusableModifierGroup" ADD CONSTRAINT "ReusableModifierGroup_menuId_fkey" FOREIGN KEY ("menuId") REFERENCES "Menu"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReusableModifierOption" ADD CONSTRAINT "ReusableModifierOption_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "ReusableModifierGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
