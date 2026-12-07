import React from "react";
import type { LumaTenantContext } from "../contracts";
import { LumaLegalBar, type LumaLegalTenantInfo } from "./LumaLegalBar";

interface LumaCopyrightBarProps {
  tenant: LumaLegalTenantInfo | Pick<LumaTenantContext, "name" | "city">;
  tone?: "auto" | "dark";
}

/**
 * Barra inferior centralizada y obligatoria de copyright + promoción oficial de Lumbral.
 * Ninguna plantilla debe escribir su propio bloque de copyright; todas montan este componente
 * al cierre de su footer para garantizar atribución y promoción uniforme en toda la plataforma.
 */
export function LumaCopyrightBar({ tenant, tone = "auto" }: LumaCopyrightBarProps) {
  const currentYear = new Date().getFullYear();
  const isDark = tone === "dark";
  const legalTenant: LumaLegalTenantInfo = {
    name: tenant.name,
    city: tenant.city,
    address: "address" in tenant ? tenant.address : null,
    phone: "phone" in tenant ? tenant.phone : null,
    whatsappNumber: "whatsappNumber" in tenant ? tenant.whatsappNumber : null,
    whatsappUrl: "whatsappUrl" in tenant ? tenant.whatsappUrl : undefined,
    allowDelivery: "allowDelivery" in tenant ? tenant.allowDelivery : true,
    allowTakeout: "allowTakeout" in tenant ? tenant.allowTakeout : true,
    allowWhatsAppOrdering:
      "allowWhatsAppOrdering" in tenant ? tenant.allowWhatsAppOrdering : true,
    isMenuOnly: "isMenuOnly" in tenant ? tenant.isMenuOnly : false,
    websiteUrl: "websiteUrl" in tenant ? tenant.websiteUrl : null,
  };

  return (
    <>
      <LumaLegalBar tenant={legalTenant} tone={tone} />

      <div
        data-luma-copyright="true"
      style={{
        marginTop: 16,
        paddingTop: 16,
        borderTop: isDark
          ? "1px solid rgba(255, 255, 255, 0.12)"
          : "1px solid rgba(148, 163, 184, 0.2)",
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "10px 20px",
        fontSize: "0.75rem",
        lineHeight: 1.45,
      }}
    >
      <div style={{ opacity: 0.74 }}>
        © {currentYear} <strong>{tenant.name}</strong>
        {tenant.city ? ` · ${tenant.city}` : ""}. Todos los derechos reservados.
      </div>

      <div
        style={{
          display: "inline-flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 8,
        }}
      >
        <span style={{ opacity: 0.78 }}>
          Catálogo impulsado por{" "}
          <a
            href="https://lumbral.store"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              color: "inherit",
              fontWeight: 700,
              textDecoration: "underline",
              textUnderlineOffset: "2px",
            }}
          >
            Lumbral
          </a>{" "}
          by{" "}
          <a
            href="https://adamind.cloud"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              color: "inherit",
              fontWeight: 600,
              textDecoration: "underline",
              textUnderlineOffset: "2px",
            }}
          >
            Adamind Labs
          </a>
        </span>

        <a
          href="https://lumbral.store"
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
            padding: "3px 9px",
            borderRadius: 9999,
            border: isDark
              ? "1px solid rgba(255, 255, 255, 0.22)"
              : "1px solid rgba(15, 23, 42, 0.16)",
            background: isDark ? "rgba(255, 255, 255, 0.08)" : "rgba(15, 23, 42, 0.04)",
            color: "inherit",
            fontWeight: 700,
            fontSize: "0.7rem",
            textDecoration: "none",
            whiteSpace: "nowrap",
          }}
        >
          Crea tu tienda gratis ↗
        </a>
      </div>
    </div>
    </>
  );
}
