"use client";

import React from "react";
import {
  COLOMBIAN_PAYMENT_METHODS,
  type FooterConfig,
  type PaymentMethodDefinition,
} from "@/lib/types/landing";
import { PaymentMethodLogo } from "./PaymentMethodLogo";

interface LumaPaymentMethodsBarProps {
  footerConfig?: FooterConfig | null;
  tone?: "light" | "warm" | "dark";
  title?: string;
  logoColor?: "original" | "white";
  surface?: "transparent" | "pill";
}

function PaymentMethodPill({
  method,
  logoColor,
  surface = "transparent",
}: {
  method: PaymentMethodDefinition;
  logoColor: LumaPaymentMethodsBarProps["logoColor"];
  surface?: LumaPaymentMethodsBarProps["surface"];
}) {
  const isPill = surface === "pill";
  return (
    <span
      data-payment-method={method.id}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        minHeight: isPill ? 34 : 40,
        padding: isPill ? "4px 10px" : undefined,
        borderRadius: isPill ? 6 : undefined,
        background: isPill ? "rgba(255, 255, 255, 0.96)" : undefined,
      }}
    >
      <PaymentMethodLogo
        method={method}
        width={isPill ? 84 : 100}
        height={isPill ? 20 : 52}
        color={logoColor}
      />
    </span>
  );
}

/**
 * Bloque estandarizado de medios de pago colombianos para el footer original de cada plantilla.
 * Soporta logos en PNG, WEBP, JPG, JPEG o SVG (con respaldo automático en generic.png).
 */
export function LumaPaymentMethodsBar({
  footerConfig,
  tone = "light",
  title = "Medios de pago aceptados",
  logoColor = "original",
  surface = "transparent",
}: LumaPaymentMethodsBarProps) {
  if (!footerConfig?.showPaymentMethods) return null;

  const catalog =
    footerConfig.catalogSnapshot && footerConfig.catalogSnapshot.length > 0
      ? footerConfig.catalogSnapshot
      : COLOMBIAN_PAYMENT_METHODS;

  const selectedSet = new Set(footerConfig.paymentMethods ?? []);
  const activeMethods = catalog.filter(
    (m) => m.isActive !== false && selectedSet.has(m.id)
  );

  if (activeMethods.length === 0) return null;

  const isDark = tone === "dark";

  return (
    <div
      data-luma-payment-methods="true"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 8,
        paddingTop: 14,
        borderTop: isDark
          ? "1px solid rgba(255, 255, 255, 0.1)"
          : "1px solid rgba(148, 163, 184, 0.18)",
      }}
    >
      <span
        style={{
          fontSize: "0.72rem",
          fontWeight: 700,
          letterSpacing: "0.06em",
          textTransform: "uppercase",
          opacity: 0.72,
        }}
      >
        {title}
      </span>
      <div style={{
        display: "flex",
        flexWrap: "wrap",
        gap: "12px 16px",
        alignItems: "center",
      }}>
        {activeMethods.map((method) => (
          <PaymentMethodPill
            key={method.id}
            method={method}
            logoColor={logoColor}
            surface={surface}
          />
        ))}
      </div>
    </div>
  );
}
