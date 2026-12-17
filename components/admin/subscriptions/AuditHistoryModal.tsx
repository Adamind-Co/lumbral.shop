"use client";

import React, { useEffect, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { formatDateTime, formatCurrencyCOP } from "@/lib/subscription-utils";
import { getSubscriptionAuditHistoryAction } from "@/app/actions/admin-subscriptions";
import { SleekSpinner } from "@/components/ui/SleekSpinner";
import styles from "./AuditHistoryModal.module.css";
import {
  History,
  CalendarCheck,
  ArrowRightLeft,
  Sliders,
  DollarSign,
  Info,
  Sparkles,
} from "lucide-react";
import type { TenantAdminSummary } from "@/lib/repositories/subscription-admin.repository";

interface Props {
  tenant: TenantAdminSummary | null;
  isOpen: boolean;
  onClose: () => void;
}

interface AuditEvent {
  id: string;
  createdAt: string;
  type: string;
  amount: number | null;
  currency: string;
  fromPlanKey: string | null;
  toPlanKey: string | null;
  note: string | null;
  metadata: Record<string, unknown> | null;
}

export function AuditHistoryModal({ tenant, isOpen, onClose }: Props) {
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    if (tenant?.subscription?.id && isOpen) {
      setLoading(true);
      getSubscriptionAuditHistoryAction(tenant.subscription.id)
        .then((res) => {
          if (res.success && res.data) {
            setEvents(res.data);
          }
        })
        .finally(() => {
          setLoading(false);
        });
    }
  }, [tenant, isOpen]);

  if (!tenant || !tenant.subscription) return null;

  const getEventBadge = (type: string) => {
    switch (type) {
      case "DEMO_CONVERTED":
        return { label: "DEMO → PAGO", variant: "success", icon: <Sparkles size={13} /> };
      case "DEMO_EXTENDED":
        return { label: "DEMO EXTENDIDO", variant: "info", icon: <CalendarCheck size={13} /> };
      case "TRIAL_STARTED":
        return { label: "INICIO DEMO", variant: "info", icon: <CalendarCheck size={13} /> };
      case "SUBSCRIPTION_RENEWED":
        return { label: "RENOVACIÓN", variant: "success", icon: <CalendarCheck size={13} /> };
      case "PLAN_CHANGED":
        return { label: "CAMBIO DE PLAN", variant: "info", icon: <ArrowRightLeft size={13} /> };
      case "DATES_MANUALLY_UPDATED":
        return { label: "AJUSTE DE FECHAS", variant: "warning", icon: <History size={13} /> };
      case "TENANT_STATUS_CHANGED":
        return { label: "ESTADO TIENDA", variant: "warning", icon: <Sliders size={13} /> };
      case "PAYMENT_SUCCESS":
        return { label: "PAGO REGISTRADO", variant: "success", icon: <DollarSign size={13} /> };
      default:
        return { label: type, variant: "neutral", icon: <Info size={13} /> };
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Historial de movimientos"
      size="lg"
      isLoading={loading}
    >
      <div className={styles.container}>
        <div className={styles.headerBanner}>
          <div className={styles.bannerInfo}>
            <span className={styles.tenantName}>{tenant.name}</span>
            <span className={styles.bannerSub}>/{tenant.slug}</span>
          </div>
          <span className={styles.eventsCountBadge}>
            {events.length} {events.length === 1 ? "evento" : "eventos"}
          </span>
        </div>

        {loading ? (
          <div className={styles.loadingContainer}>
            <SleekSpinner size="lg" color="primary" />
            <p>Cargando historial...</p>
          </div>
        ) : events.length === 0 ? (
          <div className={styles.emptyContainer}>
            <History size={32} className={styles.emptyIcon} />
            <p>Sin movimientos registrados todavía.</p>
          </div>
        ) : (
          <div className={styles.timeline}>
            {events.map((ev) => {
              const badge = getEventBadge(ev.type);

              return (
                <div key={ev.id} className={styles.timelineItem}>
                  <div className={styles.timelineMarker}>
                    <div className={`${styles.markerDot} ${styles[`markerDot--${badge.variant}`]}`}>
                      {badge.icon}
                    </div>
                    <div className={styles.markerLine} />
                  </div>

                  <div className={styles.timelineContent}>
                    <div className={styles.eventHeader}>
                      <span className={`${styles.typeBadge} ${styles[`typeBadge--${badge.variant}`]}`}>
                        {badge.label}
                      </span>
                      <span className={styles.timestamp}>{formatDateTime(ev.createdAt)}</span>
                    </div>

                    {ev.fromPlanKey && ev.toPlanKey && ev.fromPlanKey !== ev.toPlanKey && (
                      <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "#0B3B2E", marginBottom: 4 }}>
                        {ev.fromPlanKey} → {ev.toPlanKey}
                      </div>
                    )}

                    {ev.note && <p className={styles.eventNote}>{ev.note}</p>}

                    {ev.amount != null && ev.amount > 0 && (
                      <div className={styles.amountPill}>
                        Monto: <strong>{formatCurrencyCOP(ev.amount)}</strong>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className={styles.footer}>
          <Button variant="secondary" onClick={onClose}>
            Cerrar
          </Button>
        </div>
      </div>
    </Modal>
  );
}
