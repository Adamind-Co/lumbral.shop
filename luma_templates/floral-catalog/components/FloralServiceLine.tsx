"use client";

import React from "react";
import { Clock } from "lucide-react";
import type { LumaTenantContext } from "../../contracts";
import { useLiveNow } from "../../shared/useStoreStatus";
import { buildServiceLine } from "../utils/floral-mapping";
import styles from "./FloralCatalogTemplate.module.css";

interface FloralServiceLineProps {
  tenant: LumaTenantContext;
  initialParts: string[];
}

/**
 * Muestra información real de horario de hoy y ciudad de entrega en una sola línea sobria.
 */
export function FloralServiceLine({ tenant, initialParts }: FloralServiceLineProps) {
  const now = useLiveNow();
  const parts = now ? buildServiceLine(tenant, now) : initialParts;
  if (parts.length === 0) return null;

  return (
    <div className={styles.serviceLineWrap}>
      <div className={styles.serviceLineInner}>
        <Clock size={14} strokeWidth={1.5} aria-hidden="true" className={styles.serviceIcon} />
        <p className={styles.serviceText}>{parts.join(" · ")}</p>
      </div>
    </div>
  );
}
