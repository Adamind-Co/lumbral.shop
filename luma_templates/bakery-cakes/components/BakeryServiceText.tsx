"use client";

import type { LumaTenantContext } from "../../contracts";
import { useLiveNow } from "../../shared/useStoreStatus";
import { buildBakeryServiceParts } from "../utils/bakery-mapping";

interface BakeryServiceTextProps {
  tenant: LumaTenantContext;
  minLeadHours: number;
  initialParts: string[];
}

export function BakeryServiceText({ tenant, minLeadHours, initialParts }: BakeryServiceTextProps) {
  const now = useLiveNow();
  const parts = now ? buildBakeryServiceParts(tenant, minLeadHours, now).parts : initialParts;
  return <span>{parts.join(" · ")}</span>;
}
