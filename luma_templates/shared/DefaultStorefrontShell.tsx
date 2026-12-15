import React from "react";
import Link from "next/link";
import { Images, Plus } from "lucide-react";
import { LumaLandingHeader } from "@/components/public/LumaLandingHeader";
import type { LumaCatalogItem, LumaTemplateProps } from "../contracts";
import { buildLumaThemeVars, isSectionVisible } from "./themeVars";
import { AmbientEffectsOverlay } from "./AmbientEffectsOverlay";
import { LumaSocialDock } from "./LumaSocialDock";
import { LumaStoreFooter } from "./LumaStoreFooter";
import { LumaBrandMark } from "./LumaBrandMark";
import { formatCOP, getEffectiveItemPrice, getItemPhotoCount } from "./catalogHelpers";
import { flattenCatalogItems } from "@/lib/storefront/catalog-serializer";
import { AddToCartButton } from "./islands/AddToCartButton";
import { CartIsland } from "./islands/CartIsland";
import {
  CatalogFilterController,
  CategoryFilterIsland,
  SearchBarIsland,
} from "./islands/CatalogFilterIsland";
import styles from "./DefaultStorefrontShell.module.css";

interface DefaultStorefrontShellProps extends LumaTemplateProps {
  wrapperClassName?: string;
  wrapperStyle?: React.CSSProperties;
  topSlot?: React.ReactNode;
}

/**
 * Shell base compartido por las plantillas clásicas de Luma (incluyendo catalog-express).
 * Server Component puro con islas cliente mínimas para carrito, buscador y filtros.
 */
export function DefaultStorefrontShell({
  tenant,
  landing,
  categories,
  isPreview = false,
  wrapperClassName,
  wrapperStyle,
  topSlot,
}: DefaultStorefrontShellProps) {
  const showHero = isSectionVisible(landing.sectionsConfig, "hero");
  const showSlides = isSectionVisible(landing.sectionsConfig, "slides");
  const showCatalog = isSectionVisible(landing.sectionsConfig, "catalog");

  const primaryColor = landing.themeConfig.primaryColor || tenant.brandColor || "#1D4ED8";
  const themeVars = buildLumaThemeVars(landing.themeConfig);
  const motionLevel = landing.themeConfig.motionLevel ?? "subtle";
  const ambientEffect = landing.themeConfig.ambientEffect ?? "none";

  const allItems = flattenCatalogItems(categories);
  const tenantKey = tenant.id || tenant.slug;

  return (
    <div
      className={wrapperClassName}
      data-template={landing.templateId}
      data-luma-motion={motionLevel}
      style={{
        ...themeVars,
        position: "relative",
        contain: "style",
        backgroundColor: "var(--luma-surface)",
        color: "var(--luma-text)",
        minHeight: isPreview ? undefined : "100vh",
        paddingBottom: isPreview ? 24 : 84,
        ...wrapperStyle,
      }}
    >
      <AmbientEffectsOverlay
        effect={motionLevel === "none" ? "none" : ambientEffect}
        contained={isPreview}
      />
      {topSlot}

      <header className={styles.topBar}>
        <LumaBrandMark
          name={tenant.name}
          logoUrl={tenant.logoUrl}
          primaryColor={primaryColor}
          size="sm"
          href={isPreview ? undefined : `/${tenant.slug}`}
        />
        {!isPreview && (
          <CartIsland
            tenantId={tenant.id}
            brandColor={primaryColor}
            isStoreOpenFallback={tenant.isStoreOpen}
            businessHours={tenant.businessHours}
            catalogItems={allItems}
            allowTakeout={tenant.allowTakeout}
            allowDelivery={tenant.allowDelivery}
            allowWhatsAppOrdering={true}
            whatsappNumber={tenant.whatsappNumber || tenant.phone}
            isPreview={isPreview}
            pillClassName={styles.cartPill}
            pillStyle={{ backgroundColor: primaryColor }}
            stickyClassName={styles.stickyCart}
            stickyStyle={{ backgroundColor: primaryColor }}
          />
        )}
      </header>

      <LumaLandingHeader
        businessName={tenant.name}
        logoUrl={tenant.logoUrl}
        isOpen={tenant.isStoreOpen}
        whatsappUrl={tenant.whatsappUrl}
        templateId={landing.templateId}
        hero={landing.heroConfig}
        slides={landing.slidesConfig}
        theme={landing.themeConfig}
        showHero={showHero}
        showSlides={showSlides}
        hideBrandBar={true}
      />

      {(showCatalog || isPreview) && (
        <section id="luma-catalog" className={styles.catalogContainer}>
          <SearchBarIsland
            tenantKey={tenantKey}
            tenantSlug={tenant.slug}
            categories={categories}
            primaryColor={primaryColor}
            isPreview={isPreview}
          />

          <CategoryFilterIsland
            tenantKey={tenantKey}
            categories={categories}
            primaryColor={primaryColor}
            isPreview={isPreview}
          />

          <CatalogFilterController
            tenantKey={tenantKey}
            containerId="luma-catalog"
            noticeClassName={styles.activeSearchNotice}
            clearChipClassName={styles.clearSearchChip}
          />

          {isPreview && categories.length === 0 ? (
            <div className={styles.grid}>
              {[
                { name: "Producto destacado", price: 54000 },
                { name: "Edición especial", price: 78000 },
              ].map((sample, idx) => (
                <div key={idx} className={styles.card}>
                  <div className={styles.cardMedia} />
                  <div className={styles.cardBody}>
                    <h3 className={styles.cardTitle}>{sample.name}</h3>
                    <div className={styles.cardFooter}>
                      <span className={styles.cardPrice} style={{ color: primaryColor }}>
                        {formatCOP(sample.price)}
                      </span>
                      <span className={styles.addBtn} style={{ backgroundColor: primaryColor }}>
                        <Plus size={15} />
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : allItems.length === 0 ? (
            <div style={{ textAlign: "center", padding: "32px 12px", opacity: 0.7, fontSize: 14 }}>
              No se encontraron productos en este catálogo.
            </div>
          ) : (
            <div className={styles.grid}>
              {allItems.map((item: LumaCatalogItem) => {
                const pricing = getEffectiveItemPrice(item);
                const photoCount = getItemPhotoCount(item);
                const cardInner = (
                  <>
                    <div className={styles.cardMedia}>
                      {pricing.hasDiscount && pricing.badgeText && (
                        <span className={styles.discountTag}>{pricing.badgeText}</span>
                      )}
                      {photoCount > 1 && (
                        <span className={styles.multiPhotoTag}>
                          <Images size={11} /> {photoCount}
                        </span>
                      )}
                      {item.imageUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          className={styles.cardImg}
                          loading="lazy"
                        />
                      )}
                    </div>
                    <div className={styles.cardBody}>
                      <h3 className={styles.cardTitle}>{item.name}</h3>
                      {item.description && <p className={styles.cardDesc}>{item.description}</p>}
                      <div className={styles.cardFooter}>
                        <div style={{ display: "flex", flexDirection: "column" }}>
                          <span className={styles.cardPrice} style={{ color: primaryColor }}>
                            {formatCOP(pricing.effectivePrice)}
                          </span>
                          {pricing.hasDiscount && pricing.originalPrice && (
                            <span className={styles.cardOldPrice}>
                              {formatCOP(pricing.originalPrice)}
                            </span>
                          )}
                        </div>
                        <AddToCartButton
                          tenantId={tenant.id}
                          tenantSlug={tenant.slug}
                          item={item}
                          isPreview={isPreview}
                          className={styles.addBtn}
                          style={{ backgroundColor: primaryColor }}
                        />
                      </div>
                    </div>
                  </>
                );

                const cardDataAttrs = {
                  "data-luma-card": "true",
                  "data-item-id": item.id,
                  "data-cat-id": item.categoryId ?? "",
                  "data-sub-id": item.subcategoryId ?? "",
                };

                return isPreview ? (
                  <div key={item.id} className={styles.card} {...cardDataAttrs}>
                    {cardInner}
                  </div>
                ) : (
                  <Link
                    key={item.id}
                    href={`/${tenant.slug}/a/${item.slug}`}
                    className={styles.card}
                    {...cardDataAttrs}
                  >
                    {cardInner}
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      )}

      {!isPreview && (
        <>
          <LumaStoreFooter
            tenant={tenant}
            accentColor={primaryColor}
            footerConfig={landing.footerConfig}
            surfaceTone={landing.themeConfig.surfaceTone}
          />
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
