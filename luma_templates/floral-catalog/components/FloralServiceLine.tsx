import React from "react";
import { Clock } from "lucide-react";
import styles from "./FloralCatalogTemplate.module.css";

interface FloralServiceLineProps {
  parts: string[];
}

/**
 * Muestra información real de horario de hoy y ciudad de entrega en una sola línea sobria.
 */
export function FloralServiceLine({ parts }: FloralServiceLineProps) {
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
