/**
 * Entry point for the reminders cron (Railway cron service, hourly).
 *
 *   npx tsx workers/reminders/run.ts            # normal hourly run
 *   npx tsx workers/reminders/run.ts --dry-run  # print messages, send nothing, write nothing
 *   npx tsx workers/reminders/run.ts --force --tenant <id>   # send now, ignoring the hour
 *
 * Exits 0 on success, 1 when messages failed (Railway then shows the run as failed).
 */
import "dotenv/config";
import { prisma, pgPool } from "@/lib/prisma";
import { LoggingGateway, type WhatsAppGateway } from "@/lib/modules/whatsapp/gateway";
import { WahaGateway } from "@/lib/modules/whatsapp/waha.gateway";
import { runRemindersJob } from "./reminders.job";

function arg(name: string): string | null {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] ?? null : null;
}

function buildGateway(dryRun: boolean): WhatsAppGateway {
  if (dryRun) return new LoggingGateway();
  const baseUrl = process.env.WAHA_URL?.trim();
  if (!baseUrl) throw new Error("Falta WAHA_URL (ej. http://waha.railway.internal:3000)");
  return new WahaGateway({
    baseUrl,
    apiKey: process.env.WAHA_API_KEY?.trim() || undefined,
    session: process.env.WAHA_SESSION?.trim() || "default",
  });
}

async function main(): Promise<number> {
  const dryRun = process.argv.includes("--dry-run");
  const force = process.argv.includes("--force");
  const tenantId = arg("--tenant");
  if (force && !tenantId && !process.argv.includes("--all")) {
    console.error("--force envía fuera de la hora configurada: úsalo con --tenant <id> (o --all si de verdad es para todas)");
    return 1;
  }

  const minDelay = Number(process.env.REMINDERS_MIN_DELAY_MS ?? 4000);
  const maxDelay = Math.max(minDelay, Number(process.env.REMINDERS_MAX_DELAY_MS ?? 9000));
  const gateway = buildGateway(dryRun);

  if (dryRun) console.log("[reminders] modo prueba: no se envía ni se registra nada");

  const summary = await runRemindersJob({
    now: new Date(),
    gateway,
    tenantId,
    force,
    delayMs: () => (dryRun ? 0 : minDelay + Math.random() * (maxDelay - minDelay)),
    dryRun,
  });
  return summary.failed > 0 ? 1 : 0;
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error) => {
    console.error("[reminders] error fatal:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect().catch(() => {});
    await pgPool.end().catch(() => {});
  });
