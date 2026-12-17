"use client";

import React from "react";
import { MessageCircle, CheckCircle2, Clock } from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
  calculateSubscriptionTime,
  formatCurrencyCOP,
  formatDateShort,
} from "@/lib/subscription-utils";
import type { PlanKey } from "@/lib/types";
import styles from "@/app/(dashboard)/configuraciones/page.module.css";

const LUMBRAL_WHATSAPP_NUMBER = (
  process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ||
  process.env.NEXT_PUBLIC_LUMBRAL_WHATSAPP_NUMBER ||
  process.env.NEXT_PUBLIC_RESTRO_WHATSAPP_NUMBER ||
  "573193035676"
).replace(/\D/g, "");

interface Props {
  currentPlan: PlanKey;
  planLabel?: string;
  priceMonthly?: number;
  customPriceCop?: number | null;
  subscriptionStatus?: string | null;
  currentPeriodEnd?: Date | string | null;
  restaurantName?: string;
  tenantSlug?: string;
}

export function SubscriptionPlansCard({
  currentPlan,
  planLabel,
  priceMonthly,
  customPriceCop = null,
  subscriptionStatus,
  currentPeriodEnd,
  restaurantName,
  tenantSlug,
}: Props) {
  const isDemo = currentPlan === "DEMO";
  const displayTitle = planLabel || (isDemo ? "Demo" : "Plan Emprendedor");
  const baseMonthly = typeof priceMonthly === "number" ? priceMonthly : 20000;
  const effectiveMonthly =
    !isDemo && typeof customPriceCop === "number" && customPriceCop >= 0
      ? customPriceCop
      : baseMonthly;
  const hasNegotiatedPrice =
    !isDemo && typeof customPriceCop === "number" && customPriceCop !== baseMonthly;

  const displayPrice =
    isDemo || effectiveMonthly === 0
      ? "Gratis (período de prueba)"
      : `${formatCurrencyCOP(effectiveMonthly)} COP / mes`;

  const calc = calculateSubscriptionTime({
    currentPeriodEnd,
    status: subscriptionStatus,
    planKey: currentPlan,
  });

  const endDateFormatted = formatDateShort(currentPeriodEnd);

  const badgeColors =
    calc.badgeVariant === "danger"
      ? { bg: "#FEE2E2", color: "#B91C1C" }
      : calc.badgeVariant === "warning"
      ? { bg: "#FEF3C7", color: "#B45309" }
      : calc.badgeVariant === "info"
      ? { bg: "#E0F2FE", color: "#0369A1" }
      : { bg: "#E6F4EA", color: "#0B3B2E" };

  const businessInfo = restaurantName
    ? `${restaurantName}${tenantSlug ? ` (/${tenantSlug})` : ""}`
    : "mi negocio";
  const whatsappUrl = `https://wa.me/${LUMBRAL_WHATSAPP_NUMBER}?text=${encodeURIComponent(
    isDemo
      ? `Hola equipo de Lumbral, tengo ${businessInfo} en Demo y quiero pasar al Plan Emprendedor.`
      : `Hola equipo de Lumbral, tengo ${businessInfo} y quiero renovar o consultar sobre mi Plan Emprendedor.`
  )}`;

  return (
    <div className={styles.card} id="planes">
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "10px",
          marginBottom: "8px",
        }}
      >
        <div>
          <h2 className={styles.cardTitle} style={{ margin: 0 }}>
            {displayTitle}
          </h2>
          <p style={{ margin: "4px 0 0", fontSize: "14px", fontWeight: 700, color: "#0B3B2E" }}>
            {displayPrice}
            {hasNegotiatedPrice && (
              <span
                style={{
                  marginLeft: 8,
                  fontSize: "11px",
                  fontWeight: 600,
                  color: "#475569",
                  background: "#E2E8F0",
                  padding: "2px 8px",
                  borderRadius: "9999px",
                }}
              >
                Tarifa especial acordada
              </span>
            )}
          </p>
        </div>
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: "4px 12px",
            borderRadius: "9999px",
            background: badgeColors.bg,
            color: badgeColors.color,
            fontSize: "12px",
            fontWeight: 700,
          }}
        >
          <Clock size={14} /> {calc.statusLabel}
        </span>
      </div>

      {endDateFormatted && (
        <p style={{ margin: "0 0 12px", fontSize: "13px", color: "#475569" }}>
          Vigencia hasta: <strong>{endDateFormatted}</strong>
        </p>
      )}

      <div
        style={{
          padding: "20px",
          borderRadius: "14px",
          border: "1px solid #E4E7EC",
          background: "#F6F7F9",
          display: "flex",
          flexDirection: "column",
          gap: "12px",
        }}
      >
        <div style={{ fontSize: "15px", fontWeight: 700, color: "#0F172A" }}>
          Incluido en tu tienda Lumbral:
        </div>
        <ul className={styles.planFeatures} style={{ margin: 0 }}>
          <li style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <CheckCircle2 size={16} color="#0B3B2E" /> Artículos y categorías ilimitadas en tu catálogo
          </li>
          <li style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <CheckCircle2 size={16} color="#0B3B2E" /> Plantillas profesionales y personalización visual
          </li>
          <li style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <CheckCircle2 size={16} color="#0B3B2E" /> Carrito directo a WhatsApp sin comisiones por venta
          </li>
          <li style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <CheckCircle2 size={16} color="#0B3B2E" /> Enlace público y código QR descargable
          </li>
        </ul>

        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={{ display: "inline-block", marginTop: "8px", textDecoration: "none", maxWidth: "280px" }}
        >
          <Button type="button" variant="primary" size="sm" fullWidth icon={<MessageCircle size={15} />}>
            {isDemo ? "Pasar a Plan Emprendedor" : "Renovar / Soporte Lumbral"}
          </Button>
        </a>
      </div>
    </div>
  );
}
