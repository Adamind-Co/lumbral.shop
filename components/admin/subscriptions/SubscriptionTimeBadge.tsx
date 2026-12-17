"use client";

import React from "react";
import { calculateSubscriptionTime, type SubscriptionTimeCalculation } from "@/lib/subscription-utils";
import styles from "./SubscriptionTimeBadge.module.css";
import { Clock, AlertTriangle, CheckCircle2, ShieldAlert, Infinity as InfinityIcon } from "lucide-react";

interface Props {
  start?: Date | string | null;
  end?: Date | string | null;
  status?: string | null;
  planKey?: string | null;
  showProgress?: boolean;
}

export function SubscriptionTimeBadge({
  start,
  end,
  status,
  planKey,
  showProgress = true,
}: Props) {
  const calc = calculateSubscriptionTime({
    currentPeriodStart: start,
    currentPeriodEnd: end,
    status,
    planKey,
  });

  const getIcon = (urgency: SubscriptionTimeCalculation["urgencyStatus"]) => {
    switch (urgency) {
      case "UNLIMITED":
        return <InfinityIcon size={13} className={styles.icon} />;
      case "ACTIVE":
        return <CheckCircle2 size={13} className={styles.icon} />;
      case "EXPIRING_SOON":
        return <Clock size={13} className={styles.icon} />;
      case "GRACE_PERIOD":
      case "EXPIRED":
        return <AlertTriangle size={13} className={styles.icon} />;
      case "SUSPENDED":
        return <ShieldAlert size={13} className={styles.icon} />;
      default:
        return <Clock size={13} className={styles.icon} />;
    }
  };

  return (
    <div className={styles.container}>
      <div className={`${styles.badge} ${styles[`badge--${calc.badgeVariant}`]}`}>
        {getIcon(calc.urgencyStatus)}
        <span className={styles.label}>{calc.statusLabel}</span>
      </div>

      {showProgress && calc.urgencyStatus !== "UNLIMITED" && calc.urgencyStatus !== "NOT_CONFIGURED" && (
        <div className={styles.progressTrack} title={`${calc.percentElapsed}% transcurrido`}>
          <div
            className={`${styles.progressBar} ${styles[`progressBar--${calc.badgeVariant}`]}`}
            style={{ width: `${Math.min(100, Math.max(4, calc.percentElapsed))}%` }}
          />
        </div>
      )}
    </div>
  );
}
