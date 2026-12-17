export const CANONICAL_HOST = "lumbral.shop";

export const REDIRECT_SOURCE_HOSTS = new Set([
  "lumbral.store",
  "www.lumbral.store",
]);

/**
 * Extracts normalized hostname (without port) from `x-forwarded-host` or `host`,
 * and returns the canonical HTTPS URL only for `lumbral.store` alias hosts.
 * Apex <-> www redirects for `lumbral.shop` are delegated to the hosting edge (Vercel)
 * to avoid redirect loops.
 */
export function resolveCanonicalRedirectUrl(
  url: URL,
  hostHeader: string | null
): string | null {
  if (!hostHeader) return null;

  const firstHost = hostHeader.split(",")[0]?.trim().toLowerCase() ?? "";
  if (!firstHost) return null;

  const hostname = firstHost.replace(/:\d+$/, "");
  if (!REDIRECT_SOURCE_HOSTS.has(hostname)) {
    return null;
  }

  return `https://${CANONICAL_HOST}${url.pathname}${url.search}`;
}
