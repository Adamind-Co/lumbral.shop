import React from "react";
import { MessageCircle, ShieldCheck, Store, Truck } from "lucide-react";
import type { LumaTemplateProps } from "../../contracts";
import { AmbientEffectsOverlay } from "../../shared/AmbientEffectsOverlay";
import { LumaBrandMark } from "../../shared/LumaBrandMark";
import { LumaSocialDock } from "../../shared/LumaSocialDock";
import { CartIsland } from "../../shared/islands/CartIsland";
import { modernMarketCssVars, resolveModernMarketParams } from "../utils/config";
import { flattenMarketItems } from "../utils/market-mapping";
import { ModernHeroCarousel } from "./ModernHeroCarousel";
import { ModernMarketBrowser } from "./ModernMarketBrowser";
import { ModernStoreFooter } from "./ModernStoreFooter";
import styles from "./ModernMarketTemplate.module.css";

const CATALOG_SECTION_ID = "mm-catalog-main";

export function ModernMarketTemplate({
  tenant,
  landing,
  categories,
  isPreview = false,
}: LumaTemplateProps) {
  const config = resolveModernMarketParams(
    landing.themeConfig.templateParams,
    landing.themeConfig,
    tenant.brandColor
  );
  const motionLevel = landing.themeConfig.motionLevel ?? "subtle";
  const cssVars = modernMarketCssVars(config.accentColor, config.accentForeground);
  const orderedItems = flattenMarketItems(categories);

  return (
    <div
      className={`${styles.root} ${isPreview ? styles.rootPreview : ""}`}
      data-template="modern-market"
      data-luma-motion={motionLevel}
      style={cssVars as React.CSSProperties}
    >
      <AmbientEffectsOverlay
        effect={landing.themeConfig.ambientEffect}
        contained={isPreview}
      />

      {config.showAnnouncementBar && (
        <div className={styles.announcementBar}>
          <div className={styles.announcementInner}>
            <span>{config.announcementText}</span>
          </div>
        </div>
      )}

      <header className={styles.header}>
        <div className={styles.headerInner}>
          <LumaBrandMark
            name={tenant.name}
            logoUrl={tenant.logoUrl}
            primaryColor={config.accentColor}
            size="sm"
            variant="default"
            href={isPreview ? undefined : `/${tenant.slug}`}
          />

          {!isPreview && (
            <CartIsland
              tenantId={tenant.id}
              templateId="modern-market"
              brandColor={config.accentColor}
              buttonTextColor={config.accentForeground}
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

      <main className={styles.main}>
        <ModernHeroCarousel
          heroConfig={landing.heroConfig}
          slides={landing.slidesConfig}
          fallbackTitle={tenant.name}
          fallbackImage={tenant.coverUrl}
          whatsappUrl={tenant.whatsappUrl}
          catalogHref={`#${CATALOG_SECTION_ID}`}
        />

        {config.showBenefitsStrip && (
          <div className={styles.benefitsStrip} aria-label="Ventajas de compra">
            <div className={styles.benefitItem}>
              {tenant.allowDelivery ? (
                <Truck size={16} strokeWidth={1.5} aria-hidden="true" />
              ) : (
                <Store size={16} strokeWidth={1.5} aria-hidden="true" />
              )}
              <span>
                {tenant.allowDelivery
                  ? tenant.city
                    ? `Envíos en ${tenant.city}`
                    : "Envíos a domicilio"
                  : "Recogida en tienda"}
              </span>
            </div>

            <div className={styles.benefitItem}>
              <ShieldCheck size={16} strokeWidth={1.5} aria-hidden="true" />
              <span>Compra directa y segura</span>
            </div>

            <div className={styles.benefitItem}>
              <MessageCircle size={16} strokeWidth={1.5} aria-hidden="true" />
              <span>Confirmación por WhatsApp</span>
            </div>
          </div>
        )}

        <div id={CATALOG_SECTION_ID}>
          <ModernMarketBrowser
            tenant={tenant}
            categories={categories}
            orderedItems={orderedItems}
            config={config}
            isPreview={isPreview}
          />
        </div>
      </main>

      {!isPreview && (
        <>
          <ModernStoreFooter tenant={tenant} footerConfig={landing.footerConfig} />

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
