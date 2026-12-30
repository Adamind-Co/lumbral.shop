-- Customer follow-up: data-processing authorizations, follow-up trace and waitlist.

ALTER TABLE "Customer"
  ADD COLUMN "dataConsentAt" TIMESTAMPTZ(3),
  ADD COLUMN "dataConsentVersion" TEXT,
  ADD COLUMN "followUpConsentAt" TIMESTAMPTZ(3);

ALTER TABLE "ServiceProfile" ADD COLUMN "followUpDays" INTEGER;

ALTER TABLE "SchedulingSettings"
  ADD COLUMN "followUpDefaultDays" INTEGER NOT NULL DEFAULT 30,
  ADD COLUMN "inactiveAfterDays" INTEGER NOT NULL DEFAULT 90,
  ADD COLUMN "reviewUrl" TEXT;

CREATE TABLE "ConsentRecord" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "tenantId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "granted" BOOLEAN NOT NULL,
    "policyVersion" TEXT NOT NULL,
    "textSnapshot" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "note" TEXT,
    "actorUserId" TEXT,

    CONSTRAINT "ConsentRecord_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FollowUpAction" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "tenantId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "subjectName" TEXT,
    "snoozeUntil" TIMESTAMPTZ(3),
    "actorUserId" TEXT,

    CONSTRAINT "FollowUpAction_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "WaitlistEntry" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "tenantId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "subjectName" TEXT,
    "productId" TEXT,
    "serviceName" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'WAITING',

    CONSTRAINT "WaitlistEntry_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ConsentRecord_tenantId_customerId_createdAt_idx" ON "ConsentRecord"("tenantId", "customerId", "createdAt");
CREATE INDEX "FollowUpAction_tenantId_createdAt_idx" ON "FollowUpAction"("tenantId", "createdAt");
CREATE INDEX "FollowUpAction_tenantId_customerId_idx" ON "FollowUpAction"("tenantId", "customerId");
CREATE INDEX "WaitlistEntry_tenantId_status_date_idx" ON "WaitlistEntry"("tenantId", "status", "date");

ALTER TABLE "ConsentRecord" ADD CONSTRAINT "ConsentRecord_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ConsentRecord" ADD CONSTRAINT "ConsentRecord_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FollowUpAction" ADD CONSTRAINT "FollowUpAction_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FollowUpAction" ADD CONSTRAINT "FollowUpAction_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WaitlistEntry" ADD CONSTRAINT "WaitlistEntry_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WaitlistEntry" ADD CONSTRAINT "WaitlistEntry_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ─── RLS ───
-- ConsentRecord and FollowUpAction are evidence: they can be read and added, never changed or deleted
-- (no UPDATE/DELETE policy). Foreign key cascades still work when a store is deleted.
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['ConsentRecord', 'FollowUpAction', 'WaitlistEntry'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY;', tbl);
    EXECUTE format(
      'CREATE POLICY "followup_select_policy" ON %I FOR SELECT USING ("tenantId" = app_current_tenant_id() OR app_is_platform_admin());', tbl);
    EXECUTE format(
      'CREATE POLICY "followup_insert_policy" ON %I FOR INSERT WITH CHECK ("tenantId" = app_current_tenant_id() OR app_is_platform_admin());', tbl);
  END LOOP;
END $$;

CREATE POLICY "followup_update_policy" ON "WaitlistEntry" FOR UPDATE
  USING ("tenantId" = app_current_tenant_id() OR app_is_platform_admin())
  WITH CHECK ("tenantId" = app_current_tenant_id() OR app_is_platform_admin());
CREATE POLICY "followup_delete_policy" ON "WaitlistEntry" FOR DELETE
  USING ("tenantId" = app_current_tenant_id() OR app_is_platform_admin());

DO $$
BEGIN
  GRANT SELECT, INSERT ON "ConsentRecord", "FollowUpAction" TO app_user;
  GRANT SELECT, INSERT, UPDATE, DELETE ON "WaitlistEntry" TO app_user;
EXCEPTION
  WHEN undefined_object OR insufficient_privilege THEN
    RAISE NOTICE 'Skipping app_user grants for follow-up tables.';
END $$;

-- Staff roles already created get the new permissions; the module stays off until the platform enables it.
UPDATE "TenantRole"
SET "permissions" = "permissions" || ARRAY['followup.view', 'followup.manage']
WHERE "systemKey" = 'STAFF' AND NOT ('followup.view' = ANY("permissions"));
