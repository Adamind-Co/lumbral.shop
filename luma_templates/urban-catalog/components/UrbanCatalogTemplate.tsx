import React from "react";
import Link from "next/link";
import { Images, Plus, Sparkles } from "lucide-react";
import { flattenCatalogItems } from "@/lib/storefront/catalog-serializer";
import { resolveStoredTemplateParams } from "@/lib/templates/registry";
import type { LumaCatalogItem, LumaTemplateProps } from "../../contracts";
import { isSectionVisible } from "../../shared/themeVars";
import { AmbientEffectsOverlay } from "../../shared/AmbientEffectsOverlay";
import { LumaSocialDock } from "../../shared/LumaSocialDock";
import { LumaBrandMark } from "../../shared/LumaBrandMark";
import {
  formatCOP,
  getEffectiveItemPrice,
  getItemPhotoCount,
} from "../../shared/catalogHelpers";
import { AddToCartButton } from "../../shared/islands/AddToCartButton";
import { CartIsland } from "../../shared/islands/CartIsland";
import {
  CatalogFilterController,
  CategoryFilterIsland,
  SearchBarIsland,
} from "../../shared/islands/CatalogFilterIsland";
import { HeroCtaButton } from "../../shared/islands/StorefrontActionIslands";
import { UrbanCategoryDrawer } from "./UrbanCategoryDrawer";
import { UrbanCategoryStrip } from "./UrbanCategoryStrip";
import { UrbanCatalogMotionGrid } from "./UrbanCatalogMotion";
import { UrbanStoreFooter } from "./UrbanStoreFooter";
import { StoreOpenText } from "../../shared/islands/StoreOpenText";
import styles from "./UrbanCatalogTemplate.module.css";

/**
 * Plantilla Urban Catalog:
 * Estética deportiva/urbana de alto contraste sobre lienzo blanco puro y fondos neutros #ECEFF1,
 * barra lateral hamburguesa con subcategorías desplegables, tarjetas con descuentos destacados
 * y footer arquitectónico alimentado con los datos reales de la tienda.
 */
export function UrbanCatalogTemplate({
  tenant,
  landing,
  categories,
  isPreview = false,
}: LumaTemplateProps) {
  // Urban Catalog utiliza paleta monocromática fija de estudio (colorMode: "fixed")
  const primaryColor = "#111111";
  const motionLevel = landing.themeConfig.motionLevel ?? "subtle";
  const ambientEffect = landing.themeConfig.ambientEffect ?? "none";

  const tplParams = resolveStoredTemplateParams("urban-catalog", landing.themeConfig);
  const showAnnouncementBar = Boolean(tplParams.showAnnouncementBar);
  const showCategoryStrip = Boolean(tplParams.showCategoryStrip);
  const desktopColumns = tplParams.desktopColumns === "3" ? "3" : "4";
  const isPillDiscount = tplParams.discountBadgeStyle === "pill";

  const showHero = isSectionVisible(landing.sectionsConfig, "hero");
  const showSlides = isSectionVisible(landing.sectionsConfig, "slides");
  const showCatalog = isSectionVisible(landing.sectionsConfig, "catalog");

  const activeSlides = landing.slidesConfig.filter((s) => s.isActive && s.imageUrl);
  const allItems = flattenCatalogItems(categories);
  const tenantKey = tenant.id || tenant.slug;

  const announcementText =
    String(tplParams.announcementText ?? "").trim() ||
    landing.heroConfig.subheadline?.trim() ||
    (tenant.allowDelivery
      ? `${tenant.name} · Envíos disponibles`
      : `${tenant.name} · Catálogo oficial`);

  return (
    <div
      className={`${styles.root} ${isPreview ? styles.rootPreview : ""}`}
      data-template="urban-catalog"
      data-luma-motion={motionLevel}
      style={{ "--uc-primary": primaryColor } as React.CSSProperties}
    >
      <AmbientEffectsOverlay
        effect={motionLevel === "none" ? "none" : ambientEffect}
        contained={isPreview}
      />

      {/* Top Announcement Bar */}
      {showAnnouncementBar && (
        <div className={styles.announcementBar}>
          <span className={styles.announcementText}>{announcementText}</span>
          <span className={styles.announcementStatus}>
            <StoreOpenText tenant={tenant} open="ABIERTO" closed="CERRADO" />
          </span>
        </div>
      )}

      {/* Main Header: Hamburger + Brand + Cart */}
      <header className={styles.topNav}>
        <div className={styles.navLeft}>
          <UrbanCategoryDrawer
            tenantKey={tenantKey}
            tenant={tenant}
            categories={categories}
            primaryColor={primaryColor}
            catalogAnchorId="uc-catalog"
            motionLevel={motionLevel}
            isPreview={isPreview}
          />
        </div>

        <div className={styles.navCenter}>
          <LumaBrandMark
            name={tenant.name}
            logoUrl={tenant.logoUrl}
            primaryColor={primaryColor}
            size="sm"
            href={isPreview ? undefined : `/${tenant.slug}`}
          />
        </div>

        <div className={styles.navRight}>
          {!isPreview && (
            <CartIsland
              tenantId={tenant.id}
              templateId="urban-catalog"
              motionLevel={motionLevel}
              brandColor={primaryColor}
              isStoreOpenFallback={tenant.isStoreOpen}
              businessHours={tenant.businessHours}
              catalogItems={allItems}
              allowTakeout={tenant.allowTakeout}
              allowDelivery={tenant.allowDelivery}
              allowWhatsAppOrdering={true}
              whatsappNumber={tenant.whatsappNumber || tenant.phone}
              isPreview={isPreview}
              pillClassName={styles.cartBtn}
              badgeClassName={styles.cartBadge}
              stickyClassName={styles.stickyCart}
            />
          )}
        </div>
      </header>

      {/* Catalog Title & Visual Category Strip */}
      <section className={styles.headerSection}>
        <div className={styles.headlineRow}>
          <h1 className={styles.catalogHeadline}>
            {landing.heroConfig.headline || tenant.name}
            {allItems.length > 0 && (
              <sup className={styles.headlineCount}>{allItems.length}</sup>
            )}
          </h1>

          {showHero && landing.heroConfig.ctaLabel && (
            <HeroCtaButton
              ctaType={landing.heroConfig.ctaType}
              ctaLabel={landing.heroConfig.ctaLabel}
              ctaUrl={landing.heroConfig.ctaUrl}
              whatsappUrl={tenant.whatsappUrl}
              catalogAnchorId="uc-catalog"
              isPreview={isPreview}
              className={styles.heroCompactCta}
            />
          )}
        </div>

        {showHero && landing.heroConfig.imageUrl && (
          <div className={styles.heroBannerWrap}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={landing.heroConfig.imageUrl}
              alt={landing.heroConfig.headline || tenant.name}
              className={styles.heroBannerImg}
              fetchPriority="high"
            />
          </div>
        )}

        {showCategoryStrip && (
          <UrbanCategoryStrip
            tenantKey={tenantKey}
            categories={categories}
            isPreview={isPreview}
          />
        )}
      </section>

      {/* Optional Horizontal Promo Slides */}
      {showSlides && activeSlides.length > 0 && (
        <div className={styles.slidesStrip}>
          {activeSlides.map((slide) => (
            <div key={slide.id} className={styles.slideCard}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={slide.imageUrl}
                alt={slide.title || tenant.name}
                className={styles.slideImg}
                loading="lazy"
              />
              {(slide.title || slide.subtitle) && (
                <div className={styles.slideCaption}>
                  {slide.title && <strong>{slide.title}</strong>}
                  {slide.subtitle && <span>{slide.subtitle}</span>}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Search & Category Filter */}
      {(showCatalog || isPreview) && (
        <section id="uc-catalog" className={styles.catalogWrap}>
          <div className={styles.controlsBar}>
            <SearchBarIsland
              tenantKey={tenantKey}
              tenantSlug={tenant.slug}
              categories={categories}
              primaryColor={primaryColor}
              placeholder={`Buscar en ${tenant.name}...`}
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
              containerId="uc-catalog"
              noticeClassName={styles.activeSearchNotice}
              clearChipClassName={styles.clearSearchChip}
            />
          </div>

          {isPreview && categories.length === 0 ? (
            <UrbanCatalogMotionGrid className={styles.grid} level={motionLevel}>
              {[
                { name: "Referencia destacada", price: 159975, oldPrice: 319950 },
                { name: "Edición urbana", price: 249900, oldPrice: null },
              ].map((sample, idx) => (
                <div key={idx} className={styles.card} data-motion-reveal>
                  <div className={styles.cardMedia}>
                    {sample.oldPrice && <span className={styles.discountBadge}>-50%</span>}
                  </div>
                  <div className={styles.cardBody}>
                    <div className={styles.priceBlock}>
                      <span
                        className={
                          sample.oldPrice ? styles.cardPriceDiscount : styles.cardPrice
                        }
                      >
                        {formatCOP(sample.price)}
                      </span>
                      {sample.oldPrice && (
                        <div className={styles.oldPriceRow}>
                          <span className={styles.cardOldPrice}>
                            {formatCOP(sample.oldPrice)}
                          </span>
                          <span className={styles.oldPriceLabel}>Precio original</span>
                        </div>
                      )}
                    </div>
                    <h3 className={styles.cardTitle}>{sample.name}</h3>
                    <span className={styles.cardCategory}>Colección</span>
                  </div>
                </div>
              ))}
            </UrbanCatalogMotionGrid>
          ) : allItems.length === 0 ? (
            <div className={styles.emptyState}>
              No hay artículos disponibles en este catálogo todavía.
            </div>
          ) : (
            <UrbanCatalogMotionGrid className={styles.grid} data-cols={desktopColumns} level={motionLevel}>
              {allItems.map((item: LumaCatalogItem) => {
                const pricing = getEffectiveItemPrice(item);
                const photoCount = getItemPhotoCount(item);
                const subtitle =
                  item.subcategoryName || item.categoryName || tenant.name;

                const cardInner = (
                  <>
                    <div className={styles.cardMedia}>
                      {pricing.hasDiscount && pricing.badgeText && (
                        <span
                          className={`${styles.discountBadge} ${
                            isPillDiscount ? styles.discountBadgePill : ""
                          }`}
                        >
                          {pricing.badgeText}
                        </span>
                      )}
                      {item.isHighlighted && !pricing.hasDiscount && (
                        <span className={styles.highlightBadge}>
                          <Sparkles size={11} />
                          <span>Destacado</span>
                        </span>
                      )}
                      {photoCount > 1 && (
                        <span className={styles.multiPhotoTag}>
                          <Images size={11} />
                          <span>{photoCount}</span>
                        </span>
                      )}
                      {item.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          className={styles.cardImg}
                          loading="lazy"
                        />
                      ) : (
                        <div className={styles.cardMediaFallback}>
                          <span>{item.name.slice(0, 2).toUpperCase()}</span>
                        </div>
                      )}

                      <AddToCartButton
                        tenantId={tenant.id}
                        tenantSlug={tenant.slug}
                        item={item}
                        isPreview={isPreview}
                        className={styles.quickAddBtn}
                        ariaLabel={`Agregar ${item.name}`}
                      >
                        <Plus size={15} strokeWidth={2.2} />
                      </AddToCartButton>
                    </div>

                    <div className={styles.cardBody}>
                      <div className={styles.priceBlock}>
                        <span
                          className={
                            pricing.hasDiscount
                              ? styles.cardPriceDiscount
                              : styles.cardPrice
                          }
                        >
                          {formatCOP(pricing.effectivePrice)}
                        </span>
                        {pricing.hasDiscount && pricing.originalPrice && (
                          <div className={styles.oldPriceRow}>
                            <span className={styles.cardOldPrice}>
                              {formatCOP(pricing.originalPrice)}
                            </span>
                            <span className={styles.oldPriceLabel}>Precio original</span>
                          </div>
                        )}
                      </div>

                      <h3 className={styles.cardTitle}>{item.name}</h3>
                      <span className={styles.cardCategory}>{subtitle}</span>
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
            </UrbanCatalogMotionGrid>
          )}
        </section>
      )}

      <UrbanStoreFooter
        tenant={tenant}
        categories={categories}
        primaryColor={primaryColor}
        footerConfig={landing.footerConfig}
      />
      {!isPreview && (
          <LumaSocialDock
            tenantId={tenant.id}
            instagramUrl={tenant.instagramUrl}
            facebookUrl={tenant.facebookUrl}
            tiktokUrl={tenant.tiktokUrl}
            isPreview={isPreview}
          />
      )}
    </div>
  );
}
