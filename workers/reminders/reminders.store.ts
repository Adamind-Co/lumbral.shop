import type { Pool, PoolClient } from "pg";
import type { MessageKind } from "./reminders.job";

/**
 * Database access for the reminders job, in plain SQL. No Prisma here: the job is
 * also shipped as one file (Railway Function, see build.mjs) and Prisma cannot be.
 * When a column used below is renamed in prisma/schema.prisma, change it here too.
 */

export interface StoreRow {
  tenantId: string;
  bookingMode: string;
  customerReminder: string;
  businessDigest: string;
  reminderHour: number;
  digestPhone: string | null;
  messageTemplates: unknown;
  name: string;
  slug: string;
  timezone: string | null;
  whatsappNumber: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  whatsappSession: string | null;
  modules: { moduleKey: string; enabled: boolean }[];
}

export interface AppointmentRow {
  id: string;
  startsAt: Date;
  createdAt: Date;
  status: string;
  publicToken: string;
  customerName: string;
  customerPhone: string;
  subjectName: string | null;
  services: string[];
}

export interface LoggedMessage {
  status: string;
  attempts: number;
  updatedAt: Date;
}

export interface ClaimInput {
  tenantId: string;
  kind: MessageKind;
  dedupeKey: string;
  appointmentId: string | null;
  phone: string;
}

export type SendResult = { ok: true } | { ok: false; error: string; final: boolean };

export interface RemindersStore {
  loadStores(tenantId: string | null): Promise<StoreRow[]>;
  loadAppointments(tenantId: string, start: Date, end: Date, onlyOptedIn: boolean): Promise<AppointmentRow[]>;
  /** Records the attempt and returns true, unless `shouldSend` rejects the previous one. */
  claim(message: ClaimInput, shouldSend: (existing: LoggedMessage | null) => boolean): Promise<boolean>;
  markResult(dedupeKey: string, result: SendResult): Promise<void>;
}

// createdAt/updatedAt are `timestamp` columns holding UTC, as Prisma writes them
const UTC_NOW = `(now() AT TIME ZONE 'UTC')`;

export function createPgRemindersStore(pool: Pool): RemindersStore {
  /** Same row-level-security context as withPlatformAdmin in lib/db/rls.ts */
  async function asPlatformAdmin<T>(fn: (tx: PoolClient) => Promise<T>): Promise<T> {
    const tx = await pool.connect();
    try {
      await tx.query("BEGIN");
      await tx.query(
        `SELECT set_config('app.tenant_id', '', true),
                set_config('app.is_platform_admin', 'true', true),
                set_config('app.public_storefront', 'false', true)`
      );
      const result = await fn(tx);
      await tx.query("COMMIT");
      return result;
    } catch (error) {
      await tx.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      tx.release();
    }
  }

  return {
    loadStores: (tenantId) =>
      asPlatformAdmin(async (tx) => {
        const { rows } = await tx.query<StoreRow>(
          `SELECT s."tenantId", s."bookingMode", s."customerReminder", s."businessDigest", s."reminderHour",
                  s."digestPhone", s."messageTemplates",
                  t."name", t."slug", t."timezone", t."whatsappNumber", t."phone", t."address", t."city",
                  t."whatsappSession",
                  COALESCE((SELECT json_agg(json_build_object('moduleKey', m."moduleKey", 'enabled', m."enabled"))
                              FROM "TenantModule" m WHERE m."tenantId" = t."id"), '[]'::json) AS "modules"
             FROM "SchedulingSettings" s
             JOIN "Tenant" t ON t."id" = s."tenantId"
            WHERE t."isActive"
              AND (s."customerReminder" <> 'NONE' OR s."businessDigest" <> 'NONE')
              AND ($1::text IS NULL OR s."tenantId" = $1)`,
          [tenantId]
        );
        return rows;
      }),

    loadAppointments: (tenantId, start, end, onlyOptedIn) =>
      asPlatformAdmin(async (tx) => {
        const { rows } = await tx.query<AppointmentRow>(
          `SELECT a."id", a."startsAt", a."createdAt" AT TIME ZONE 'UTC' AS "createdAt", a."status", a."publicToken",
                  c."name" AS "customerName", c."phone" AS "customerPhone", s."name" AS "subjectName",
                  COALESCE((SELECT json_agg(i."name" ORDER BY i."id")
                              FROM "AppointmentItem" i WHERE i."appointmentId" = a."id"), '[]'::json) AS "services"
             FROM "Appointment" a
             JOIN "Customer" c ON c."id" = a."customerId"
             LEFT JOIN "CustomerSubject" s ON s."id" = a."subjectId"
            WHERE a."tenantId" = $1
              AND a."status" IN ('PENDING', 'CONFIRMED')
              AND a."startsAt" >= $2::timestamptz AND a."startsAt" < $3::timestamptz
              AND (NOT $4::boolean OR (c."whatsappOptIn" AND c."deletedAt" IS NULL))
            ORDER BY a."startsAt"`,
          [tenantId, start.toISOString(), end.toISOString(), onlyOptedIn]
        );
        return rows;
      }),

    claim: (message, shouldSend) =>
      asPlatformAdmin(async (tx) => {
        const { rows } = await tx.query<LoggedMessage>(
          `SELECT "status", "attempts", "updatedAt" AT TIME ZONE 'UTC' AS "updatedAt"
             FROM "NotificationLog" WHERE "dedupeKey" = $1 FOR UPDATE`,
          [message.dedupeKey]
        );
        if (!shouldSend(rows[0] ?? null)) return false;
        if (rows[0]) {
          await tx.query(
            `UPDATE "NotificationLog"
                SET "status" = 'PENDING', "attempts" = "attempts" + 1, "error" = NULL, "recipient" = $2,
                    "updatedAt" = ${UTC_NOW}
              WHERE "dedupeKey" = $1`,
            [message.dedupeKey, message.phone]
          );
          return true;
        }
        // If another run inserted it meanwhile, that run sends it
        const inserted = await tx.query(
          `INSERT INTO "NotificationLog"
             ("id", "createdAt", "updatedAt", "tenantId", "kind", "dedupeKey", "appointmentId", "recipient", "status", "attempts")
           VALUES ($1, ${UTC_NOW}, ${UTC_NOW}, $2, $3, $4, $5, $6, 'PENDING', 1)
           ON CONFLICT ("dedupeKey") DO NOTHING`,
          [crypto.randomUUID(), message.tenantId, message.kind, message.dedupeKey, message.appointmentId, message.phone]
        );
        return inserted.rowCount === 1;
      }),

    markResult: (dedupeKey, result) =>
      asPlatformAdmin(async (tx) => {
        const status = result.ok ? "SENT" : result.final ? "SKIPPED" : "FAILED";
        await tx.query(
          `UPDATE "NotificationLog"
              SET "status" = $2, "error" = $3, "updatedAt" = ${UTC_NOW},
                  "sentAt" = CASE WHEN $4::boolean THEN now() ELSE "sentAt" END
            WHERE "dedupeKey" = $1`,
          [dedupeKey, status, result.ok ? null : result.error.slice(0, 500), result.ok]
        );
      }),
  };
}
