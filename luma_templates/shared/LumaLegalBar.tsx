"use client";

import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { LumaTenantContext } from "../contracts";

export type LegalDocId = "privacy" | "terms";

export type LumaLegalTenantInfo = Pick<
  LumaTenantContext,
  | "name"
  | "city"
  | "address"
  | "phone"
  | "whatsappNumber"
  | "whatsappUrl"
  | "allowDelivery"
  | "allowTakeout"
  | "allowWhatsAppOrdering"
  | "isMenuOnly"
  | "websiteUrl"
>;

interface LumaLegalBarProps {
  tenant: LumaLegalTenantInfo;
  tone?: "auto" | "dark";
}

interface LegalSection {
  heading: string;
  paragraphs: string[];
}

interface LegalDocument {
  id: LegalDocId;
  tabLabel: string;
  title: string;
  subtitle: string;
  sections: LegalSection[];
}

function buildContactSummary(tenant: LumaLegalTenantInfo): string {
  const parts: string[] = [];
  if (tenant.address && tenant.city) {
    parts.push(`Dirección: ${tenant.address}, ${tenant.city}`);
  } else if (tenant.address) {
    parts.push(`Dirección: ${tenant.address}`);
  } else if (tenant.city) {
    parts.push(`Ciudad: ${tenant.city}`);
  }
  if (tenant.phone) {
    parts.push(`Teléfono: ${tenant.phone}`);
  }
  if (tenant.whatsappNumber) {
    parts.push(`WhatsApp: ${tenant.whatsappNumber}`);
  }
  if (tenant.websiteUrl) {
    parts.push(`Sitio web: ${tenant.websiteUrl}`);
  }
  return parts.length > 0
    ? parts.join(" · ")
    : "Canales de contacto publicados en este catálogo.";
}

function buildOrderFlowDescription(tenant: LumaLegalTenantInfo): string {
  if (tenant.isMenuOnly) {
    return `${tenant.name} opera este espacio como catálogo digital informativo para exhibir sus productos, precios y disponibilidad referencial.`;
  }
  const channels: string[] = [];
  if (tenant.allowDelivery) channels.push("entrega a domicilio");
  if (tenant.allowTakeout) channels.push("recogida en tienda");
  const deliveryText =
    channels.length > 0 ? channels.join(" y ") : "coordinación directa con la tienda";

  if (tenant.allowWhatsAppOrdering) {
    return `El carrito de compras permite seleccionar productos y enviar la solicitud de pedido directamente al WhatsApp oficial de ${tenant.name} para confirmar disponibilidad, valor final, medio de pago y ${deliveryText}.`;
  }
  return `Los pedidos y consultas se gestionan directamente con ${tenant.name} mediante ${deliveryText}.`;
}

export function buildColombianLegalDocuments(tenant: LumaLegalTenantInfo): LegalDocument[] {
  const storeName = tenant.name.trim() || "La Tienda";
  const contactSummary = buildContactSummary(tenant);
  const orderFlow = buildOrderFlowDescription(tenant);

  return [
    {
      id: "privacy",
      tabLabel: "Privacidad",
      title: `Política de Privacidad y Tratamiento de Datos Personales — ${storeName}`,
      subtitle: "Ley 1581 de 2012 y Decreto 1377 de 2013 (compilado en el Decreto 1074 de 2015) · Colombia",
      sections: [
        {
          heading: "1. Responsable del Tratamiento",
          paragraphs: [
            `${storeName} es el comercio responsable del tratamiento de los datos personales que los visitantes o clientes suministren al interactuar con este catálogo digital o al realizar solicitudes de pedido.`,
            `Datos de contacto registrados de ${storeName}: ${contactSummary}.`,
            `Lumbral (desarrollado por Adamind Labs) actúa exclusivamente como proveedor de la infraestructura tecnológica del catálogo digital y no comercializa ni utiliza con fines propios los datos personales de los clientes de ${storeName}.`,
          ],
        },
        {
          heading: "2. Datos que recopilamos y cómo funciona este sitio",
          paragraphs: [
            `Navegar por el catálogo público de ${storeName} no requiere registro previo ni creación de cuenta.`,
            tenant.isMenuOnly
              ? `Si decides contactar a ${storeName} por WhatsApp, teléfono o redes sociales, los datos que compartas voluntariamente serán tratados únicamente para atender tu consulta.`
              : `Al utilizar el carrito y enviar un pedido, se solicitan únicamente los datos necesarios para atender la solicitud: nombre completo, número de teléfono (opcional), dirección de entrega (cuando aplica envío a domicilio) y notas del pedido. Esta información se remite directamente a ${storeName} para coordinar tu orden.`,
          ],
        },
        {
          heading: "3. Finalidades del tratamiento",
          paragraphs: [
            `Los datos personales serán utilizados por ${storeName} exclusivamente para: (a) gestionar, confirmar y despachar pedidos o solicitudes de recogida; (b) brindar atención al cliente, soporte, cambios, garantías o respuestas a Peticiones, Quejas y Reclamos (PQRS); y (c) cumplir obligaciones legales, tributarias o contables aplicables en Colombia.`,
          ],
        },
        {
          heading: "4. Derechos del titular (Habeas Data)",
          paragraphs: [
            `De conformidad con el artículo 8 de la Ley 1581 de 2012, como titular de tus datos tienes derecho a conocer, actualizar, rectificar y solicitar la supresión de tu información personal, así como a revocar la autorización otorgada, salvo cuando exista un deber legal o contractual de conservarla.`,
            `Para ejercer estos derechos, puedes comunicarte directamente con ${storeName} a través de sus canales de atención registrados (${contactSummary}).`,
          ],
        },
      ],
    },
    {
      id: "terms",
      tabLabel: "Términos",
      title: `Términos y Condiciones de Uso y Venta — ${storeName}`,
      subtitle: "Ley 1480 de 2011 (Estatuto del Consumidor) y Ley 527 de 1999 · Colombia",
      sections: [
        {
          heading: "1. Naturaleza del catálogo e independencia del comercio",
          paragraphs: [
            `Este sitio web corresponde al catálogo digital oficial de ${storeName}. ${storeName} es un comercio independiente y único responsable de los productos o servicios exhibidos, sus descripciones, precios (expresados en pesos colombianos — COP), inventario, preparación, entrega, facturación y garantías.`,
            `Lumbral provee únicamente la plataforma tecnológica de exhibición y no actúa como vendedor, transportador, pasarela de pagos ni garante de las transacciones realizadas con ${storeName}.`,
          ],
        },
        {
          heading: "2. Proceso de pedido, precios y medios de pago",
          paragraphs: [
            orderFlow,
            `Las imágenes de los productos son ilustrativas. Los precios publicados pueden actualizarse sin previo aviso; no obstante, una vez confirmado un pedido por ${storeName}, se respetarán las condiciones acordadas para esa orden. Los costos de domicilio, tiempos estimados de entrega y medios de pago aceptados se confirman directamente con ${storeName}.`,
          ],
        },
        {
          heading: "3. Derecho de retracto (Art. 47, Ley 1480 de 2011)",
          paragraphs: [
            `En las compras realizadas a distancia, el consumidor podrá ejercer el derecho de retracto dentro de los cinco (5) días hábiles siguientes a la entrega del bien, devolviendo el producto a ${storeName} por los mismos medios y en las mismas condiciones en que lo recibió (sin uso y con empaques originales).`,
            `De acuerdo con el artículo 47 de la Ley 1480 de 2011, el derecho de retracto NO aplica para bienes perecederos (como alimentos o bebidas preparadas), bienes confeccionados conforme a especificaciones del consumidor o personalizados, ni bienes de uso personal o higiene una vez abiertos.`,
          ],
        },
        {
          heading: "4. Garantía legal y reversión del pago",
          paragraphs: [
            `Todos los productos comercializados por ${storeName} cuentan con la garantía legal de calidad, idoneidad y seguridad prevista en la Ley 1480 de 2011. Cuando el pago se realice mediante instrumentos electrónicos (tarjeta, transferencia o billetera digital), aplicará el derecho de reversión del pago conforme al artículo 51 de la Ley 1480 de 2011 y el Decreto 587 de 2016 en los casos previstos por la ley.`,
          ],
        },
      ],
    },
  ];
}

/**
 * Barra legal centralizada para todos los footers de plantillas Lumbral.
 * Renderiza enlaces discretos a los documentos legales obligatorios en Colombia
 * personalizados con el nombre de la tienda (`tenant.name`) y abre un modal legible in-situ.
 */
export function LumaLegalBar({ tenant, tone = "auto" }: LumaLegalBarProps) {
  const [activeDocId, setActiveDocId] = useState<LegalDocId | null>(null);
  const isDark = tone === "dark";
  const documents = buildColombianLegalDocuments(tenant);
  const activeDoc = documents.find((d) => d.id === activeDocId) ?? null;

  useEffect(() => {
    if (!activeDocId) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActiveDocId(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeDocId]);

  const linkButtonStyle: React.CSSProperties = {
    background: "transparent",
    border: "none",
    padding: 0,
    margin: 0,
    color: "inherit",
    font: "inherit",
    fontSize: "0.75rem",
    fontWeight: 500,
    opacity: 0.78,
    textDecoration: "underline",
    textUnderlineOffset: "2px",
    cursor: "pointer",
  };

  return (
    <>
      <div
        data-luma-legal-bar="true"
        style={{
          marginTop: 14,
          paddingTop: 12,
          borderTop: isDark
            ? "1px solid rgba(255, 255, 255, 0.1)"
            : "1px solid rgba(148, 163, 184, 0.18)",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "8px 16px",
          fontSize: "0.75rem",
        }}
      >
        <nav
          aria-label={`Información legal de ${tenant.name}`}
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: "6px 14px",
          }}
        >
          <button
            type="button"
            data-luma-legal-trigger="privacy"
            onClick={() => setActiveDocId("privacy")}
            style={linkButtonStyle}
          >
            Política de privacidad
          </button>
          <button
            type="button"
            data-luma-legal-trigger="terms"
            onClick={() => setActiveDocId("terms")}
            style={linkButtonStyle}
          >
            Términos y condiciones
          </button>
        </nav>
      </div>

      {activeDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="luma-legal-modal-title"
          data-luma-legal-modal="true"
          onClick={() => setActiveDocId(null)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            backgroundColor: "rgba(15, 23, 42, 0.62)",
            backdropFilter: "blur(3px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 680,
              maxHeight: "86vh",
              backgroundColor: "#FFFFFF",
              color: "#0F172A",
              borderRadius: 16,
              boxShadow: "0 24px 60px rgba(15, 23, 42, 0.28)",
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
              textAlign: "left",
            }}
          >
            {/* Header */}
            <div
              style={{
                padding: "16px 20px 12px",
                borderBottom: "1px solid #E2E8F0",
                display: "flex",
                alignItems: "flex-start",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <div>
                <h2
                  id="luma-legal-modal-title"
                  style={{
                    margin: 0,
                    fontSize: "1rem",
                    fontWeight: 700,
                    lineHeight: 1.35,
                    color: "#0F172A",
                  }}
                >
                  {activeDoc.title}
                </h2>
                <p
                  style={{
                    margin: "4px 0 0",
                    fontSize: "0.75rem",
                    color: "#64748B",
                  }}
                >
                  {activeDoc.subtitle}
                </p>
              </div>
              <button
                type="button"
                aria-label="Cerrar documento legal"
                onClick={() => setActiveDocId(null)}
                style={{
                  border: "1px solid #E2E8F0",
                  background: "#F8FAFC",
                  color: "#334155",
                  borderRadius: 8,
                  width: 32,
                  height: 32,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  flexShrink: 0,
                }}
              >
                <X size={16} />
              </button>
            </div>

            {/* Tabs */}
            <div
              role="tablist"
              aria-label="Documentos legales"
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 6,
                padding: "10px 20px",
                borderBottom: "1px solid #E2E8F0",
                backgroundColor: "#F8FAFC",
              }}
            >
              {documents.map((doc) => {
                const isSelected = doc.id === activeDoc.id;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setActiveDocId(doc.id)}
                    style={{
                      padding: "6px 11px",
                      borderRadius: 9999,
                      border: isSelected ? "1px solid #0F172A" : "1px solid #CBD5E1",
                      backgroundColor: isSelected ? "#0F172A" : "#FFFFFF",
                      color: isSelected ? "#FFFFFF" : "#334155",
                      fontSize: "0.75rem",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    {doc.tabLabel}
                  </button>
                );
              })}
            </div>

            {/* Body */}
            <div
              style={{
                padding: "18px 20px 22px",
                overflowY: "auto",
                display: "flex",
                flexDirection: "column",
                gap: 16,
                fontSize: "0.84rem",
                lineHeight: 1.6,
                color: "#334155",
              }}
            >
              {activeDoc.sections.map((section) => (
                <section key={section.heading}>
                  <h3
                    style={{
                      margin: "0 0 6px",
                      fontSize: "0.88rem",
                      fontWeight: 700,
                      color: "#0F172A",
                    }}
                  >
                    {section.heading}
                  </h3>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {section.paragraphs.map((paragraph, idx) => (
                      <p key={idx} style={{ margin: 0 }}>
                        {paragraph}
                      </p>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
