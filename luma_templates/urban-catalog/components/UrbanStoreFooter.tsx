import React from "react";
import Link from "next/link";
import { Globe, Mail, MapPin, MessageCircle, Phone, Store, Truck } from "lucide-react";
import type { FooterConfig } from "@/lib/types/landing";
import type { LumaCatalogCategory, LumaTenantContext } from "../../contracts";
import { LumaCopyrightBar } from "../../shared/LumaCopyrightBar";
import { LumaPaymentMethodsBar } from "../../shared/LumaPaymentMethodsBar";
import {
  buildGoogleMapsUrl,
  formatBusinessHoursList,
  formatPhoneForDisplay,
  getStoreStatusSummary,
} from "../utils/formatHours";
import { UrbanHoursDisclosure } from "./UrbanHoursDisclosure";
import styles from "./UrbanCatalogTemplate.module.css";

interface UrbanStoreFooterProps {
  tenant: LumaTenantContext;
  categories?: LumaCatalogCategory[];
  primaryColor?: string;
  footerConfig?: FooterConfig | null;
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

/**
 * Footer oscuro multi-tienda (mobile-first) para `urban-catalog`:
 * - Solo renderiza los datos configurados por cada comercio.
 * - WhatsApp como acción principal a ancho completo en móvil.
 * - Estado + próxima apertura en America/Bogota unido a "Consultar horarios".
 * - Dirección a Google Maps, teléfono formateado `tel:`, medios de pago uniformes y legal opcional.
 */
export function UrbanStoreFooter({
  tenant,
  categories = [],
  primaryColor = "#111111",
  footerConfig,
}: UrbanStoreFooterProps) {
  const fullAddress = [tenant.address, tenant.city].filter(Boolean).join(", ");
  const hoursRows = formatBusinessHoursList(tenant.businessHours);
  const initialStatus = getStoreStatusSummary(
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

  const topCategories = categories.slice(0, 6);
  const hasLegalLinks = Boolean(
    tenant.returnsPolicyUrl || tenant.pqrsUrl || tenant.sicUrl
  );
  const hasLegalIdentity = Boolean(tenant.legalName || tenant.nit);

  return (
    <footer className={styles.footerRoot}>
      <div className={styles.footerInner}>
        <div className={styles.footerGrid}>
          {/* Bloque 1: Identidad, estado/horarios, modalidades y redes */}
          <div className={styles.footerBrandCol}>
            <div className={styles.footerBrandHeader}>
              {tenant.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={tenant.logoUrl}
                  alt={tenant.name}
                  className={styles.footerLogo}
                />
              ) : (
                <div
                  className={styles.footerLogoFallback}
                  style={{ background: primaryColor }}
                >
                  {tenant.name.charAt(0).toUpperCase()}
                </div>
              )}
              <div className={styles.footerBrandMeta}>
                <h2 className={styles.footerBrandName}>{tenant.name}</h2>
                {hasLegalIdentity && (
                  <p className={styles.footerLegalIdentity}>
                    {[tenant.legalName, tenant.nit ? `NIT ${tenant.nit}` : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}
              </div>
            </div>

            {tenant.description && (
              <p className={styles.footerDesc}>{tenant.description}</p>
            )}

            {(tenant.allowDelivery || tenant.allowTakeout) && (
              <div className={styles.footerServiceList}>
                {tenant.allowDelivery && (
                  <span className={styles.footerServiceItem}>
                    <Truck size={14} strokeWidth={1.75} aria-hidden="true" />
                    <span>Envío a domicilio</span>
                  </span>
                )}
                {tenant.allowTakeout && (
                  <span className={styles.footerServiceItem}>
                    <Store size={14} strokeWidth={1.75} aria-hidden="true" />
                    <span>Recogida en tienda</span>
                  </span>
                )}
              </div>
            )}

            <UrbanHoursDisclosure
              hoursRows={hoursRows}
              status={{ tenant, initial: initialStatus }}
              variant="footer"
            />

            {socialLinks.length > 0 && (
              <div className={styles.footerSocialRow}>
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

          {/* Bloque 2: Categorías del catálogo (solo si hay categorías) */}
          {topCategories.length > 0 && (
            <div className={styles.footerCol}>
              <h3 className={styles.footerColTitle}>CATÁLOGO</h3>
              <ul className={styles.footerLinkList}>
                {topCategories.map((cat) => (
                  <li key={cat.id}>
                    <Link
                      href={`/${tenant.slug}?cat=${encodeURIComponent(cat.id)}`}
                      className={styles.footerLink}
                    >
                      <span>{cat.name}</span>
                      <span className={styles.footerLinkCount}>{cat.items.length}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Bloque 3: Contacto y WhatsApp */}
          {(tenant.whatsappUrl || fullAddress || phoneInfo || tenant.email || tenant.websiteUrl) && (
            <div className={styles.footerCol}>
              <h3 className={styles.footerColTitle}>ATENCIÓN AL CLIENTE</h3>

              {tenant.whatsappUrl && (
                <a
                  href={tenant.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.footerWhatsappCta}
                >
                  <MessageCircle size={17} strokeWidth={2} aria-hidden="true" />
                  <span>Atención por WhatsApp</span>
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

                {tenant.websiteUrl && (
                  <a
                    href={tenant.websiteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.footerContactLink}
                  >
                    <Globe size={15} strokeWidth={1.75} aria-hidden="true" />
                    <span>Sitio web oficial</span>
                  </a>
                )}
              </div>
            </div>
          )}
        </div>

        <div style={{ marginTop: 14 }}>
          <LumaPaymentMethodsBar
            footerConfig={footerConfig}
            tone="dark"
            logoColor="original"
            surface="pill"
          />
        </div>

        {hasLegalLinks && (
          <div className={styles.footerMerchantLegal}>
            {tenant.returnsPolicyUrl && (
              <a
                href={tenant.returnsPolicyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.footerMerchantLegalLink}
              >
                Cambios y devoluciones
              </a>
            )}
            {tenant.pqrsUrl && (
              <a
                href={tenant.pqrsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.footerMerchantLegalLink}
              >
                PQRS
              </a>
            )}
            {tenant.sicUrl && (
              <a
                href={tenant.sicUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.footerMerchantLegalLink}
              >
                Superintendencia de Industria y Comercio (SIC)
              </a>
            )}
          </div>
        )}

        <LumaCopyrightBar tenant={tenant} tone="dark" />
      </div>
    </footer>
  );
}
