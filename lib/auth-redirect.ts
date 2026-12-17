/**
 * Validates an optional post-login redirect target so open redirects (external hosts,
 * protocol-relative URLs, or auth-loop routes) are rejected and replaced with a safe
 * internal path.
 */
export function resolveSafeRedirectPath(
  candidate: string | null | undefined,
  fallback = "/dashboard/inicio"
): string {
  if (!candidate) return fallback;
  const trimmed = candidate.trim();
  if (!trimmed.startsWith("/")) return fallback;
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return fallback;

  // Reject control characters or scheme injections inside path
  if (/[\r\n\0]/.test(trimmed)) return fallback;

  // Verify URL parsing against a dummy local origin resolves to the exact same origin
  try {
    const parsed = new URL(trimmed, "https://lumbral.local");
    if (parsed.origin !== "https://lumbral.local") return fallback;
    const normalized = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    if (
      normalized === "/login" ||
      normalized.startsWith("/login?") ||
      normalized.startsWith("/register")
    ) {
      return fallback;
    }
    return normalized;
  } catch {
    return fallback;
  }
}
