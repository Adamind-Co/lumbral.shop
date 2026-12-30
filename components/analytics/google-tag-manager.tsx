"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { isRecordablePath } from "@/lib/analytics/clarity-paths";
import { gtmZone, type GtmZone } from "@/lib/analytics/gtm-paths";

type GtmWindow = Window & { dataLayer?: Record<string, unknown>[] };

/** Zone of the page this browser document opened with; `null` when GTM may not run in it. */
let zone: GtmZone | null | undefined;
let started = false;

/** Google reads `document.referrer`, which could hold an appointment or password link. */
function cameFromSecretPage(): boolean {
  if (!document.referrer) return false;
  const referrer = new URL(document.referrer);
  return referrer.origin === window.location.origin && !isRecordablePath(referrer.pathname);
}

/** GTM can't be unloaded, so links that leave its zone do a full page load. */
function leaveWithFullLoad(event: MouseEvent) {
  if (event.defaultPrevented || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
  if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
  if (link.origin !== window.location.origin || gtmZone(link.pathname) === zone) return;
  event.preventDefault();
  window.location.assign(link.href);
}

/** Same for the back and forward buttons: runs before GTM's own listener. */
function reloadOutsideZone(event: PopStateEvent) {
  if (gtmZone(window.location.pathname) === zone) return;
  event.stopImmediatePropagation();
  window.location.reload();
}

function startGtm(containerIds: string[]) {
  window.addEventListener("click", leaveWithFullLoad, true);
  window.addEventListener("popstate", reloadOutsideZone, true);

  const gtmWindow = window as GtmWindow;
  gtmWindow.dataLayer = gtmWindow.dataLayer ?? [];
  gtmWindow.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
  // One start event for all containers: they share `dataLayer`, so a second one would count visits twice.
  for (const id of containerIds) {
    const script = document.createElement("script");
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(id)}`;
    document.head.appendChild(script);
  }
}

/**
 * Google Tag Manager on public pages only (see `gtmZone`). It does not start after an
 * in-app navigation from an excluded page, whose address would stay in the history.
 */
export function GoogleTagManager({ homeIds, storeIds }: { homeIds: string[]; storeIds: string[] }) {
  const pathname = usePathname();
  useEffect(() => {
    if (zone === undefined) zone = cameFromSecretPage() ? null : gtmZone(pathname);
    if (!zone || started) return;
    const ids = zone === "home" ? homeIds : storeIds;
    if (ids.length === 0) return;
    started = true;
    startGtm(ids);
  }, [homeIds, storeIds, pathname]);
  return null;
}
