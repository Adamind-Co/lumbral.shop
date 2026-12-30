import React from "react";
import { Mail, MapPin, MessageCircle, Phone, Store, Truck } from "lucide-react";
import type { FooterConfig } from "@/lib/types/landing";
import type { LumaTenantContext } from "../../contracts";
import { LumaCopyrightBar } from "../../shared/LumaCopyrightBar";
import { LumaPaymentMethodsBar } from "../../shared/LumaPaymentMethodsBar";
import {
  buildGoogleMapsUrl,
  formatPhoneForDisplay,
  getBakeryStoreStatusSummary,
  groupBusinessHours,
} from "../utils/bakery-mapping";
import { BakeryHoursDisclosure } from "./BakeryHoursDisclosure";
import styles from "./BakeryCatalogTemplate.module.css";

interface BakeryStoreFooterProps {
  tenant: LumaTenantContext;
  footerConfig?: FooterConfig | null;
  deliveryZonesInfo?: string;
}

function InstagramIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

function FacebookIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
    </svg>
  );
}

function TikTokIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5" />
    </svg>
  );
}

export function BakeryStoreFooter({
  tenant,
  footerConfig,
  deliveryZonesInfo,
}: BakeryStoreFooterProps) {
  const fullAddress = [tenant.address, tenant.city].filter(Boolean).join(", ");
  const groupedHours = groupBusinessHours(tenant.businessHours);
  const statusSummary = getBakeryStoreStatusSummary(
    tenant.businessHours,
    tenant.isStoreOpen,
    tenant.timezone || "America/Bogota"
  );
  const phoneInfo = tenant.phone ? formatPhoneForDisplay(tenant.phone) : null;

  const socialLinks = [
    tenant.instagramUrl
      ? { label: `Instagram de ${tenant.name}`, href: tenant.instagramUrl, icon: <InstagramIcon /> }
      : null,
    tenant.facebookUrl
      ? { label: `Facebook de ${tenant.name}`, href: tenant.facebookUrl, icon: <FacebookIcon /> }
      : null,
    tenant.tiktokUrl
      ? { label: `TikTok de ${tenant.name}`, href: tenant.tiktokUrl, icon: <TikTokIcon /> }
      : null,
  ].filter(Boolean) as Array<{ label: string; href: string; icon: React.ReactNode }>;

  const hasLegalLinks = Boolean(
    tenant.returnsPolicyUrl || tenant.pqrsUrl || tenant.sicUrl
  );

  return (
    <footer className={styles.footer}>
      <div className={styles.footerInner}>
        <div className={styles.footerGrid}>
          {/* Bloque 1: Identidad, modalidades, estado + horarios y redes */}
          <div className={styles.footerCol}>
            <h2 className={styles.footerHeading}>{tenant.name}</h2>
            {(tenant.legalName || tenant.nit) && (
              <p className={styles.footerLegalIdentity}>
                {[tenant.legalName, tenant.nit ? `NIT ${tenant.nit}` : null]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
            {tenant.description && <p className={styles.footerDesc}>{tenant.description}</p>}

            {(tenant.allowDelivery || tenant.allowTakeout) && (
              <div className={styles.footerServiceList}>
                {tenant.allowDelivery && (
                  <span className={styles.footerContactItem}>
                    <Truck size={14} strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      {tenant.city ? `Domicilios en ${tenant.city}` : "Envío a domicilio"}
                    </span>
                  </span>
                )}
                {tenant.allowTakeout && (
                  <span className={styles.footerContactItem}>
                    <Store size={14} strokeWidth={1.75} aria-hidden="true" />
                    <span>Recogida en tienda</span>
                  </span>
                )}
              </div>
            )}

            {deliveryZonesInfo && (
              <div className={styles.footerContactItem}>
                <span>{deliveryZonesInfo}</span>
              </div>
            )}

            <BakeryHoursDisclosure
              tenant={tenant}
              groupedHours={groupedHours}
              statusSummary={statusSummary}
            />

            {socialLinks.length > 0 && (
              <div className={styles.footerSocials}>
                {socialLinks.map((s) => (
                  <a
                    key={s.label}
                    href={s.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={s.label}
                    className={styles.footerSocialIconLink}
                  >
                    {s.icon}
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Bloque 2: WhatsApp y Contacto */}
          {(tenant.whatsappUrl || fullAddress || phoneInfo || tenant.email) && (
            <div className={styles.footerCol}>
              {tenant.whatsappUrl && (
                <a
                  href={tenant.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.footerWhatsappBtn}
                >
                  <MessageCircle size={17} strokeWidth={2} aria-hidden="true" />
                  <span>Escribir por WhatsApp</span>
                </a>
              )}

              <div className={styles.footerContactList}>
                {fullAddress && (
                  <a
                    href={buildGoogleMapsUrl(fullAddress)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.footerContactLink}
                  >
                    <MapPin size={15} strokeWidth={1.75} aria-hidden="true" />
                    <span>{fullAddress}</span>
                  </a>
                )}
                {phoneInfo && (
                  <a href={phoneInfo.telHref} className={styles.footerContactLink}>
                    <Phone size={15} strokeWidth={1.75} aria-hidden="true" />
                    <span className={styles.footerPhoneText}>{phoneInfo.display}</span>
                  </a>
                )}
                {tenant.email && (
                  <a href={`mailto:${tenant.email}`} className={styles.footerContactLink}>
                    <Mail size={15} strokeWidth={1.75} aria-hidden="true" />
                    <span>{tenant.email}</span>
                  </a>
                )}
              </div>
            </div>
          )}
        </div>

        <LumaPaymentMethodsBar
          footerConfig={footerConfig}
          tone="warm"
          logoColor="original"
          surface="pill"
        />

        {hasLegalLinks && (
          <div className={styles.footerMerchantLegal}>
            {tenant.returnsPolicyUrl && (
              <a
                href={tenant.returnsPolicyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.footerSocialLink}
              >
                Cambios y devoluciones
              </a>
            )}
            {tenant.pqrsUrl && (
              <a
                href={tenant.pqrsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.footerSocialLink}
              >
                PQRS
              </a>
            )}
            {tenant.sicUrl && (
              <a
                href={tenant.sicUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.footerSocialLink}
              >
                Superintendencia de Industria y Comercio (SIC)
              </a>
            )}
          </div>
        )}

        <LumaCopyrightBar tenant={tenant} tone="auto" />
      </div>
    </footer>
  );
}
