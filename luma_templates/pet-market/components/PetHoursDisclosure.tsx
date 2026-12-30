"use client";

import React, { useId, useRef, useState } from "react";
import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { ChevronDown } from "lucide-react";
import type { MotionLevel } from "@/lib/types/landing";
import type { StoreStatusSummary } from "../../shared/storeStatus";
import { useStoreStatus, type StoreHours } from "../../shared/useStoreStatus";
import styles from "./PetMarketTemplate.module.css";

gsap.registerPlugin(useGSAP);

interface PetHoursDisclosureProps {
  tenant: StoreHours;
  initialStatus: StoreStatusSummary;
  groupedHours: string[];
  motionLevel?: MotionLevel;
}

export function PetHoursDisclosure({
  tenant,
  initialStatus,
  groupedHours,
  motionLevel = "subtle",
}: PetHoursDisclosureProps) {
  const { isOpen, label: statusLabel } = useStoreStatus(tenant, initialStatus);
  const [expanded, setExpanded] = useState(false);
  const panelId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const hasHours = groupedHours.length > 0;

  useGSAP(
    () => {
      if (
        !expanded ||
        !listRef.current ||
        motionLevel === "none" ||
        typeof window.matchMedia !== "function"
      ) {
        return;
      }
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          listRef.current,
          { y: -6, autoAlpha: 0 },
          {
            y: 0,
            autoAlpha: 1,
            duration: 0.2,
            ease: "power2.out",
            clearProps: "transform,opacity,visibility",
          }
        );
      });
      return () => mm.revert();
    },
    { scope: containerRef, dependencies: [expanded, motionLevel], revertOnUpdate: true }
  );

  return (
    <div ref={containerRef} className={styles.footerHoursBlock}>
      <div className={styles.footerStatusRow}>
        <span
          className={`${styles.statusDot} ${
            isOpen ? styles.statusDotOpen : styles.statusDotClosed
          }`}
          aria-hidden="true"
        />
        <span>{statusLabel}</span>
      </div>

      {hasHours && (
        <>
          <button
            type="button"
            className={styles.footerHoursToggle}
            aria-expanded={expanded}
            aria-controls={panelId}
            onClick={() => setExpanded((v) => !v)}
          >
            <span>{expanded ? "Ocultar horarios" : "Ver horarios"}</span>
            <ChevronDown
              size={16}
              strokeWidth={2}
              aria-hidden="true"
              className={`${styles.footerHoursChevron} ${
                expanded ? styles.footerHoursChevronOpen : ""
              }`}
            />
          </button>

          {expanded && (
            <ul id={panelId} ref={listRef} className={styles.hoursList}>
              {groupedHours.map((line) => (
                <li key={line} className={styles.hoursGroupLine}>
                  {line}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
