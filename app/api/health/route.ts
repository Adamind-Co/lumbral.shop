import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/observability/logger";

export const dynamic = "force-dynamic";

const HEALTH_TIMEOUT_MS = 3000;

export async function GET() {
  const startedAt = Date.now();
  const timestamp = new Date().toISOString();
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error("Database healthcheck timeout"));
        }, HEALTH_TIMEOUT_MS);
      }),
    ]);

    const latencyMs = Date.now() - startedAt;
    return NextResponse.json(
      {
        status: "ok",
        db: "ok",
        latencyMs,
        timestamp,
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch (error) {
    const latencyMs = Date.now() - startedAt;
    logger.error("healthcheck.db_failed", {
      latencyMs,
      error,
    });
    return NextResponse.json(
      {
        status: "degraded",
        db: "error",
        timestamp,
      },
      {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      }
    );
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}
