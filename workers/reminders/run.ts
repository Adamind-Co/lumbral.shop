/**
 * Entry point for the reminders cron (hourly). Runs from the repo, or on Railway as the
 * single file `railway-function.ts` that build.mjs generates from this one.
 *
 *   npx tsx workers/reminders/run.ts            # normal hourly run
 *   npx tsx workers/reminders/run.ts --dry-run  # print messages, send nothing, write nothing
 *   npx tsx workers/reminders/run.ts --force --tenant <id>   # send now, ignoring the hour
 *
 * A Railway Function takes no arguments: REMINDERS_DRY_RUN=true previews every store there.
 *
 * Exits 0 on success, 1 when messages failed (Railway then shows the run as failed).
 */
import { Pool } from "pg";
import { getEnv } from "@/lib/config/env";
import { LoggingGateway, type WhatsAppGateway } from "@/lib/modules/whatsapp/gateway";
import { whatsappGatewayFromEnv } from "@/lib/modules/whatsapp/factory";
import { runRemindersJob } from "./reminders.job";
import { createPgRemindersStore } from "./reminders.store";

function arg(name: string): string | null {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] ?? null : null;
}

function createPool(): Pool {
  const { url, ssl, sslRejectUnauthorized } = getEnv().database;
  if (!url) throw new Error("Falta DATABASE_URL");
  const { hostname, searchParams } = new URL(url);
  // Railway's private network is already encrypted
  const useSsl = process.env.DATABASE_SSL ? ssl : !hostname.endsWith(".railway.internal");
  const connectionString = searchParams.has("pgbouncer") ? url.replace(/pgbouncer=true&?/, "") : url;
  return new Pool({
    connectionString,
    ssl: useSsl ? { rejectUnauthorized: sslRejectUnauthorized } : undefined,
    max: 2,
    connectionTimeoutMillis: 15_000,
  });
}

function buildGateway(dryRun: boolean, session: string | null): WhatsAppGateway {
  if (dryRun) return new LoggingGateway();
  const gateway = whatsappGatewayFromEnv(session);
  if (!gateway) throw new Error("Falta WAHA_URL (ej. http://waha.railway.internal:3000)");
  return gateway;
}

async function main(): Promise<number> {
  const preview = process.env.REMINDERS_DRY_RUN === "true";
  const dryRun = preview || process.argv.includes("--dry-run");
  const force = preview || process.argv.includes("--force");
  const tenantId = arg("--tenant");
  if (force && !dryRun && !tenantId && !process.argv.includes("--all")) {
    console.error("--force envía fuera de la hora configurada: úsalo con --tenant <id> (o --all si de verdad es para todas)");
    return 1;
  }

  const minDelay = Number(process.env.REMINDERS_MIN_DELAY_MS ?? 4000);
  const maxDelay = Math.max(minDelay, Number(process.env.REMINDERS_MAX_DELAY_MS ?? 9000));
  buildGateway(dryRun, null); // fail early when WAHA_URL is missing

  if (dryRun) console.log("[reminders] modo prueba: no se envía ni se registra nada");

  const pool = createPool();
  try {
    const summary = await runRemindersJob({
      store: createPgRemindersStore(pool),
      now: new Date(),
      gatewayFor: (session) => buildGateway(dryRun, session),
      tenantId,
      force,
      delayMs: () => (dryRun ? 0 : minDelay + Math.random() * (maxDelay - minDelay)),
      dryRun,
    });
    return summary.failed > 0 ? 1 : 0;
  } finally {
    await pool.end().catch(() => {});
  }
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error) => {
    console.error("[reminders] error fatal:", error);
    process.exitCode = 1;
  });
