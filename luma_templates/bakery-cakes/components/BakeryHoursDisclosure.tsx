"use client";

import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { BakeryStoreStatusSummary } from "../utils/bakery-mapping";
import { useStoreStatus, type StoreHours } from "../../shared/useStoreStatus";
import styles from "./BakeryCatalogTemplate.module.css";

interface BakeryHoursDisclosureProps {
  tenant: StoreHours;
  groupedHours: string[];
  statusSummary: BakeryStoreStatusSummary;
}

export function BakeryHoursDisclosure({
  tenant,
  groupedHours,
  statusSummary: initialStatus,
}: BakeryHoursDisclosureProps) {
  const statusSummary = useStoreStatus(tenant, initialStatus);
  const [expanded, setExpanded] = useState(false);

  return (
    <div className={styles.footerHoursWrap}>
      {groupedHours.length > 0 ? (
        <button
          type="button"
          className={styles.footerHoursToggle}
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
        >
          <span className={styles.footerHoursStatus}>
            <span
              className={`${styles.statusDot} ${
                statusSummary.isOpen ? styles.statusDotOpen : styles.statusDotClosed
              }`}
              aria-hidden="true"
            />
            <span>{statusSummary.label}</span>
          </span>
          <span className={styles.footerHoursAction}>
            <span>Horarios</span>
            <ChevronDown
              size={15}
              strokeWidth={1.75}
              aria-hidden="true"
              className={expanded ? styles.chevronRotated : styles.chevronIdle}
            />
          </span>
        </button>
      ) : (
        <div className={styles.footerHoursStatus}>
          <span
            className={`${styles.statusDot} ${
              statusSummary.isOpen ? styles.statusDotOpen : styles.statusDotClosed
            }`}
            aria-hidden="true"
          />
          <span>{statusSummary.label}</span>
        </div>
      )}

      {expanded && groupedHours.length > 0 && (
        <ul className={styles.hoursList}>
          {groupedHours.map((line) => (
            <li key={line} className={styles.hoursRow}>
              <span className={styles.hoursTime}>{line}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
