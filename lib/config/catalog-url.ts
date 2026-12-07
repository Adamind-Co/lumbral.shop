const RAW_CATALOG_BASE_URL =
  process.env.NEXT_PUBLIC_CATALOG_BASE_URL ||
  process.env.NEXT_PUBLIC_APP_URL ||
  "luma.adamind.cloud";

export const CATALOG_BASE_DOMAIN = RAW_CATALOG_BASE_URL.replace(
  /^https?:\/\//,
  ""
).replace(/\/+$/, "");

export const CATALOG_PATH_PREFIX = (
  process.env.NEXT_PUBLIC_CATALOG_PATH_PREFIX ?? ""
).replace(/\/+$/, "");

const CATALOG_ORIGIN = /^https?:\/\//i.test(RAW_CATALOG_BASE_URL)
  ? RAW_CATALOG_BASE_URL.replace(/\/+$/, "")
  : `https://${CATALOG_BASE_DOMAIN}`;

/** Display URL without protocol, e.g. `luma.adamind.cloud/mi-negocio`. */
export function buildCatalogDisplayUrl(slug: string): string {
  return `${CATALOG_BASE_DOMAIN}${CATALOG_PATH_PREFIX}/${slug}`;
}

/** Full URL with protocol derived from `.env` (`NEXT_PUBLIC_CATALOG_BASE_URL` or `NEXT_PUBLIC_APP_URL`). */
export function buildCatalogFullUrl(slug: string): string {
  return `${CATALOG_ORIGIN}${CATALOG_PATH_PREFIX}/${slug}`;
}
