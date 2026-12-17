"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AlertTriangle, ShieldAlert, ArrowRight, X } from "lucide-react";
import { calculateSubscriptionTime } from "@/lib/subscription-utils";
import styles from "./SubscriptionGraceBanner.module.css";

interface Props {
  isLockedOut?: boolean;
  subscription?: {
    status?: string | null;
    currentPeriodStart?: Date | string | null;
    currentPeriodEnd?: Date | string | null;
    plan?: {
      key: string;
      label: string;
    } | null;
  } | null;
}

export function SubscriptionGraceBanner({ subscription, isLockedOut = false }: Props) {
  const [dismissed, setDismissed] = useState(false);

  if ((!isLockedOut && dismissed) || !subscription) return null;

  const planKey = subscription.plan?.key ?? "EMPRENDEDOR";
  const calc = calculateSubscriptionTime({
    currentPeriodStart: subscription.currentPeriodStart,
    currentPeriodEnd: subscription.currentPeriodEnd,
    status: subscription.status,
    planKey,
  });

  if (
    calc.urgencyStatus !== "GRACE_PERIOD" &&
    calc.urgencyStatus !== "EXPIRED" &&
    calc.urgencyStatus !== "SUSPENDED"
  ) {
    return null;
  }

  const isGrace = calc.urgencyStatus === "GRACE_PERIOD";
  const isDemo = planKey === "DEMO";
  const daysLeft = calc.daysRemainingInGrace ?? 7;

  return (
    <div
      className={`${styles.banner} ${isGrace ? styles["banner--warning"] : styles["banner--danger"]}`}
      role="alert"
    >
      <div className={styles.leftContent}>
        <div className={styles.iconWrapper}>
          {isGrace ? <AlertTriangle size={20} /> : <ShieldAlert size={20} />}
        </div>
        <div className={styles.textContent}>
          <h4 className={styles.title}>
            {isGrace
              ? "Periodo de gracia activo: Tu suscripción ha vencido"
              : isDemo
              ? "Tu período Demo ha finalizado"
              : "Suscripción suspendida: Periodo de gracia finalizado"}
          </h4>
          <p className={styles.description}>
            {isGrace
              ? `Tu cuenta dispone de un periodo de tolerancia de 7 días. Te quedan ${daysLeft} ${
                  daysLeft === 1 ? "día" : "días"
                } de gracia para renovar tu plan antes de pausar tu tienda.`
              : isDemo
              ? "Activa el Plan Emprendedor para mantener tu catálogo público y pedidos por WhatsApp activos."
              : "El periodo de tolerancia ha expirado. Renueva tu Plan Emprendedor para rehabilitar tu tienda."}
          </p>
        </div>
      </div>

      <div className={styles.actions}>
        <Link
          href="/dashboard/soporte"
          style={{
            fontSize: "0.8125rem",
            color: isGrace ? "#92400E" : "#991B1B",
            fontWeight: 500,
            textDecoration: "underline",
            whiteSpace: "nowrap",
          }}
        >
          Reportar novedad
        </Link>
        <Link href="/dashboard/plan" className={styles.renewBtn}>
          <span>{isGrace ? "Renovar suscripción" : "Activar plan"}</span>
          <ArrowRight size={14} />
        </Link>
        {!isLockedOut && (
          <button
            type="button"
            className={styles.dismissBtn}
            title="Descartar aviso temporalmente"
            onClick={() => setDismissed(true)}
          >
            <X size={16} />
          </button>
        )}
      </div>
    </div>
  );
}
