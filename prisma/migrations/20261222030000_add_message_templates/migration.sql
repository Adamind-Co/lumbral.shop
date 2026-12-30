-- Store-written WhatsApp messages: { "CONFIRMED": "Hola {{cliente.nombre}}..." }. Missing keys use the default text.
ALTER TABLE "SchedulingSettings"
  ADD COLUMN "messageTemplates" JSONB NOT NULL DEFAULT '{}';
