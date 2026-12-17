import React from "react";
import { Mail, MapPin, MessageCircle, Phone, Store, Truck } from "lucide-react";
import type { FooterConfig, MotionLevel } from "@/lib/types/landing";
import type { LumaTenantContext } from "../../contracts";
import { LumaCopyrightBar } from "../../shared/LumaCopyrightBar";
import { LumaPaymentMethodsBar } from "../../shared/LumaPaymentMethodsBar";
import {
  buildGoogleMapsUrl,
  formatPhoneForDisplay,
  getPetStoreStatusSummary,
  groupBusinessHours,
} from "../utils/pet-mapping";
import { PetHoursDisclosure } from "./PetHoursDisclosure";
import styles from "./PetMarketTemplate.module.css";

interface PetStoreFooterProps {
  tenant: LumaTenantContext;
  footerConfig?: FooterConfig | null;
  motionLevel?: MotionLevel;
}

function InstagramIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function FacebookIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <path d="M15 3h-3a4 4 0 0 0-4 4v3H5v4h3v7h4v-7h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
    </svg>
  );
}

function TikTokIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <path d="M14 3v11a4 4 0 1 1-3-3.87" />
      <path d="M14 3c.9 2.4 2.8 4 5 4.2" />
    </svg>
  );
}

export function PetStoreFooter({
  tenant,
  footerConfig,
  motionLevel = "subtle",
}: PetStoreFooterProps) {
  const fullAddress = [tenant.address, tenant.city].filter(Boolean).join(", ");
  const mapsUrl = fullAddress ? buildGoogleMapsUrl(fullAddress) : null;
  const formattedPhone = tenant.phone ? formatPhoneForDisplay(tenant.phone) : null;
  const groupedHours = groupBusinessHours(tenant.businessHours);
  const statusSummary = getPetStoreStatusSummary(
    tenant.businessHours,
    tenant.isStoreOpen,
    tenant.timezone
  );

  const socialLinks = [
    tenant.instagramUrl
      ? { label: "Instagram", href: tenant.instagramUrl, icon: <InstagramIcon /> }
      : null,
    tenant.facebookUrl
      ? { label: "Facebook", href: tenant.facebookUrl, icon: <FacebookIcon /> }
      : null,
    tenant.tiktokUrl
      ? { label: "TikTok", href: tenant.tiktokUrl, icon: <TikTokIcon /> }
      : null,
  ].filter(Boolean) as Array<{ label: string; href: string; icon: React.ReactNode }>;

  const hasMerchantLegal = Boolean(
    tenant.legalName ||
      tenant.nit ||
      tenant.email ||
      tenant.returnsPolicyUrl ||
      tenant.pqrsUrl ||
      tenant.sicUrl
  );

  return (
    <footer className={styles.footer}>
      <div className={`${styles.wrap} ${styles.footerInner}`}>
        <div className={styles.footerGrid}>
          <div className={styles.footerCol}>
            <h2 className={styles.footerHeading}>{tenant.name}</h2>
            {tenant.description && <p className={styles.footerDesc}>{tenant.description}</p>}

            {(tenant.allowDelivery || tenant.allowTakeout) && (
              <div className={styles.footerModalities}>
                {tenant.allowDelivery && (
                  <span className={styles.footerModalityItem}>
                    <Truck size={16} strokeWidth={1.85} aria-hidden="true" />
                    <span>
                      {tenant.city ? `Domicilios en ${tenant.city}` : "Envíos a domicilio"}
                    </span>
                  </span>
                )}
                {tenant.allowTakeout && (
                  <span className={styles.footerModalityItem}>
                    <Store size={16} strokeWidth={1.85} aria-hidden="true" />
                    <span>Recogida en tienda</span>
                  </span>
                )}
              </div>
            )}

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

          <div className={styles.footerCol}>
            <h3 className={styles.footerColTitle}>Horarios</h3>
            <PetHoursDisclosure
              isOpen={statusSummary.isOpen}
              statusLabel={statusSummary.label}
              groupedHours={groupedHours}
              motionLevel={motionLevel}
            />
          </div>

          <div className={styles.footerCol}>
            <h3 className={styles.footerColTitle}>Contacto</h3>
            <div className={styles.footerContactList}>
              {fullAddress && mapsUrl && (
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.footerContactLink}
                >
                  <MapPin size={16} strokeWidth={1.85} aria-hidden="true" />
                  <span>{fullAddress}</span>
                </a>
              )}
              {formattedPhone && (
                <a href={formattedPhone.telHref} className={styles.footerContactLink}>
                  <Phone size={16} strokeWidth={1.85} aria-hidden="true" />
                  <span>{formattedPhone.display}</span>
                </a>
              )}
              {tenant.email && (
                <a href={`mailto:${tenant.email}`} className={styles.footerContactLink}>
                  <Mail size={16} strokeWidth={1.85} aria-hidden="true" />
                  <span>{tenant.email}</span>
                </a>
              )}
            </div>

            {tenant.whatsappUrl && (
              <a
                href={tenant.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.footerWhatsappBtn}
              >
                <MessageCircle size={17} strokeWidth={2} aria-hidden="true" />
                <span>Asesoría por WhatsApp</span>
              </a>
            )}
          </div>
        </div>

        <LumaPaymentMethodsBar
          footerConfig={footerConfig}
          tone="light"
          logoColor="original"
          surface="pill"
        />

        {hasMerchantLegal && (
          <div className={styles.footerMerchantLegal}>
            {(tenant.legalName || tenant.nit) && (
              <p className={styles.footerLegalIdentity}>
                {[tenant.legalName, tenant.nit ? `NIT ${tenant.nit}` : null]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
            {(tenant.returnsPolicyUrl || tenant.pqrsUrl || tenant.sicUrl) && (
              <div className={styles.footerLegalLinks}>
                {tenant.returnsPolicyUrl && (
                  <a
                    href={tenant.returnsPolicyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.footerLegalAnchor}
                  >
                    Política de cambios y devoluciones
                  </a>
                )}
                {tenant.pqrsUrl && (
                  <a
                    href={tenant.pqrsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.footerLegalAnchor}
                  >
                    PQRS
                  </a>
                )}
                {tenant.sicUrl && (
                  <a
                    href={tenant.sicUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.footerLegalAnchor}
                  >
                    Superintendencia de Industria y Comercio (SIC)
                  </a>
                )}
              </div>
            )}
          </div>
        )}

        <LumaCopyrightBar tenant={tenant} tone="auto" />
      </div>
    </footer>
  );
}
