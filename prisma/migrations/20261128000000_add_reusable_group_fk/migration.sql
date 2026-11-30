-- AlterTable
ALTER TABLE "MenuItemModifierGroup" ADD COLUMN "reusableGroupId" TEXT;

-- CreateIndex
CREATE INDEX "MenuItemModifierGroup_reusableGroupId_idx" ON "MenuItemModifierGroup"("reusableGroupId");

-- AddForeignKey
ALTER TABLE "MenuItemModifierGroup" ADD CONSTRAINT "MenuItemModifierGroup_reusableGroupId_fkey" FOREIGN KEY ("reusableGroupId") REFERENCES "ReusableModifierGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;
