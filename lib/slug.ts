/**
 * Reserved route segments that cannot be used as store slugs.
 */
export const RESERVED_SLUGS = new Set([
  "dashboard",
  "login",
  "register",
  "onboarding",
  "api",
  "a",
  "preview",
  "restaurant",
  "reset-password",
  "forgot-password",
  "mail",
  "overview",
  "catalogo",
  "menu",
  "landing",
  "analytics",
  "analitica",
  "configuraciones",
  "settings",
  "support",
  "soporte",
  "terms",
  "privacy",
  "legal",
  "help",
  "admin",
  "robots.txt",
  "sitemap.xml",
  "favicon.ico",
  "images",
  "luma-platform",
  "lumbral-platform",
  // Future platform modules and marketing pages (each store owns /{slug}/{module})
  "citas",
  "reservas",
  "agenda",
  "blog",
  "ayuda",
  "contacto",
  "planes",
  "precios",
  "pricing",
  "nosotros",
  "about",
  "tienda",
  "tiendas",
  "store",
  "stores",
  "shop",
  // Subdomain labels: *.lumbral.shop redirects to /{label}, so these must never be store slugs
  "www",
  "app",
  "mail",
  "smtp",
  "cdn",
  "static",
  "assets",
  "status",
  "docs",
  "dev",
  "staging",
  "test",
]);

export function isReservedSlug(slug: string): boolean {
  const normalized = slug.trim().toLowerCase();
  return !normalized || RESERVED_SLUGS.has(normalized);
}

/**
 * Normalizes a string into a short, readable URL-safe slug.
 */
export function slugifyText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72)
    .replace(/-+$/g, "");
}

/**
 * Generates a short, descriptive slug for a product.
 * Falls back to fallbackId only if the product name has no alphanumeric characters.
 */
export function buildProductSlug(name: string, fallbackId?: string): string {
  const clean = slugifyText(name);
  if (clean.length > 0) return clean;
  return fallbackId ? slugifyText(fallbackId) || fallbackId : "articulo";
}

/**
 * Ensures slug uniqueness within a tenant's catalog by appending -2, -3, etc. on collision.
 */
export function ensureUniqueProductSlug(
  baseName: string,
  existingSlugs: Iterable<string>,
  fallbackId?: string
): string {
  const base = buildProductSlug(baseName, fallbackId);
  const taken = new Set<string>();
  for (const s of existingSlugs) {
    if (s) taken.add(s.trim().toLowerCase());
  }

  if (!taken.has(base.toLowerCase())) {
    return base;
  }

  let counter = 2;
  while (taken.has(`${base}-${counter}`.toLowerCase())) {
    counter += 1;
  }
  return `${base}-${counter}`;
}

/**
 * Resolves a product by its explicit slug, computed slug, slug+shortId suffix, or exact ID.
 */
export function findCatalogItemBySlug<
  T extends { id: string; name: string; slug?: string | null }
>(items: T[], productSlug: string | null | undefined): T | null {
  if (!productSlug) return null;
  let decoded = productSlug;
  try {
    decoded = decodeURIComponent(productSlug);
  } catch {
    decoded = productSlug;
  }
  const normalized = decoded.trim().toLowerCase();
  if (!normalized) return null;

  return (
    items.find((item) => item.slug?.trim().toLowerCase() === normalized) ??
    items.find((item) => buildProductSlug(item.name, item.id) === normalized) ??
    items.find(
      (item) =>
        `${buildProductSlug(item.name, item.id)}-${item.id.slice(0, 4).toLowerCase()}` ===
        normalized
    ) ??
    items.find((item) => item.id.toLowerCase() === normalized) ??
    null
  );
}
