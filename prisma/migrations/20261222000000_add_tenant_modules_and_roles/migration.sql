-- AlterTable
ALTER TABLE "User" ADD COLUMN     "tenantRoleId" TEXT;

-- CreateTable
CREATE TABLE "TenantModule" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "tenantId" TEXT NOT NULL,
    "moduleKey" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "configJson" JSONB,

    CONSTRAINT "TenantModule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TenantRole" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "tenantId" TEXT NOT NULL,
    "systemKey" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "permissions" TEXT[] DEFAULT ARRAY[]::TEXT[],

    CONSTRAINT "TenantRole_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TenantModule_tenantId_moduleKey_key" ON "TenantModule"("tenantId", "moduleKey");

-- CreateIndex
CREATE INDEX "TenantRole_tenantId_idx" ON "TenantRole"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "TenantRole_tenantId_name_key" ON "TenantRole"("tenantId", "name");

-- CreateIndex
CREATE INDEX "User_tenantRoleId_idx" ON "User"("tenantRoleId");

-- AddForeignKey
ALTER TABLE "TenantModule" ADD CONSTRAINT "TenantModule_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TenantRole" ADD CONSTRAINT "TenantRole_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_tenantRoleId_fkey" FOREIGN KEY ("tenantRoleId") REFERENCES "TenantRole"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- A member's role must belong to the member's own store
CREATE OR REPLACE FUNCTION app_check_user_tenant_role() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."tenantRoleId" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "TenantRole" r
    WHERE r."id" = NEW."tenantRoleId" AND r."tenantId" = NEW."tenantId"
  ) THEN
    RAISE EXCEPTION 'tenantRoleId % does not belong to tenant %', NEW."tenantRoleId", NEW."tenantId"
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS "User_tenant_role_check" ON "User";
CREATE TRIGGER "User_tenant_role_check"
  BEFORE INSERT OR UPDATE OF "tenantRoleId", "tenantId" ON "User"
  FOR EACH ROW EXECUTE FUNCTION app_check_user_tenant_role();

-- RLS: TenantModule (store reads its modules; only platform admins change them)
ALTER TABLE "TenantModule" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TenantModule" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_module_select_policy" ON "TenantModule";
DROP POLICY IF EXISTS "tenant_module_write_policy" ON "TenantModule";
CREATE POLICY "tenant_module_select_policy" ON "TenantModule"
  FOR SELECT
  USING ("tenantId" = app_current_tenant_id() OR app_is_platform_admin());
CREATE POLICY "tenant_module_write_policy" ON "TenantModule"
  FOR ALL
  USING (app_is_platform_admin())
  WITH CHECK (app_is_platform_admin());

-- RLS: TenantRole (tenant-scoped CRUD; team.manage is enforced in the app layer)
ALTER TABLE "TenantRole" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TenantRole" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_role_select_policy" ON "TenantRole";
DROP POLICY IF EXISTS "tenant_role_insert_policy" ON "TenantRole";
DROP POLICY IF EXISTS "tenant_role_update_policy" ON "TenantRole";
DROP POLICY IF EXISTS "tenant_role_delete_policy" ON "TenantRole";
CREATE POLICY "tenant_role_select_policy" ON "TenantRole"
  FOR SELECT USING ("tenantId" = app_current_tenant_id() OR app_is_platform_admin());
CREATE POLICY "tenant_role_insert_policy" ON "TenantRole"
  FOR INSERT WITH CHECK ("tenantId" = app_current_tenant_id() OR app_is_platform_admin());
CREATE POLICY "tenant_role_update_policy" ON "TenantRole"
  FOR UPDATE USING ("tenantId" = app_current_tenant_id() OR app_is_platform_admin())
  WITH CHECK ("tenantId" = app_current_tenant_id() OR app_is_platform_admin());
CREATE POLICY "tenant_role_delete_policy" ON "TenantRole"
  FOR DELETE USING ("tenantId" = app_current_tenant_id() OR app_is_platform_admin());

DO $$
BEGIN
  GRANT SELECT, INSERT, UPDATE, DELETE ON "TenantModule", "TenantRole" TO app_user;
EXCEPTION
  WHEN undefined_object OR insufficient_privilege THEN
    RAISE NOTICE 'Skipping app_user grants for access-control tables.';
END $$;
