"use client";

import { useSyncExternalStore } from "react";
import type { LumaTenantContext } from "../contracts";
import { getStoreStatusSummary, type StoreStatusSummary } from "./storeStatus";

const MINUTE = 60_000;

function subscribe(listener: () => void) {
  const timer = setInterval(listener, 15_000);
  document.addEventListener("visibilitychange", listener);
  window.addEventListener("pageshow", listener);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", listener);
    window.removeEventListener("pageshow", listener);
  };
}

const currentMinute = () => Math.floor(Date.now() / MINUTE);

/**
 * Visitor's current time, or null while the page still shows the server HTML.
 *
 * Store pages are cached (ISR): the server's "now" is when the page was built,
 * maybe hours ago. Anything that depends on the time must use this hook.
 */
export function useLiveNow(): Date | null {
  const minute = useSyncExternalStore<number | null>(subscribe, currentMinute, () => null);
  return minute === null ? null : new Date(minute * MINUTE);
}

export type StoreHours = Pick<LumaTenantContext, "businessHours" | "isStoreOpen" | "timezone">;

/** `initial` is what the server rendered, so hydration matches the cached HTML. */
export function useStoreStatus(tenant: StoreHours, initial: StoreStatusSummary): StoreStatusSummary {
  const now = useLiveNow();
  return now
    ? getStoreStatusSummary(tenant.businessHours, tenant.isStoreOpen, tenant.timezone || "America/Bogota", now)
    : initial;
}

export function useIsStoreOpen(tenant: StoreHours): boolean {
  return useStoreStatus(tenant, { isOpen: tenant.isStoreOpen, label: "", minutesToClose: null }).isOpen;
}
