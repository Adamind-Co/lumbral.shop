"use client";

import { useIsStoreOpen, type StoreHours } from "../useStoreStatus";

/** Open/closed text for server-rendered templates. */
export function StoreOpenText({ tenant, open, closed }: { tenant: StoreHours; open: string; closed: string }) {
  return <>{useIsStoreOpen(tenant) ? open : closed}</>;
}
