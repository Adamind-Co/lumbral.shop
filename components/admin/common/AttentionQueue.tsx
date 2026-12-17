"use client";

import React, { useState, useMemo } from "react";
import { AlertTriangle, Clock, CheckCircle2, ChevronDown, ChevronUp, Eye } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { calculateSubscriptionTime } from "@/lib/subscription-utils";
import type { TenantAdminSummary } from "@/lib/repositories/subscription-admin.repository";
import styles from "./AttentionQueue.module.css";

interface Props {
  tenants: TenantAdminSummary[];
  onConvertDemo?: (tenant: TenantAdminSummary) => void;
  onExtend: (tenant: TenantAdminSummary) => void;
  onEditDates: (tenant: TenantAdminSummary) => void;
  onOpenDetail?: (tenant: TenantAdminSummary) => void;
  title?: string;
  maxInitial?: number;
}

interface AttentionItem {
  tenant: TenantAdminSummary;
  priority: 1 | 2 | 3 | 4;
  severity: "danger" | "warning" | "info";
  reason: string;
  timeLabel: string;
  actionType: "convert" | "extend" | "dates";
}

export function AttentionQueue({
  tenants,
  onConvertDemo,
  onExtend,
  onEditDates,
  onOpenDetail,
  title = "Requieren atención",
  maxInitial = 5,
}: Props) {
  const [isExpanded, setIsExpanded] = useState(false);

  const attentionItems = useMemo(() => {
    const items: AttentionItem[] = [];
    const now = new Date();

    tenants.forEach((t) => {
      const sub = t.subscription;
      if (!sub) return;

      const isDemo = sub.plan.key === "DEMO";
      const calc = calculateSubscriptionTime({
        currentPeriodStart: sub.currentPeriodStart,
        currentPeriodEnd: sub.currentPeriodEnd,
        status: sub.status,
        planKey: sub.plan.key,
        referenceDate: now,
      });

      if (calc.urgencyStatus === "EXPIRED" || calc.urgencyStatus === "SUSPENDED") {
        items.push({
          tenant: t,
          priority: 1,
          severity: "danger",
          reason:
            calc.urgencyStatus === "SUSPENDED"
              ? "Tienda bloqueada"
              : isDemo
              ? "Demo vencido — listo para activar pago"
              : "Plan vencido — requiere renovación",
          timeLabel: calc.statusLabel,
          actionType: isDemo && onConvertDemo ? "convert" : "extend",
        });
      } else if (calc.urgencyStatus === "GRACE_PERIOD") {
        items.push({
          tenant: t,
          priority: 2,
          severity: "warning",
          reason: `En periodo de gracia (${calc.daysRemainingInGrace ?? 0}d restantes)`,
          timeLabel: calc.statusLabel,
          actionType: "extend",
        });
      } else if (calc.urgencyStatus === "EXPIRING_SOON") {
        items.push({
          tenant: t,
          priority: 2,
          severity: "warning",
          reason: isDemo ? "Demo próximo a vencer" : "Suscripción próxima a vencer",
          timeLabel: calc.statusLabel,
          actionType: isDemo && onConvertDemo ? "convert" : "extend",
        });
      } else if (calc.urgencyStatus === "NOT_CONFIGURED") {
        items.push({
          tenant: t,
          priority: 3,
          severity: "warning",
          reason: "Sin fecha de vencimiento configurada",
          timeLabel: "Sin fechas",
          actionType: "dates",
        });
      }
    });

    return items.sort((a, b) => a.priority - b.priority);
  }, [tenants, onConvertDemo]);

  if (attentionItems.length === 0) {
    return (
      <div className={styles.container}>
        <div className={styles.emptyCard}>
          <CheckCircle2 size={16} />
          <span>Todo al día — Sin vencimientos urgentes.</span>
        </div>
      </div>
    );
  }

  const displayedItems = isExpanded ? attentionItems : attentionItems.slice(0, maxInitial);

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div className={styles.headerTitleGroup}>
          <span className={styles.headerIcon}>
            <AlertTriangle size={15} />
          </span>
          <h3 className={styles.title}>{title}</h3>
          <span className={styles.countBadge}>{attentionItems.length}</span>
        </div>

        {attentionItems.length > maxInitial && (
          <button
            type="button"
            className={styles.expandBtn}
            onClick={() => setIsExpanded(!isExpanded)}
          >
            <span>{isExpanded ? "Ver menos" : `Ver todos (${attentionItems.length})`}</span>
            {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        )}
      </div>

      <div className={styles.list}>
        {displayedItems.map((item) => (
          <div key={item.tenant.id} className={styles.item}>
            <div className={styles.itemLeft}>
              <span className={`${styles.urgencyDot} ${styles[`urgencyDot--${item.severity}`]}`} />
              <div className={styles.tenantInfo}>
                <div className={styles.tenantNameRow}>
                  <span className={styles.tenantName}>{item.tenant.name}</span>
                  <span className={styles.planTag}>{item.tenant.subscription?.plan.label}</span>
                </div>
                <span className={styles.reasonText}>{item.reason}</span>
              </div>
            </div>

            <div className={styles.itemCenter}>
              <span className={`${styles.timeRemaining} ${styles[`timeRemaining--${item.severity}`]}`}>
                <Clock size={12} />
                {item.timeLabel}
              </span>
            </div>

            <div className={styles.itemActions}>
              {item.actionType === "convert" && onConvertDemo ? (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => onConvertDemo(item.tenant)}
                >
                  Activar pago
                </Button>
              ) : item.actionType === "extend" ? (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => onExtend(item.tenant)}
                >
                  Renovar
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onEditDates(item.tenant)}
                >
                  Fechas
                </Button>
              )}

              {onOpenDetail && (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Eye size={13} />}
                  onClick={() => onOpenDetail(item.tenant)}
                >
                  Ficha
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
