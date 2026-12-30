import React from "react";
import { MessageCircle, Sparkles, Store, Truck } from "lucide-react";
import type { LumaTemplateProps } from "../../contracts";
import { AmbientEffectsOverlay } from "../../shared/AmbientEffectsOverlay";
import { LumaBrandMark } from "../../shared/LumaBrandMark";
import { CartIsland } from "../../shared/islands/CartIsland";
import { resolveBakeryParams } from "../utils/config";
import {
  buildBakeryServiceParts,
  flattenBakeryItems,
} from "../utils/bakery-mapping";
import { bakeryPaletteToCssVars } from "../utils/palettes";
import { BakeryServiceText } from "./BakeryServiceText";
import { BakeryCatalogBrowser } from "./BakeryCatalogBrowser";
import { BakeryStoreFooter } from "./BakeryStoreFooter";
import styles from "./BakeryCatalogTemplate.module.css";

const CATALOG_SECTION_ID = "bk-catalog-main";

export function BakeryCatalogTemplate({
  tenant,
  landing,
  categories,
  isPreview = false,
}: LumaTemplateProps) {
  const config = resolveBakeryParams(
    landing.themeConfig.templateParams,
    landing.themeConfig
  );
  const motionLevel = landing.themeConfig.motionLevel ?? "subtle";
  const paletteVars = bakeryPaletteToCssVars(config.palette);

  const orderedItems = flattenBakeryItems(categories);
  const serviceStatus = config.showServiceLine
    ? buildBakeryServiceParts(tenant, config.minLeadHours)
    : null;

  const headline = landing.heroConfig.headline?.trim() || tenant.name;
  const subheadline =
    landing.heroConfig.subheadline?.trim() || tenant.description || "";

  return (
    <div
      className={`${styles.root} ${isPreview ? styles.rootPreview : ""}`}
      data-template="bakery-cakes"
      data-luma-motion={motionLevel}
      style={paletteVars as React.CSSProperties}
    >
      <AmbientEffectsOverlay
        effect={landing.themeConfig.ambientEffect}
        contained={isPreview}
      />

      {serviceStatus && serviceStatus.parts.length > 0 && (
        <div className={styles.serviceLine}>
          <div className={styles.serviceLineInner}>
            <span
              className={`${styles.statusDot} ${
                serviceStatus.isOpen ? styles.statusDotOpen : styles.statusDotClosed
              }`}
              aria-hidden="true"
            />
            <BakeryServiceText
              tenant={tenant}
              minLeadHours={config.minLeadHours}
              initialParts={serviceStatus.parts}
            />
          </div>
        </div>
      )}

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
              templateId="bakery-cakes"
              brandColor={config.palette.accent}
              buttonTextColor={config.palette.accentForeground}
              isStoreOpenFallback={tenant.isStoreOpen}
              businessHours={tenant.businessHours}
              catalogItems={orderedItems}
              allowTakeout={tenant.allowTakeout}
              allowDelivery={tenant.allowDelivery}
              allowWhatsAppOrdering={true}
              whatsappNumber={tenant.whatsappNumber || tenant.phone}
              minLeadHours={config.minLeadHours}
              deliveryZonesInfo={config.deliveryZonesInfo}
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

      <main id={CATALOG_SECTION_ID} className={styles.main}>
        <section className={styles.brandIntro} aria-label={`Presentación de ${tenant.name}`}>
          <h1 className={styles.brandHeadline}>{headline}</h1>
          {subheadline && <p className={styles.brandSubheadline}>{subheadline}</p>}

          <div className={styles.trustStrip}>
            <span className={styles.trustItem}>
              {tenant.allowDelivery ? (
                <Truck size={13} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Store size={13} strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>
                {tenant.allowDelivery
                  ? tenant.city
                    ? `Entregas en ${tenant.city}`
                    : "Envíos a domicilio"
                  : "Recogida en tienda"}
              </span>
            </span>

            {config.prepTimeChip && (
              <span className={styles.trustItem}>
                <Sparkles size={13} strokeWidth={1.75} aria-hidden="true" />
                <span>{config.prepTimeChip}</span>
              </span>
            )}

            {(tenant.whatsappUrl || tenant.allowWhatsAppOrdering) && (
              <span className={styles.trustItem}>
                <MessageCircle size={13} strokeWidth={1.75} aria-hidden="true" />
                <span>Pedidos por WhatsApp</span>
              </span>
            )}
          </div>
        </section>

        <BakeryCatalogBrowser
          tenant={tenant}
          categories={categories}
          orderedItems={orderedItems}
          config={config}
          isPreview={isPreview}
        />
      </main>

      {!isPreview && (
        <>
          <BakeryStoreFooter
            tenant={tenant}
            footerConfig={landing.footerConfig}
            deliveryZonesInfo={config.deliveryZonesInfo}
          />

          {config.showWhatsappFab && tenant.whatsappUrl && (
            <a
              href={tenant.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.whatsappFab}
              aria-label="Escribir por WhatsApp"
            >
              <MessageCircle size={22} strokeWidth={1.75} aria-hidden="true" />
            </a>
          )}
        </>
      )}
    </div>
  );
}
