import { isReservedSlug } from "@/lib/slug";

export type GtmZone = "home" | "store";

/**
 * Where Google Tag Manager may run: the Lumbral home page and each store's catalog,
 * product and booking pages. Everything else is `null` by default, so a new private
 * page is never measured by accident.
 */
export function gtmZone(pathname: string): GtmZone | null {
  if (pathname === "/") return "home";
  const [slug, section, item, ...rest] = pathname.replace(/^\/|\/$/g, "").split("/");
  if (isReservedSlug(slug) || rest.length > 0) return null;
  if (section === undefined) return "store";
  if (section === "agendar") return item === undefined ? "store" : null;
  return (section === "a" || section === "articulo") && item ? "store" : null;
}
