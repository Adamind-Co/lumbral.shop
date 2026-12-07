"use client";

import React from "react";
import { MessageCircle, CheckCircle2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { formatCurrencyCOP } from "@/lib/subscription-utils";
import type { PlanKey } from "@/lib/types";
import styles from "@/app/(dashboard)/configuraciones/page.module.css";

const LUMA_WHATSAPP_NUMBER =
  (process.env.NEXT_PUBLIC_RESTRO_WHATSAPP_NUMBER || "573193035676").replace(/\D/g, "");

interface Props {
  currentPlan: PlanKey;
  planLabel?: string;
  priceMonthly?: number;
  restaurantName?: string;
  tenantSlug?: string;
}

export function SubscriptionPlansCard({
  planLabel,
  priceMonthly,
  restaurantName,
  tenantSlug,
}: Props) {
  const displayTitle = planLabel ? `Plan ${planLabel}` : "Plan Lumbral Emprendedor — Acceso Total";
  const displayPrice =
    typeof priceMonthly === "number"
      ? priceMonthly === 0
        ? "Gratis ($0 COP / mes)"
        : `${formatCurrencyCOP(priceMonthly)} COP / mes`
      : "$20.000 COP / mes";

  const businessInfo = restaurantName
    ? `${restaurantName}${tenantSlug ? ` (${tenantSlug})` : ""}`
    : "mi negocio";
  const whatsappUrl = `https://wa.me/${LUMA_WHATSAPP_NUMBER}?text=${encodeURIComponent(
    `Hola equipo de Luma, tengo ${businessInfo} y quiero soporte o ajustes en mi cuenta.`
  )}`;

  return (
    <div className={styles.card} id="planes">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "10px", marginBottom: "8px" }}>
        <div>
          <h2 className={styles.cardTitle} style={{ margin: 0 }}>
            {displayTitle}
          </h2>
          <p style={{ margin: "4px 0 0", fontSize: "14px", fontWeight: 700, color: "#4338CA" }}>
            {displayPrice}
          </p>
        </div>
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: "4px 12px",
            borderRadius: "9999px",
            background: "#EEF2FF",
            color: "#4338CA",
            fontSize: "12px",
            fontWeight: 700,
          }}
        >
          <Sparkles size={14} /> ACTIVO
        </span>
      </div>

      <p className={styles.cardSub}>
        Tu cuenta tiene acceso completo y sin restricciones a todas las herramientas de Luma para hacer crecer tu negocio.
      </p>

      <div
        style={{
          padding: "20px",
          borderRadius: "14px",
          border: "1.5px solid #C7D2FE",
          background: "linear-gradient(135deg, #FFFFFF 0%, #EEF2FF 100%)",
          display: "flex",
          flexDirection: "column",
          gap: "12px",
        }}
      >
        <div style={{ fontSize: "15px", fontWeight: 700, color: "#0F172A" }}>
          Todo incluido en tu suscripción:
        </div>
        <ul className={styles.planFeatures} style={{ margin: 0 }}>
          <li style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <CheckCircle2 size={16} color="#4F46E5" /> Artículos y categorías ilimitadas en tu catálogo
          </li>
          <li style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <CheckCircle2 size={16} color="#4F46E5" /> Todos los temas, paletas y personalización de portada
          </li>
          <li style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <CheckCircle2 size={16} color="#4F46E5" /> Carrito directo a WhatsApp sin comisiones por venta
          </li>
          <li style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <CheckCircle2 size={16} color="#4F46E5" /> Enlace público y código QR descargable
          </li>
        </ul>

        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={{ display: "inline-block", marginTop: "8px", textDecoration: "none", maxWidth: "280px" }}
        >
          <Button type="button" variant="primary" size="sm" fullWidth icon={<MessageCircle size={15} />}>
            Hablar con soporte Luma
          </Button>
        </a>
      </div>
    </div>
  );
}
