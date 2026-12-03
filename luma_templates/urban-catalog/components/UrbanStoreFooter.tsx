import React from "react";
import Link from "next/link";
import { Clock, Globe, MapPin, MessageCircle, Phone, Truck, Store } from "lucide-react";
import type { LumaCatalogCategory, LumaTenantContext } from "../../contracts";
import { formatBusinessHoursList } from "../utils/formatHours";
import styles from "./UrbanCatalogTemplate.module.css";

interface UrbanStoreFooterProps {
  tenant: LumaTenantContext;
  categories?: LumaCatalogCategory[];
  primaryColor?: string;
}

/**
 * Footer arquitectónico de alto contraste que consume los datos reales de la tienda
 * (nombre, descripción, horarios, dirección, teléfono, modalidades de entrega y redes).
 */
export function UrbanStoreFooter({
  tenant,
  categories = [],
  primaryColor = "#111111",
}: UrbanStoreFooterProps) {
  const fullAddress = [tenant.address, tenant.city].filter(Boolean).join(", ");
  const hoursRows = formatBusinessHoursList(tenant.businessHours);
  const socialLinks = [
    tenant.instagramUrl ? { label: "Instagram", href: tenant.instagramUrl } : null,
    tenant.facebookUrl ? { label: "Facebook", href: tenant.facebookUrl } : null,
    tenant.tiktokUrl ? { label: "TikTok", href: tenant.tiktokUrl } : null,
  ].filter(Boolean) as Array<{ label: string; href: string }>;

  const topCategories = categories.slice(0, 6);
  const currentYear = new Date().getFullYear();

  return (
    <footer className={styles.footerRoot}>
      <div className={styles.footerInner}>
        <div className={styles.footerGrid}>
          {/* Columna 1: Identidad de la tienda */}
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
              <div>
                <h2 className={styles.footerBrandName}>{tenant.name}</h2>
                <span className={styles.footerStatusTag}>
                  {tenant.isStoreOpen ? "Tienda abierta ahora" : "Tienda cerrada"}
                </span>
              </div>
            </div>

            {tenant.description && (
              <p className={styles.footerDesc}>{tenant.description}</p>
            )}

            <div className={styles.footerServiceBadges}>
              {tenant.allowDelivery && (
                <span className={styles.footerBadge}>
                  <Truck size={13} />
                  <span>Envío a domicilio</span>
                </span>
              )}
              {tenant.allowTakeout && (
                <span className={styles.footerBadge}>
                  <Store size={13} />
                  <span>Recogida en tienda</span>
                </span>
              )}
            </div>
          </div>

          {/* Columna 2: Colecciones / Categorías */}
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

          {/* Columna 3: Atención y Contacto */}
          <div className={styles.footerCol}>
            <h3 className={styles.footerColTitle}>ATENCIÓN AL CLIENTE</h3>
            <div className={styles.footerContactList}>
              {fullAddress && (
                <div className={styles.footerContactItem}>
                  <MapPin size={14} />
                  <span>{fullAddress}</span>
                </div>
              )}
              {tenant.phone && (
                <a href={`tel:${tenant.phone}`} className={styles.footerContactLink}>
                  <Phone size={14} />
                  <span>{tenant.phone}</span>
                </a>
              )}
              {tenant.websiteUrl && (
                <a
                  href={tenant.websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.footerContactLink}
                >
                  <Globe size={14} />
                  <span>Sitio web oficial</span>
                </a>
              )}
              {tenant.whatsappUrl && (
                <a
                  href={tenant.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.footerWhatsappCta}
                >
                  <MessageCircle size={15} />
                  <span>Atención por WhatsApp</span>
                </a>
              )}
            </div>

            {socialLinks.length > 0 && (
              <div className={styles.footerSocialRow}>
                {socialLinks.map((s) => (
                  <a
                    key={s.label}
                    href={s.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.footerSocialPill}
                  >
                    {s.label}
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Columna 4: Horarios */}
          {hoursRows.length > 0 && (
            <div className={styles.footerCol}>
              <h3 className={styles.footerColTitle}>
                <Clock size={13} style={{ display: "inline", marginRight: 6 }} />
                HORARIOS
              </h3>
              <div className={styles.footerHoursList}>
                {hoursRows.map((row) => (
                  <div key={row.dayLabel} className={styles.footerHourRow}>
                    <span className={styles.footerHourDay}>{row.dayLabel}</span>
                    <span
                      className={
                        row.isClosed ? styles.footerHourClosed : styles.footerHourTime
                      }
                    >
                      {row.hoursLabel}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className={styles.footerBottomBar}>
          <div className={styles.footerLegalCopy}>
            © {currentYear} {tenant.name}
            {tenant.city ? ` · ${tenant.city}` : ""}
          </div>
          <div className={styles.footerLumaCredit}>
            Desarrollado por{" "}
            <a
              href="https://lumbral.store"
              target="_blank"
              rel="noopener noreferrer"
              className={styles.footerCreditLink}
            >
              Lumbral
            </a>{" "}
            by{" "}
            <a
              href="https://adamind.cloud"
              target="_blank"
              rel="noopener noreferrer"
              className={styles.footerCreditLink}
            >
              Adamind Labs
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
