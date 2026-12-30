"use client";

import React, { useState } from "react";
import { ChevronDown, Clock } from "lucide-react";
import type { FormattedHourRow, StoreStatusSummary } from "../utils/formatHours";
import { useStoreStatus, type StoreHours } from "../../shared/useStoreStatus";
import styles from "./UrbanCatalogTemplate.module.css";

interface LiveStatusProps {
  tenant: StoreHours;
  initial: StoreStatusSummary;
}

function LiveStatus({ tenant, initial }: LiveStatusProps) {
  const { isOpen, label } = useStoreStatus(tenant, initial);
  return (
    <>
      <span
        className={`${styles.statusDot} ${isOpen ? styles.statusDotOpen : styles.statusDotClosed}`}
        aria-hidden="true"
      />
      <span>{label}</span>
    </>
  );
}

interface UrbanHoursDisclosureProps {
  hoursRows: FormattedHourRow[];
  variant: "drawer" | "footer";
  status?: LiveStatusProps;
}

/**
 * Control discreto de estado y horarios:
 * en el footer une el punto de estado + próxima apertura con "Consultar horarios"
 * en un solo bloque táctil de al menos 44px.
 */
export function UrbanHoursDisclosure({
  hoursRows,
  variant,
  status,
}: UrbanHoursDisclosureProps) {
  const [expanded, setExpanded] = useState(false);

  const isDrawer = variant === "drawer";
  const hasHours = hoursRows.length > 0;

  if (!hasHours && !status) return null;

  return (
    <div className={isDrawer ? styles.drawerHoursWrap : styles.footerHoursWrap}>
      {hasHours ? (
        <button
          type="button"
          className={isDrawer ? styles.drawerHoursToggle : styles.footerHoursToggle}
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
        >
          <span className={styles.hoursToggleLabel}>
            {status ? (
              <>
                <LiveStatus {...status} />
              </>
            ) : (
              <>
                <Clock size={14} strokeWidth={1.75} aria-hidden="true" />
                <span>Consultar horarios</span>
              </>
            )}
          </span>
          <span className={styles.hoursToggleAction}>
            {status && !isDrawer && (
              <span className={styles.hoursActionHint}>Horarios</span>
            )}
            <ChevronDown
              size={15}
              strokeWidth={1.75}
              aria-hidden="true"
              className={expanded ? styles.chevronRotated : styles.chevronIdle}
            />
          </span>
        </button>
      ) : (
        status && (
          <div className={styles.footerStatusStatic}>
            <LiveStatus {...status} />
          </div>
        )
      )}

      {expanded && hasHours && (
        <div className={isDrawer ? styles.drawerHoursGrid : styles.footerHoursList}>
          {hoursRows.map((row) => (
            <div
              key={row.dayLabel}
              className={isDrawer ? styles.drawerHourItem : styles.footerHourRow}
            >
              <span className={isDrawer ? undefined : styles.footerHourDay}>
                {row.dayLabel}
              </span>
              <span
                className={
                  isDrawer
                    ? undefined
                    : row.isClosed
                      ? styles.footerHourClosed
                      : styles.footerHourTime
                }
              >
                {row.hoursLabel}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
