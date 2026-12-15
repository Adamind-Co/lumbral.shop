import React from "react";
import { MapPin, MessageCircle, Phone, Store, Truck } from "lucide-react";
import type { FooterConfig } from "@/lib/types/landing";
import type { LumaTenantContext } from "../../contracts";
import { LumaCopyrightBar } from "../../shared/LumaCopyrightBar";
import { LumaPaymentMethodsBar } from "../../shared/LumaPaymentMethodsBar";
import { formatBusinessHoursRows } from "../utils/floral-mapping";
import styles from "./FloralCatalogTemplate.module.css";

interface FloralStoreFooterProps {
  tenant: LumaTenantContext;
  footerConfig?: FooterConfig | null;
}

/**
 * Pie de página con horario semanal, zona de cobertura, medios de pago colombianos,
 * contacto, redes y barra centralizada de copyright + Lumbral.
 */
export function FloralStoreFooter({
  tenant,
  footerConfig,
}: FloralStoreFooterProps) {
  const fullAddress = [tenant.address, tenant.city].filter(Boolean).join(", ");
  const hoursRows = formatBusinessHoursRows(tenant.businessHours);

  const coverageLabel = [
    tenant.allowDelivery
      ? tenant.city
        ? `Domicilios en ${tenant.city}`
        : "Envíos a domicilio"
      : null,
    tenant.allowTakeout ? "Recogida en tienda" : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const socialLinks = [
    tenant.instagramUrl ? { label: "Instagram", href: tenant.instagramUrl } : null,
    tenant.facebookUrl ? { label: "Facebook", href: tenant.facebookUrl } : null,
    tenant.tiktokUrl ? { label: "TikTok", href: tenant.tiktokUrl } : null,
  ].filter(Boolean) as Array<{ label: string; href: string }>;

  return (
    <footer className={styles.footer}>
      <div className={styles.footerInner}>
        <div className={styles.footerGrid}>
          <div className={styles.footerCol}>
            <h2 className={styles.footerHeading}>{tenant.name}</h2>
            {tenant.description && (
              <p className={styles.footerDesc}>{tenant.description}</p>
            )}
            <div className={styles.footerContactList}>
              {fullAddress && (
                <div className={styles.footerContactItem}>
                  <MapPin size={15} strokeWidth={1.5} aria-hidden="true" />
                  <span>{fullAddress}</span>
                </div>
              )}
              {coverageLabel && (
                <div className={styles.footerContactItem}>
                  {tenant.allowDelivery ? (
                    <Truck size={15} strokeWidth={1.5} aria-hidden="true" />
                  ) : (
                    <Store size={15} strokeWidth={1.5} aria-hidden="true" />
                  )}
                  <span>{coverageLabel}</span>
                </div>
              )}
              {tenant.phone && (
                <a href={`tel:${tenant.phone}`} className={styles.footerContactLink}>
                  <Phone size={15} strokeWidth={1.5} aria-hidden="true" />
                  <span>{tenant.phone}</span>
                </a>
              )}
              {tenant.whatsappUrl && (
                <a
                  href={tenant.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.footerWhatsappLink}
                >
                  <MessageCircle size={15} strokeWidth={1.5} aria-hidden="true" />
                  <span>Escribir por WhatsApp</span>
                </a>
              )}
            </div>

            {socialLinks.length > 0 && (
              <div className={styles.footerSocials}>
                {socialLinks.map((s) => (
                  <a
                    key={s.label}
                    href={s.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.footerSocialLink}
                  >
                    {s.label}
                  </a>
                ))}
              </div>
            )}
          </div>

          {hoursRows.length > 0 && (
            <div className={styles.footerCol}>
              <h3 className={styles.footerSubheading}>Horarios</h3>
              <dl className={styles.footerHoursList}>
                {hoursRows.map((row) => (
                  <div key={row.dayLabel} className={styles.footerHourRow}>
                    <dt className={styles.footerHourDay}>{row.dayLabel}</dt>
                    <dd
                      className={
                        row.isClosed ? styles.footerHourClosed : styles.footerHourTime
                      }
                    >
                      {row.hoursLabel}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>

        <div style={{ marginTop: 18 }}>
          <LumaPaymentMethodsBar footerConfig={footerConfig} tone="warm" />
        </div>

        <LumaCopyrightBar tenant={tenant} tone="auto" />
      </div>
    </footer>
  );
}
