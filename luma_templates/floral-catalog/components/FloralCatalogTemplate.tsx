import React from "react";
import { Heart, MessageCircle, Store, Truck } from "lucide-react";
import type { LumaTemplateProps } from "../../contracts";
import { LumaBrandMark } from "../../shared/LumaBrandMark";
import { LumaSocialDock } from "../../shared/LumaSocialDock";
import { CartIsland } from "../../shared/islands/CartIsland";
import { resolveFloralParams } from "../utils/config";
import {
  buildServiceLine,
  flattenCategoriesHighlightedFirst,
} from "../utils/floral-mapping";
import { paletteToCssVars } from "../utils/palettes";
import { FloralCatalogBrowser } from "./FloralCatalogBrowser";
import { FloralServiceLine } from "./FloralServiceLine";
import { FloralStoreFooter } from "./FloralStoreFooter";
import styles from "./FloralCatalogTemplate.module.css";

const CATALOG_CONTAINER_ID = "fl-catalog-grid";

/**
 * Plantilla Floristería (`floral-catalog`):
 * Catálogo curado por ocasiones con grilla centrada responsiva (2/3/4 cols),
 * chips de confianza, filtros sticky, bandas intermedias hacia WhatsApp y carrito estilo Shopify.
 */
export function FloralCatalogTemplate({
  tenant,
  landing,
  categories,
  isPreview = false,
}: LumaTemplateProps) {
  const config = resolveFloralParams(
    landing.themeConfig.templateParams,
    landing.themeConfig
  );
  const motionLevel = landing.themeConfig.motionLevel ?? "subtle";
  const paletteVars = paletteToCssVars(config.palette);

  const orderedItems = flattenCategoriesHighlightedFirst(categories);
  const serviceParts = config.showServiceLine ? buildServiceLine(tenant) : [];

  const brandHeadline = landing.heroConfig.headline?.trim() || tenant.name;
  const brandSubheadline =
    landing.heroConfig.subheadline?.trim() || tenant.description || "";

  const deliveryChipText =
    tenant.allowDelivery && tenant.city
      ? `Entregas en ${tenant.city}`
      : tenant.allowDelivery
        ? "Envíos a domicilio"
        : "Recogida en tienda";

  return (
    <div
      className={`${styles.root} ${isPreview ? styles.rootPreview : ""}`}
      data-template="floral-catalog"
      data-luma-motion={motionLevel}
      style={paletteVars as React.CSSProperties}
    >
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <LumaBrandMark
            name={tenant.name}
            logoUrl={tenant.logoUrl}
            primaryColor={config.palette.accent}
            size="sm"
            variant="editorial"
            href={isPreview ? undefined : `/${tenant.slug}`}
          />

          {!isPreview && (
            <CartIsland
              tenantId={tenant.id}
              templateId="floral-catalog"
              brandColor={config.palette.accent}
              buttonTextColor={config.palette.accentForeground}
              isStoreOpenFallback={tenant.isStoreOpen}
              businessHours={tenant.businessHours}
              catalogItems={orderedItems}
              allowTakeout={tenant.allowTakeout}
              allowDelivery={tenant.allowDelivery}
              allowWhatsAppOrdering={true}
              whatsappNumber={tenant.whatsappNumber || tenant.phone}
              isPreview={isPreview}
              pillClassName={styles.cartPill}
              badgeClassName={styles.cartBadge}
              totalClassName={styles.cartTotal}
              showPillTotal={true}
              stickyClassName={styles.stickyCart}
            />
          )}
        </div>
      </header>

      {config.showServiceLine && <FloralServiceLine tenant={tenant} initialParts={serviceParts} />}

      <main id={CATALOG_CONTAINER_ID} className={styles.main}>
        <section className={styles.brandIntro} aria-label="Presentación de la tienda">
          <h1 className={styles.brandHeadline}>{brandHeadline}</h1>
          {brandSubheadline && (
            <p className={styles.brandSubheadline}>{brandSubheadline}</p>
          )}

          <div className={styles.trustStrip}>
            {!config.showServiceLine && (
              <span className={styles.trustItem}>
                {tenant.allowDelivery ? (
                  <Truck size={13} strokeWidth={1.5} aria-hidden="true" />
                ) : (
                  <Store size={13} strokeWidth={1.5} aria-hidden="true" />
                )}
                <span>{deliveryChipText}</span>
              </span>
            )}

            {config.trustCardChip && (
              <span className={styles.trustItem}>
                <Heart size={13} strokeWidth={1.5} aria-hidden="true" />
                <span>{config.trustCardChip}</span>
              </span>
            )}

            {(tenant.whatsappUrl || tenant.allowWhatsAppOrdering) && (
              <span className={styles.trustItem}>
                <MessageCircle size={13} strokeWidth={1.5} aria-hidden="true" />
                <span>Pedidos por WhatsApp</span>
              </span>
            )}
          </div>
        </section>

        <FloralCatalogBrowser
          tenant={tenant}
          categories={categories}
          orderedItems={orderedItems}
          config={config}
          isPreview={isPreview}
        />
      </main>

      {!isPreview && (
        <>
          <FloralStoreFooter tenant={tenant} footerConfig={landing.footerConfig} />

          {config.showWhatsappFab && tenant.whatsappUrl && (
            <a
              href={tenant.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.whatsappFab}
              aria-label="Escribir por WhatsApp"
            >
              <MessageCircle size={20} strokeWidth={1.75} aria-hidden="true" />
              <span className={styles.whatsappFabLabel}>WhatsApp</span>
            </a>
          )}

          <LumaSocialDock
            tenantId={tenant.id}
            instagramUrl={tenant.instagramUrl}
            facebookUrl={tenant.facebookUrl}
            tiktokUrl={tenant.tiktokUrl}
            isPreview={isPreview}
          />
        </>
      )}
    </div>
  );
}
