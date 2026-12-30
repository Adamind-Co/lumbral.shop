-- WAHA session that sends this store's messages. NULL = the platform's session (WAHA_SESSION).
ALTER TABLE "Tenant" ADD COLUMN "whatsappSession" TEXT;
