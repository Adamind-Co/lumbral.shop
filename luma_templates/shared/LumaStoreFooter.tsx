import React from "react";
import { MapPin, MessageCircle } from "lucide-react";
import type { LumaTenantContext } from "../contracts";

interface LumaStoreFooterProps {
  tenant: LumaTenantContext;
  accentColor?: string;
}

/**
 * Footer estándar obligatorio para todas las plantillas de Luma:
 * - Logo y nombre del cliente
 * - Descripción del negocio
 * - Atención y contacto (WhatsApp, IG, Facebook, TikTok)
 * - Dirección si tiene tienda física
 * - Crédito inferior a Lumbral by Adamind Labs
 */
export function LumaStoreFooter({ tenant, accentColor = "#4F46E5" }: LumaStoreFooterProps) {
  const socialLinks = [
    tenant.instagramUrl ? { label: "Instagram", href: tenant.instagramUrl } : null,
    tenant.facebookUrl ? { label: "Facebook", href: tenant.facebookUrl } : null,
    tenant.tiktokUrl ? { label: "TikTok", href: tenant.tiktokUrl } : null,
  ].filter(Boolean) as Array<{ label: string; href: string }>;

  const fullAddress = [tenant.address, tenant.city].filter(Boolean).join(", ");

  return (
    <footer
      style={{
        marginTop: 32,
        padding: "28px 16px 24px",
        borderTop: "1px solid rgba(148, 163, 184, 0.22)",
        background: "rgba(15, 23, 42, 0.025)",
        fontSize: "0.875rem",
      }}
    >
      <div
        style={{
          maxWidth: 960,
          margin: "0 auto",
          display: "flex",
          flexDirection: "column",
          gap: 18,
        }}
      >
        {/* Brand + Description */}
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {tenant.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={tenant.logoUrl}
                alt={tenant.name}
                style={{ width: 36, height: 36, borderRadius: 10, objectFit: "cover" }}
              />
            ) : (
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  background: accentColor,
                  color: "#FFFFFF",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontWeight: 700,
                }}
              >
                {tenant.name.charAt(0).toUpperCase()}
              </div>
            )}
            <strong style={{ fontSize: "1rem", fontWeight: 700 }}>{tenant.name}</strong>
          </div>

          {tenant.description && (
            <p style={{ margin: 0, opacity: 0.78, lineHeight: 1.5, maxWidth: 520 }}>
              {tenant.description}
            </p>
          )}
        </div>

        {/* Contact, WhatsApp, Socials & Address */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 24px", alignItems: "center" }}>
          {tenant.whatsappUrl && (
            <a
              href={tenant.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "7px 12px",
                borderRadius: 9999,
                background: "#16A34A",
                color: "#FFFFFF",
                fontWeight: 600,
                fontSize: "0.8125rem",
                textDecoration: "none",
              }}
            >
              <MessageCircle size={15} />
              <span>Atención por WhatsApp</span>
            </a>
          )}

          {fullAddress && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5, opacity: 0.8, fontSize: "0.8125rem" }}>
              <MapPin size={14} />
              <span>{fullAddress}</span>
            </span>
          )}

          {socialLinks.length > 0 && (
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              {socialLinks.map((s) => (
                <a
                  key={s.label}
                  href={s.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    color: "inherit",
                    opacity: 0.8,
                    fontSize: "0.8125rem",
                    fontWeight: 600,
                    textDecoration: "underline",
                  }}
                >
                  {s.label}
                </a>
              ))}
            </div>
          )}
        </div>

        {/* Lumbral by Adamind Labs Credit */}
        <div
          style={{
            paddingTop: 14,
            borderTop: "1px solid rgba(148, 163, 184, 0.18)",
            fontSize: "0.75rem",
            opacity: 0.7,
            textAlign: "center",
          }}
        >
          Desarrollado por{" "}
          <a
            href="https://lumbral.store"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: "inherit", fontWeight: 600, textDecoration: "underline" }}
          >
            Lumbral
          </a>{" "}
          by{" "}
          <a
            href="https://adamind.cloud"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: "inherit", fontWeight: 600, textDecoration: "underline" }}
          >
            Adamind Labs
          </a>
        </div>
      </div>
    </footer>
  );
}
