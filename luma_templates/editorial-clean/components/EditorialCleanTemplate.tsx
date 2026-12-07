import React from "react";
import Link from "next/link";
import { Plus, Images } from "lucide-react";
import type { LumaCatalogItem, LumaTemplateProps } from "../../contracts";
import { isSectionVisible } from "../../shared/themeVars";
import { AmbientEffectsOverlay } from "../../shared/AmbientEffectsOverlay";
import { LumaSocialDock } from "../../shared/LumaSocialDock";
import { LumaStoreFooter } from "../../shared/LumaStoreFooter";
import { LumaBrandMark } from "../../shared/LumaBrandMark";
import { formatCOP, getEffectiveItemPrice, getItemPhotoCount } from "../../shared/catalogHelpers";
import { flattenCatalogItems } from "@/lib/storefront/catalog-serializer";
import { resolveStoredTemplateParams } from "@/lib/templates/registry";
import { AddToCartButton } from "../../shared/islands/AddToCartButton";
import { CartIsland } from "../../shared/islands/CartIsland";
import {
  CatalogFilterController,
  CategoryFilterIsland,
  SearchBarIsland,
} from "../../shared/islands/CatalogFilterIsland";
import { HeroCtaButton } from "../../shared/islands/StorefrontActionIslands";
import styles from "./EditorialCleanTemplate.module.css";

export function EditorialCleanTemplate({
  tenant,
  landing,
  categories,
  isPreview = false,
}: LumaTemplateProps) {
  const primaryColor = landing.themeConfig.primaryColor || "#2563EB";
  const motionLevel = landing.themeConfig.motionLevel ?? "subtle";
  const ambientEffect = landing.themeConfig.ambientEffect ?? "none";
  const tplParams = resolveStoredTemplateParams("editorial-clean", landing.themeConfig);
  const heroContrast =
    tplParams.heroContrast === "soft" || tplParams.heroContrast === "strong"
      ? tplParams.heroContrast
      : "medium";
  const heroOverlayBg =
    heroContrast === "soft"
      ? "linear-gradient(180deg, rgba(15, 23, 42, 0.14) 0%, rgba(15, 23, 42, 0.5) 100%)"
      : heroContrast === "strong"
      ? "linear-gradient(180deg, rgba(15, 23, 42, 0.42) 0%, rgba(15, 23, 42, 0.88) 100%)"
      : "linear-gradient(180deg, rgba(15, 23, 42, 0.25) 0%, rgba(15, 23, 42, 0.72) 100%)";

  const showHero = isSectionVisible(landing.sectionsConfig, "hero");
  const showSlides = isSectionVisible(landing.sectionsConfig, "slides");
  const showCatalog = isSectionVisible(landing.sectionsConfig, "catalog");

  const activeSlides = landing.slidesConfig.filter((s) => s.isActive && s.imageUrl);
  const allItems = flattenCatalogItems(categories);
  const tenantKey = tenant.id || tenant.slug;

  return (
    <div
      className={`${styles.root} ${isPreview ? styles.rootPreview : ""}`}
      data-template="editorial-clean"
      data-luma-motion={motionLevel}
      style={{ "--ec-primary": primaryColor } as React.CSSProperties}
    >
      <AmbientEffectsOverlay
        effect={motionLevel === "none" ? "none" : ambientEffect}
        contained={isPreview}
      />

      {/* Minimal Top Bar with Controlled Brand Logo */}
      <header className={styles.topNav}>
        <LumaBrandMark
          name={tenant.name}
          logoUrl={tenant.logoUrl}
          primaryColor={primaryColor}
          size="sm"
          href={isPreview ? undefined : `/${tenant.slug}`}
        />

        <div className={styles.topActions}>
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
              stickyClassName={styles.stickyCart}
            />
          )}
        </div>
      </header>

      {/* Full-bleed Hero */}
      {showHero && (
        <section className={styles.heroBox}>
          {landing.heroConfig.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={landing.heroConfig.imageUrl}
              alt={landing.heroConfig.headline}
              className={styles.heroImg}
              fetchPriority="high"
            />
          ) : (
            <div
              style={{
                position: "absolute",
                inset: 0,
                background: `linear-gradient(135deg, ${primaryColor} 0%, #0F172A 100%)`,
              }}
            />
          )}
          <div className={styles.heroOverlay} style={{ background: heroOverlayBg }}>
            <h1 className={styles.heroTitle}>{landing.heroConfig.headline || tenant.name}</h1>
            {landing.heroConfig.subheadline && (
              <p className={styles.heroSub}>{landing.heroConfig.subheadline}</p>
            )}
            <HeroCtaButton
              ctaType={landing.heroConfig.ctaType}
              ctaLabel={landing.heroConfig.ctaLabel || "Ver catálogo"}
              ctaUrl={landing.heroConfig.ctaUrl}
              whatsappUrl={tenant.whatsappUrl}
              catalogAnchorId="ec-catalog"
              isPreview={isPreview}
              className={styles.heroCta}
            />
          </div>
        </section>
      )}

      {/* Horizontal Slides */}
      {showSlides && activeSlides.length > 0 && (
        <div className={styles.slidesStrip}>
          {activeSlides.map((slide) => (
            <div key={slide.id} className={styles.slideItem}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={slide.imageUrl}
                alt={slide.title || tenant.name}
                className={styles.slideImg}
                loading="lazy"
              />
            </div>
          ))}
        </div>
      )}

      {/* Search Engine Bar */}
      {(showCatalog || isPreview) && (
        <div className={styles.searchBarStrip}>
          <SearchBarIsland
            tenantKey={tenantKey}
            tenantSlug={tenant.slug}
            categories={categories}
            primaryColor={primaryColor}
            isPreview={isPreview}
          />
        </div>
      )}

      {/* Lookbook Catalog */}
      {(showCatalog || isPreview) && (
        <section id="ec-catalog" className={styles.catalogWrap}>
          <CategoryFilterIsland
            tenantKey={tenantKey}
            categories={categories}
            primaryColor={primaryColor}
            isPreview={isPreview}
          />

          <CatalogFilterController
            tenantKey={tenantKey}
            containerId="ec-catalog"
            noticeClassName={styles.activeSearchNotice}
            clearChipClassName={styles.clearSearchChip}
          />

          {isPreview && categories.length === 0 ? (
            <div className={styles.grid}>
              {[
                { name: "Artículo destacado", price: 65000 },
                { name: "Nueva colección", price: 89000 },
              ].map((sample, idx) => (
                <div key={idx} className={styles.card}>
                  <div className={styles.cardMedia} />
                  <div className={styles.cardBody}>
                    <h3 className={styles.cardTitle}>{sample.name}</h3>
                    <div className={styles.cardFooter}>
                      <span className={styles.cardPrice}>{formatCOP(sample.price)}</span>
                      <span className={styles.addBadge}>
                        <Plus size={15} />
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : allItems.length === 0 ? (
            <div style={{ textAlign: "center", padding: "32px 12px", color: "#64748B", fontSize: 14 }}>
              No hay artículos disponibles en este catálogo todavía.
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
                        <div className={styles.priceStack}>
                          <span className={styles.cardPrice}>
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
                          className={styles.addBadge}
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
