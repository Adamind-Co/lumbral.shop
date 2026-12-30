-- Instant WhatsApp messages to customers on booking events
ALTER TABLE "SchedulingSettings"
  ADD COLUMN "notifyOnRequest" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "notifyOnConfirm" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "notifyOnCancel" BOOLEAN NOT NULL DEFAULT false;
