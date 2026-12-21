-- CreateTable
CREATE TABLE "TenantSlugHistory" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "tenantId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,

    CONSTRAINT "TenantSlugHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TenantSlugHistory_slug_key" ON "TenantSlugHistory"("slug");

-- CreateIndex
CREATE INDEX "TenantSlugHistory_tenantId_idx" ON "TenantSlugHistory"("tenantId");

-- AddForeignKey
ALTER TABLE "TenantSlugHistory" ADD CONSTRAINT "TenantSlugHistory_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Row level security: public storefront reads (to resolve old links), only the owner or platform admin writes
ALTER TABLE "TenantSlugHistory" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TenantSlugHistory" FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "slug_history_select_policy" ON "TenantSlugHistory";
DROP POLICY IF EXISTS "slug_history_insert_policy" ON "TenantSlugHistory";
DROP POLICY IF EXISTS "slug_history_update_policy" ON "TenantSlugHistory";
DROP POLICY IF EXISTS "slug_history_delete_policy" ON "TenantSlugHistory";

CREATE POLICY "slug_history_select_policy" ON "TenantSlugHistory" FOR SELECT
  USING ("tenantId" = app_current_tenant_id() OR app_is_platform_admin() OR app_is_public_storefront());
CREATE POLICY "slug_history_insert_policy" ON "TenantSlugHistory" FOR INSERT
  WITH CHECK ("tenantId" = app_current_tenant_id() OR app_is_platform_admin());
CREATE POLICY "slug_history_update_policy" ON "TenantSlugHistory" FOR UPDATE
  USING ("tenantId" = app_current_tenant_id() OR app_is_platform_admin())
  WITH CHECK ("tenantId" = app_current_tenant_id() OR app_is_platform_admin());
CREATE POLICY "slug_history_delete_policy" ON "TenantSlugHistory" FOR DELETE
  USING ("tenantId" = app_current_tenant_id() OR app_is_platform_admin());
