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
          marginTop: 14,
          paddingTop: 14,
          borderTop: isDark
            ? "1px solid rgba(255, 255, 255, 0.1)"
            : "1px solid rgba(148, 163, 184, 0.2)",
          display: "flex",
          flexDirection: "column",
          gap: 10,
          fontSize: "0.75rem",
          lineHeight: 1.45,
        }}
      >
        <div style={{ color: isDark ? "#a1a1aa" : undefined, opacity: isDark ? 1 : 0.78 }}>
          © {currentYear} <strong style={{ color: isDark ? "#e4e4e7" : undefined }}>{tenant.name}</strong>
          {tenant.city ? ` · ${tenant.city}` : ""}. Todos los derechos reservados.
        </div>

        <div
          style={{
            paddingTop: 10,
            borderTop: isDark
              ? "1px solid rgba(255, 255, 255, 0.06)"
              : "1px solid rgba(148, 163, 184, 0.14)",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "8px 16px",
            fontSize: "0.72rem",
            color: isDark ? "#a1a1aa" : undefined,
            opacity: isDark ? 1 : 0.72,
          }}
        >
          <span>
            Catálogo impulsado por{" "}
            <a
              href="https://lumbral.store"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                color: "inherit",
                fontWeight: 600,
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
              minHeight: 32,
              color: isDark ? "#d4d4d8" : "inherit",
              fontWeight: 600,
              fontSize: "0.72rem",
              textDecoration: "underline",
              textUnderlineOffset: "3px",
              whiteSpace: "nowrap",
            }}
          >
            Crea tu tienda gratis
          </a>
        </div>
      </div>
    </>
  );
}
