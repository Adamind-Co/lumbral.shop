import { getEnv } from "@/lib/config/env";

export function isPrivateOrLocalHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().trim().replace(/^\[|\]$/g, "");
  if (
    !lower ||
    lower === "localhost" ||
    lower === "127.0.0.1" ||
    lower === "::1" ||
    lower === "::" ||
    lower === "0.0.0.0" ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal") ||
    lower.startsWith("fe80:") ||
    lower.startsWith("fc") ||
    lower.startsWith("fd") ||
    lower.startsWith("::ffff:")
  ) {
    return true;
  }

  // Block private & CGNAT IPv4 ranges
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(lower);
  if (ipv4Match) {
    const [, a, b] = ipv4Match.map(Number);
    if (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }

  return false;
}

function tryExtractHostname(rawUrl?: string | null): string | null {
  if (!rawUrl) return null;
  try {
    return new URL(rawUrl).hostname.toLowerCase();
  } catch {
    return null;
  }
}

export function isAllowedOgHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().trim();
  if (!lower || isPrivateOrLocalHostname(lower)) return false;

  const env = getEnv();
  const patterns = new Set<string>([
    "lumbral.shop",
    "www.lumbral.shop",
    "lumbral.store",
    "www.lumbral.store",
  ]);

  for (const host of env.security.imageRemoteHostnames) {
    const clean = host.toLowerCase().trim();
    if (clean) patterns.add(clean);
  }

  for (const candidateUrl of [
    env.storage.publicBaseUrl,
    env.storage.supabase.url,
    env.appUrl,
    env.auth.url,
  ]) {
    const host = tryExtractHostname(candidateUrl);
    if (host && host !== "localhost") {
      patterns.add(host);
    }
  }

  for (const pattern of patterns) {
    if (pattern.startsWith("*.")) {
      const suffix = pattern.slice(1);
      if (lower.endsWith(suffix) && lower.length > suffix.length) {
        return true;
      }
    } else if (lower === pattern) {
      return true;
    }
  }

  return false;
}
