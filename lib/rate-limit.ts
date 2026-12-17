/**
 * Lightweight in-memory sliding-window rate limiter.
 * Prevents brute-force and resource exhaustion per instance; for multi-instance scale,
 * back this interface with Redis / Upstash.
 */

interface RateLimitBucket {
  timestamps: number[];
}

const buckets = new Map<string, RateLimitBucket>();
const MAX_BUCKETS = 10_000;

function pruneBuckets(now: number, maxWindowMs: number) {
  if (buckets.size < MAX_BUCKETS) return;
  for (const [key, bucket] of buckets) {
    const fresh = bucket.timestamps.filter((ts) => now - ts < maxWindowMs);
    if (fresh.length === 0) {
      buckets.delete(key);
    } else {
      bucket.timestamps = fresh;
    }
    if (buckets.size < MAX_BUCKETS * 0.8) break;
  }
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function checkRateLimit(params: {
  namespace: string;
  key: string;
  limit: number;
  windowMs: number;
}): RateLimitResult {
  const now = Date.now();
  pruneBuckets(now, params.windowMs);

  const compositeKey = `${params.namespace}:${params.key}`;
  const existing = buckets.get(compositeKey);
  const recent = existing
    ? existing.timestamps.filter((ts) => now - ts < params.windowMs)
    : [];

  if (recent.length >= params.limit) {
    const oldest = recent[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + params.windowMs - now) / 1000)
    );
    buckets.set(compositeKey, { timestamps: recent });
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  recent.push(now);
  buckets.set(compositeKey, { timestamps: recent });
  return {
    allowed: true,
    remaining: Math.max(0, params.limit - recent.length),
    retryAfterSeconds: 0,
  };
}

export function extractClientIpFromHeaders(
  headerList: Pick<Headers, "get">
): string {
  const forwarded = headerList.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = headerList.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}
