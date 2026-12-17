-- Harden PostgreSQL RLS across all tables, add missing indexes, and enforce strict per-operation policies

-- 1. Missing FK & Operational Indexes
CREATE INDEX IF NOT EXISTS "Session_expiresAt_idx" ON "Session"("expiresAt");
CREATE INDEX IF NOT EXISTS "Account_providerId_accountId_idx" ON "Account"("providerId", "accountId");
CREATE INDEX IF NOT EXISTS "Verification_expiresAt_idx" ON "Verification"("expiresAt");
CREATE INDEX IF NOT EXISTS "SharedOptionGroup_catalogId_idx" ON "SharedOptionGroup"("catalogId");
CREATE INDEX IF NOT EXISTS "SharedOption_groupId_idx" ON "SharedOption"("groupId");
CREATE INDEX IF NOT EXISTS "Prospect_nextFollowUpAt_idx" ON "Prospect"("nextFollowUpAt");
CREATE INDEX IF NOT EXISTS "Prospect_convertedTenantId_idx" ON "Prospect"("convertedTenantId");

-- 2. Ensure DML-only runtime role `app_user` privileges on all current tables/sequences
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
    CREATE ROLE app_user NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
  GRANT USAGE ON SCHEMA public TO app_user;
  GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user;
  GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_user;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO app_user;
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE NOTICE 'Skipping app_user role privilege updates due to managed DB privileges.';
END $$;

-- 3. Ensure transaction-scoped GUC helper functions exist
CREATE OR REPLACE FUNCTION app_current_tenant_id() RETURNS text
LANGUAGE sql STABLE
AS $$
  SELECT NULLIF(current_setting('app.tenant_id', true), '');
$$;

CREATE OR REPLACE FUNCTION app_is_platform_admin() RETURNS boolean
LANGUAGE sql STABLE
AS $$
  SELECT COALESCE(NULLIF(current_setting('app.is_platform_admin', true), ''), 'false') = 'true';
$$;

CREATE OR REPLACE FUNCTION app_is_public_storefront() RETURNS boolean
LANGUAGE sql STABLE
AS $$
  SELECT COALESCE(NULLIF(current_setting('app.public_storefront', true), ''), 'false') = 'true';
$$;

-- 4. Tenant (SELECT: owner/admin/storefront, UPDATE: owner/admin, INSERT/DELETE: admin only)
ALTER TABLE "Tenant" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Tenant" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "Tenant";
DROP POLICY IF EXISTS "tenant_select_policy" ON "Tenant";
DROP POLICY IF EXISTS "tenant_insert_policy" ON "Tenant";
DROP POLICY IF EXISTS "tenant_update_policy" ON "Tenant";
DROP POLICY IF EXISTS "tenant_delete_policy" ON "Tenant";

CREATE POLICY "tenant_select_policy" ON "Tenant"
  FOR SELECT
  USING ("id" = app_current_tenant_id() OR app_is_platform_admin() OR app_is_public_storefront());

CREATE POLICY "tenant_insert_policy" ON "Tenant"
  FOR INSERT
  WITH CHECK (app_is_platform_admin());

CREATE POLICY "tenant_update_policy" ON "Tenant"
  FOR UPDATE
  USING ("id" = app_current_tenant_id() OR app_is_platform_admin())
  WITH CHECK ("id" = app_current_tenant_id() OR app_is_platform_admin());

CREATE POLICY "tenant_delete_policy" ON "Tenant"
  FOR DELETE
  USING (app_is_platform_admin());

-- 5. Direct tenant-scoped tables with public storefront read (LandingConfig, BusinessHour, Catalog)
DO $$
DECLARE
  tbl text;
  public_read_tables text[] := ARRAY['LandingConfig', 'BusinessHour', 'Catalog'];
BEGIN
  FOREACH tbl IN ARRAY public_read_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "tenant_isolation_policy" ON %I;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "tenant_select_policy" ON %I;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "tenant_insert_policy" ON %I;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "tenant_update_policy" ON %I;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "tenant_delete_policy" ON %I;', tbl);

    EXECUTE format(
      'CREATE POLICY "tenant_select_policy" ON %I FOR SELECT USING ("tenantId" = app_current_tenant_id() OR app_is_platform_admin() OR app_is_public_storefront());',
      tbl
    );
    EXECUTE format(
      'CREATE POLICY "tenant_insert_policy" ON %I FOR INSERT WITH CHECK ("tenantId" = app_current_tenant_id() OR app_is_platform_admin());',
      tbl
    );
    EXECUTE format(
      'CREATE POLICY "tenant_update_policy" ON %I FOR UPDATE USING ("tenantId" = app_current_tenant_id() OR app_is_platform_admin()) WITH CHECK ("tenantId" = app_current_tenant_id() OR app_is_platform_admin());',
      tbl
    );
    EXECUTE format(
      'CREATE POLICY "tenant_delete_policy" ON %I FOR DELETE USING ("tenantId" = app_current_tenant_id() OR app_is_platform_admin());',
      tbl
    );
  END LOOP;
END $$;

-- 6. Nested catalog tables (SELECT: owner/admin/storefront, INSERT/UPDATE/DELETE: owner/admin only)
-- Category
ALTER TABLE "Category" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Category" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "Category";
DROP POLICY IF EXISTS "category_select_policy" ON "Category";
DROP POLICY IF EXISTS "category_insert_policy" ON "Category";
DROP POLICY IF EXISTS "category_update_policy" ON "Category";
DROP POLICY IF EXISTS "category_delete_policy" ON "Category";

CREATE POLICY "category_select_policy" ON "Category"
  FOR SELECT
  USING (
    app_is_platform_admin() OR app_is_public_storefront()
    OR EXISTS (SELECT 1 FROM "Catalog" c WHERE c."id" = "Category"."catalogId" AND c."tenantId" = app_current_tenant_id())
  );

CREATE POLICY "category_insert_policy" ON "Category"
  FOR INSERT
  WITH CHECK (
    app_is_platform_admin()
    OR EXISTS (SELECT 1 FROM "Catalog" c WHERE c."id" = "Category"."catalogId" AND c."tenantId" = app_current_tenant_id())
  );

CREATE POLICY "category_update_policy" ON "Category"
  FOR UPDATE
  USING (
    app_is_platform_admin()
    OR EXISTS (SELECT 1 FROM "Catalog" c WHERE c."id" = "Category"."catalogId" AND c."tenantId" = app_current_tenant_id())
  )
  WITH CHECK (
    app_is_platform_admin()
    OR EXISTS (SELECT 1 FROM "Catalog" c WHERE c."id" = "Category"."catalogId" AND c."tenantId" = app_current_tenant_id())
  );

CREATE POLICY "category_delete_policy" ON "Category"
  FOR DELETE
  USING (
    app_is_platform_admin()
    OR EXISTS (SELECT 1 FROM "Catalog" c WHERE c."id" = "Category"."catalogId" AND c."tenantId" = app_current_tenant_id())
  );

-- Product
ALTER TABLE "Product" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Product" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "Product";
DROP POLICY IF EXISTS "product_select_policy" ON "Product";
DROP POLICY IF EXISTS "product_insert_policy" ON "Product";
DROP POLICY IF EXISTS "product_update_policy" ON "Product";
DROP POLICY IF EXISTS "product_delete_policy" ON "Product";

CREATE POLICY "product_select_policy" ON "Product"
  FOR SELECT
  USING (
    app_is_platform_admin() OR app_is_public_storefront()
    OR EXISTS (
      SELECT 1 FROM "Category" cat
      JOIN "Catalog" c ON c."id" = cat."catalogId"
      WHERE cat."id" = "Product"."categoryId" AND c."tenantId" = app_current_tenant_id()
    )
  );

CREATE POLICY "product_insert_policy" ON "Product"
  FOR INSERT
  WITH CHECK (
    app_is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM "Category" cat
      JOIN "Catalog" c ON c."id" = cat."catalogId"
      WHERE cat."id" = "Product"."categoryId" AND c."tenantId" = app_current_tenant_id()
    )
  );

CREATE POLICY "product_update_policy" ON "Product"
  FOR UPDATE
  USING (
    app_is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM "Category" cat
      JOIN "Catalog" c ON c."id" = cat."catalogId"
      WHERE cat."id" = "Product"."categoryId" AND c."tenantId" = app_current_tenant_id()
    )
  )
  WITH CHECK (
    app_is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM "Category" cat
      JOIN "Catalog" c ON c."id" = cat."catalogId"
      WHERE cat."id" = "Product"."categoryId" AND c."tenantId" = app_current_tenant_id()
    )
  );

CREATE POLICY "product_delete_policy" ON "Product"
  FOR DELETE
  USING (
    app_is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM "Category" cat
      JOIN "Catalog" c ON c."id" = cat."catalogId"
      WHERE cat."id" = "Product"."categoryId" AND c."tenantId" = app_current_tenant_id()
    )
  );

-- ProductOptionGroup
ALTER TABLE "ProductOptionGroup" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ProductOptionGroup" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "ProductOptionGroup";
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
      JOIN "Category" cat ON cat."id" = p."categoryId"
      JOIN "Catalog" c ON c."id" = cat."catalogId"
      WHERE p."id" = "ProductOptionGroup"."productId" AND c."tenantId" = app_current_tenant_id()
    )
  );

CREATE POLICY "pog_insert_policy" ON "ProductOptionGroup"
  FOR INSERT
  WITH CHECK (
    app_is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM "Product" p
      JOIN "Category" cat ON cat."id" = p."categoryId"
      JOIN "Catalog" c ON c."id" = cat."catalogId"
      WHERE p."id" = "ProductOptionGroup"."productId" AND c."tenantId" = app_current_tenant_id()
    )
  );

CREATE POLICY "pog_update_policy" ON "ProductOptionGroup"
  FOR UPDATE
  USING (
    app_is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM "Product" p
      JOIN "Category" cat ON cat."id" = p."categoryId"
      JOIN "Catalog" c ON c."id" = cat."catalogId"
      WHERE p."id" = "ProductOptionGroup"."productId" AND c."tenantId" = app_current_tenant_id()
    )
  )
  WITH CHECK (
    app_is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM "Product" p
      JOIN "Category" cat ON cat."id" = p."categoryId"
      JOIN "Catalog" c ON c."id" = cat."catalogId"
      WHERE p."id" = "ProductOptionGroup"."productId" AND c."tenantId" = app_current_tenant_id()
    )
  );

CREATE POLICY "pog_delete_policy" ON "ProductOptionGroup"
  FOR DELETE
  USING (
    app_is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM "Product" p
      JOIN "Category" cat ON cat."id" = p."categoryId"
      JOIN "Catalog" c ON c."id" = cat."catalogId"
      WHERE p."id" = "ProductOptionGroup"."productId" AND c."tenantId" = app_current_tenant_id()
    )
  );

-- ProductOption
ALTER TABLE "ProductOption" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ProductOption" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "ProductOption";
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
      JOIN "Category" cat ON cat."id" = p."categoryId"
      JOIN "Catalog" c ON c."id" = cat."catalogId"
      WHERE pg."id" = "ProductOption"."groupId" AND c."tenantId" = app_current_tenant_id()
    )
  );

CREATE POLICY "po_insert_policy" ON "ProductOption"
  FOR INSERT
  WITH CHECK (
    app_is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM "ProductOptionGroup" pg
      JOIN "Product" p ON p."id" = pg."productId"
      JOIN "Category" cat ON cat."id" = p."categoryId"
      JOIN "Catalog" c ON c."id" = cat."catalogId"
      WHERE pg."id" = "ProductOption"."groupId" AND c."tenantId" = app_current_tenant_id()
    )
  );

CREATE POLICY "po_update_policy" ON "ProductOption"
  FOR UPDATE
  USING (
    app_is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM "ProductOptionGroup" pg
      JOIN "Product" p ON p."id" = pg."productId"
      JOIN "Category" cat ON cat."id" = p."categoryId"
      JOIN "Catalog" c ON c."id" = cat."catalogId"
      WHERE pg."id" = "ProductOption"."groupId" AND c."tenantId" = app_current_tenant_id()
    )
  )
  WITH CHECK (
    app_is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM "ProductOptionGroup" pg
      JOIN "Product" p ON p."id" = pg."productId"
      JOIN "Category" cat ON cat."id" = p."categoryId"
      JOIN "Catalog" c ON c."id" = cat."catalogId"
      WHERE pg."id" = "ProductOption"."groupId" AND c."tenantId" = app_current_tenant_id()
    )
  );

CREATE POLICY "po_delete_policy" ON "ProductOption"
  FOR DELETE
  USING (
    app_is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM "ProductOptionGroup" pg
      JOIN "Product" p ON p."id" = pg."productId"
      JOIN "Category" cat ON cat."id" = p."categoryId"
      JOIN "Catalog" c ON c."id" = cat."catalogId"
      WHERE pg."id" = "ProductOption"."groupId" AND c."tenantId" = app_current_tenant_id()
    )
  );

-- SharedOptionGroup
ALTER TABLE "SharedOptionGroup" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SharedOptionGroup" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "SharedOptionGroup";
DROP POLICY IF EXISTS "sog_select_policy" ON "SharedOptionGroup";
DROP POLICY IF EXISTS "sog_insert_policy" ON "SharedOptionGroup";
DROP POLICY IF EXISTS "sog_update_policy" ON "SharedOptionGroup";
DROP POLICY IF EXISTS "sog_delete_policy" ON "SharedOptionGroup";

CREATE POLICY "sog_select_policy" ON "SharedOptionGroup"
  FOR SELECT
  USING (
    app_is_platform_admin() OR app_is_public_storefront()
    OR EXISTS (SELECT 1 FROM "Catalog" c WHERE c."id" = "SharedOptionGroup"."catalogId" AND c."tenantId" = app_current_tenant_id())
  );

CREATE POLICY "sog_insert_policy" ON "SharedOptionGroup"
  FOR INSERT
  WITH CHECK (
    app_is_platform_admin()
    OR EXISTS (SELECT 1 FROM "Catalog" c WHERE c."id" = "SharedOptionGroup"."catalogId" AND c."tenantId" = app_current_tenant_id())
  );

CREATE POLICY "sog_update_policy" ON "SharedOptionGroup"
  FOR UPDATE
  USING (
    app_is_platform_admin()
    OR EXISTS (SELECT 1 FROM "Catalog" c WHERE c."id" = "SharedOptionGroup"."catalogId" AND c."tenantId" = app_current_tenant_id())
  )
  WITH CHECK (
    app_is_platform_admin()
    OR EXISTS (SELECT 1 FROM "Catalog" c WHERE c."id" = "SharedOptionGroup"."catalogId" AND c."tenantId" = app_current_tenant_id())
  );

CREATE POLICY "sog_delete_policy" ON "SharedOptionGroup"
  FOR DELETE
  USING (
    app_is_platform_admin()
    OR EXISTS (SELECT 1 FROM "Catalog" c WHERE c."id" = "SharedOptionGroup"."catalogId" AND c."tenantId" = app_current_tenant_id())
  );

-- SharedOption
ALTER TABLE "SharedOption" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SharedOption" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "SharedOption";
DROP POLICY IF EXISTS "so_select_policy" ON "SharedOption";
DROP POLICY IF EXISTS "so_insert_policy" ON "SharedOption";
DROP POLICY IF EXISTS "so_update_policy" ON "SharedOption";
DROP POLICY IF EXISTS "so_delete_policy" ON "SharedOption";

CREATE POLICY "so_select_policy" ON "SharedOption"
  FOR SELECT
  USING (
    app_is_platform_admin() OR app_is_public_storefront()
    OR EXISTS (
      SELECT 1 FROM "SharedOptionGroup" sg
      JOIN "Catalog" c ON c."id" = sg."catalogId"
      WHERE sg."id" = "SharedOption"."groupId" AND c."tenantId" = app_current_tenant_id()
    )
  );

CREATE POLICY "so_insert_policy" ON "SharedOption"
  FOR INSERT
  WITH CHECK (
    app_is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM "SharedOptionGroup" sg
      JOIN "Catalog" c ON c."id" = sg."catalogId"
      WHERE sg."id" = "SharedOption"."groupId" AND c."tenantId" = app_current_tenant_id()
    )
  );

CREATE POLICY "so_update_policy" ON "SharedOption"
  FOR UPDATE
  USING (
    app_is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM "SharedOptionGroup" sg
      JOIN "Catalog" c ON c."id" = sg."catalogId"
      WHERE sg."id" = "SharedOption"."groupId" AND c."tenantId" = app_current_tenant_id()
    )
  )
  WITH CHECK (
    app_is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM "SharedOptionGroup" sg
      JOIN "Catalog" c ON c."id" = sg."catalogId"
      WHERE sg."id" = "SharedOption"."groupId" AND c."tenantId" = app_current_tenant_id()
    )
  );

CREATE POLICY "so_delete_policy" ON "SharedOption"
  FOR DELETE
  USING (
    app_is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM "SharedOptionGroup" sg
      JOIN "Catalog" c ON c."id" = sg."catalogId"
      WHERE sg."id" = "SharedOption"."groupId" AND c."tenantId" = app_current_tenant_id()
    )
  );

-- 7. Private tenant tables (MediaAsset, SupportTicket — NO public storefront access!)
DO $$
DECLARE
  tbl text;
  private_tenant_tables text[] := ARRAY['MediaAsset', 'SupportTicket'];
BEGIN
  FOREACH tbl IN ARRAY private_tenant_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "tenant_isolation_policy" ON %I;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "private_tenant_select_policy" ON %I;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "private_tenant_insert_policy" ON %I;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "private_tenant_update_policy" ON %I;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "private_tenant_delete_policy" ON %I;', tbl);

    EXECUTE format(
      'CREATE POLICY "private_tenant_select_policy" ON %I FOR SELECT USING ("tenantId" = app_current_tenant_id() OR app_is_platform_admin());',
      tbl
    );
    EXECUTE format(
      'CREATE POLICY "private_tenant_insert_policy" ON %I FOR INSERT WITH CHECK ("tenantId" = app_current_tenant_id() OR app_is_platform_admin());',
      tbl
    );
    EXECUTE format(
      'CREATE POLICY "private_tenant_update_policy" ON %I FOR UPDATE USING ("tenantId" = app_current_tenant_id() OR app_is_platform_admin()) WITH CHECK ("tenantId" = app_current_tenant_id() OR app_is_platform_admin());',
      tbl
    );
    EXECUTE format(
      'CREATE POLICY "private_tenant_delete_policy" ON %I FOR DELETE USING ("tenantId" = app_current_tenant_id() OR app_is_platform_admin());',
      tbl
    );
  END LOOP;
END $$;

-- 8. Subscription & BillingEvent (tenant/public SELECT as needed, ONLY platform admin can mutate)
ALTER TABLE "Subscription" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Subscription" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "Subscription";
DROP POLICY IF EXISTS "subscription_select_policy" ON "Subscription";
DROP POLICY IF EXISTS "subscription_insert_policy" ON "Subscription";
DROP POLICY IF EXISTS "subscription_update_policy" ON "Subscription";
DROP POLICY IF EXISTS "subscription_delete_policy" ON "Subscription";

CREATE POLICY "subscription_select_policy" ON "Subscription"
  FOR SELECT
  USING ("tenantId" = app_current_tenant_id() OR app_is_platform_admin() OR app_is_public_storefront());

CREATE POLICY "subscription_insert_policy" ON "Subscription"
  FOR INSERT
  WITH CHECK (app_is_platform_admin());

CREATE POLICY "subscription_update_policy" ON "Subscription"
  FOR UPDATE
  USING (app_is_platform_admin())
  WITH CHECK (app_is_platform_admin());

CREATE POLICY "subscription_delete_policy" ON "Subscription"
  FOR DELETE
  USING (app_is_platform_admin());

ALTER TABLE "BillingEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BillingEvent" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "BillingEvent";
DROP POLICY IF EXISTS "billing_select_policy" ON "BillingEvent";
DROP POLICY IF EXISTS "billing_insert_policy" ON "BillingEvent";
DROP POLICY IF EXISTS "billing_update_policy" ON "BillingEvent";
DROP POLICY IF EXISTS "billing_delete_policy" ON "BillingEvent";

CREATE POLICY "billing_select_policy" ON "BillingEvent"
  FOR SELECT
  USING (
    app_is_platform_admin()
    OR EXISTS (SELECT 1 FROM "Subscription" s WHERE s."id" = "BillingEvent"."subscriptionId" AND s."tenantId" = app_current_tenant_id())
  );

CREATE POLICY "billing_insert_policy" ON "BillingEvent"
  FOR INSERT
  WITH CHECK (app_is_platform_admin());

CREATE POLICY "billing_update_policy" ON "BillingEvent"
  FOR UPDATE
  USING (app_is_platform_admin())
  WITH CHECK (app_is_platform_admin());

CREATE POLICY "billing_delete_policy" ON "BillingEvent"
  FOR DELETE
  USING (app_is_platform_admin());

-- 9. Platform-global catalog tables (Plan, TemplateAsset, PaymentMethodAsset)
DO $$
DECLARE
  tbl text;
  global_tables text[] := ARRAY['Plan', 'TemplateAsset', 'PaymentMethodAsset'];
BEGIN
  FOREACH tbl IN ARRAY global_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "global_select_policy" ON %I;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "global_insert_policy" ON %I;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "global_update_policy" ON %I;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "global_delete_policy" ON %I;', tbl);

    EXECUTE format('CREATE POLICY "global_select_policy" ON %I FOR SELECT USING (true);', tbl);
    EXECUTE format('CREATE POLICY "global_insert_policy" ON %I FOR INSERT WITH CHECK (app_is_platform_admin());', tbl);
    EXECUTE format('CREATE POLICY "global_update_policy" ON %I FOR UPDATE USING (app_is_platform_admin()) WITH CHECK (app_is_platform_admin());', tbl);
    EXECUTE format('CREATE POLICY "global_delete_policy" ON %I FOR DELETE USING (app_is_platform_admin());', tbl);
  END LOOP;
END $$;

-- 10. Platform-admin-only CRM table (Prospect)
ALTER TABLE "Prospect" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Prospect" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "prospect_select_policy" ON "Prospect";
DROP POLICY IF EXISTS "prospect_insert_policy" ON "Prospect";
DROP POLICY IF EXISTS "prospect_update_policy" ON "Prospect";
DROP POLICY IF EXISTS "prospect_delete_policy" ON "Prospect";

CREATE POLICY "prospect_select_policy" ON "Prospect"
  FOR SELECT
  USING (app_is_platform_admin());

CREATE POLICY "prospect_insert_policy" ON "Prospect"
  FOR INSERT
  WITH CHECK (app_is_platform_admin());

CREATE POLICY "prospect_update_policy" ON "Prospect"
  FOR UPDATE
  USING (app_is_platform_admin())
  WITH CHECK (app_is_platform_admin());

CREATE POLICY "prospect_delete_policy" ON "Prospect"
  FOR DELETE
  USING (app_is_platform_admin());

-- 11. Auth tables (User, Session, Account, Verification)
ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "User" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "user_tenant_isolation_policy" ON "User";
DROP POLICY IF EXISTS "user_select_policy" ON "User";
DROP POLICY IF EXISTS "user_insert_policy" ON "User";
DROP POLICY IF EXISTS "user_update_policy" ON "User";
DROP POLICY IF EXISTS "user_delete_policy" ON "User";

CREATE POLICY "user_select_policy" ON "User"
  FOR SELECT
  USING (
    app_is_platform_admin()
    OR ("tenantId" = app_current_tenant_id())
    OR (app_current_tenant_id() IS NULL AND NOT app_is_public_storefront())
  );

CREATE POLICY "user_insert_policy" ON "User"
  FOR INSERT
  WITH CHECK (app_is_platform_admin());

CREATE POLICY "user_update_policy" ON "User"
  FOR UPDATE
  USING (
    app_is_platform_admin()
    OR ("tenantId" = app_current_tenant_id())
    OR (app_current_tenant_id() IS NULL AND NOT app_is_public_storefront())
  )
  WITH CHECK (
    app_is_platform_admin()
    OR ("tenantId" = app_current_tenant_id() AND "role" = 'OWNER')
    OR (app_current_tenant_id() IS NULL AND NOT app_is_public_storefront())
  );

CREATE POLICY "user_delete_policy" ON "User"
  FOR DELETE
  USING (app_is_platform_admin());

DO $$
DECLARE
  tbl text;
  auth_tables text[] := ARRAY['Session', 'Account', 'Verification'];
BEGIN
  FOREACH tbl IN ARRAY auth_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "auth_select_policy" ON %I;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "auth_insert_policy" ON %I;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "auth_update_policy" ON %I;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "auth_delete_policy" ON %I;', tbl);

    EXECUTE format(
      'CREATE POLICY "auth_select_policy" ON %I FOR SELECT USING (app_is_platform_admin() OR (app_current_tenant_id() IS NULL AND NOT app_is_public_storefront()));',
      tbl
    );
    EXECUTE format(
      'CREATE POLICY "auth_insert_policy" ON %I FOR INSERT WITH CHECK (app_is_platform_admin() OR (app_current_tenant_id() IS NULL AND NOT app_is_public_storefront()));',
      tbl
    );
    EXECUTE format(
      'CREATE POLICY "auth_update_policy" ON %I FOR UPDATE USING (app_is_platform_admin() OR (app_current_tenant_id() IS NULL AND NOT app_is_public_storefront())) WITH CHECK (app_is_platform_admin() OR (app_current_tenant_id() IS NULL AND NOT app_is_public_storefront()));',
      tbl
    );
    EXECUTE format(
      'CREATE POLICY "auth_delete_policy" ON %I FOR DELETE USING (app_is_platform_admin() OR (app_current_tenant_id() IS NULL AND NOT app_is_public_storefront()));',
      tbl
    );
  END LOOP;
END $$;
