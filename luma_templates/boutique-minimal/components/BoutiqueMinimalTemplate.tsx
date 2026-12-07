import React from "react";
import Link from "next/link";
import { Heart, MessageCircle, Images } from "lucide-react";
import type { LumaCatalogItem, LumaTemplateProps } from "../../contracts";
import { isSectionVisible } from "../../shared/themeVars";
import { AmbientEffectsOverlay } from "../../shared/AmbientEffectsOverlay";
import { LumaSocialDock } from "../../shared/LumaSocialDock";
import { LumaStoreFooter } from "../../shared/LumaStoreFooter";
import { LumaBrandMark } from "../../shared/LumaBrandMark";
import { formatCOP, getEffectiveItemPrice, getItemPhotoCount } from "../../shared/catalogHelpers";
import { countCategoryItems, flattenCatalogItems } from "@/lib/storefront/catalog-serializer";
import { resolveStoredTemplateParams } from "@/lib/templates/registry";
import { AddToCartButton } from "../../shared/islands/AddToCartButton";
import { CartIsland } from "../../shared/islands/CartIsland";
import {
  CatalogFilterController,
  CategoryFilterIsland,
  SearchBarIsland,
} from "../../shared/islands/CatalogFilterIsland";
import {
  BoutiqueCategoryCardButton,
  BoutiqueHeaderSearchToggle,
  BoutiqueHeroCarousel,
  BoutiqueProductsHeading,
} from "./BoutiqueIslands";
import { BOUTIQUE_MINIMAL_META } from "../utils/config";
import styles from "./BoutiqueMinimalTemplate.module.css";

const PREVIEW_CATEGORIES = [
  { id: "prev-1", name: "Tops", subtitle: "Diseños exclusivos", countLabel: "4 ref." },
  { id: "prev-2", name: "Básicas", subtitle: "Para el día a día", countLabel: "6 ref." },
];

export function BoutiqueMinimalTemplate({
  tenant,
  landing,
  categories,
  isPreview = false,
}: LumaTemplateProps) {
  const primaryColor = landing.themeConfig.primaryColor || BOUTIQUE_MINIMAL_META.defaultPrimaryColor;
  const motionLevel = landing.themeConfig.motionLevel ?? "subtle";
  const ambientEffect = landing.themeConfig.ambientEffect ?? "none";

  const showHero = isSectionVisible(landing.sectionsConfig, "hero");
  const showSlides = isSectionVisible(landing.sectionsConfig, "slides");
  const showCatalog = isSectionVisible(landing.sectionsConfig, "catalog");

  const activeSlides = landing.slidesConfig.filter((s) => s.isActive && s.imageUrl);
  const allItems = flattenCatalogItems(categories);
  const tenantKey = tenant.id || tenant.slug;

  const tplParams = resolveStoredTemplateParams("boutique-minimal", landing.themeConfig);
  const showAnnouncementBar = Boolean(tplParams.showAnnouncementBar);
  const announcementText =
    String(tplParams.announcementText ?? "").trim() ||
    landing.heroConfig.subheadline?.trim() ||
    "PEDIDO POR WHATSAPP • NUEVA COLECCIÓN";
  const showEditorialBadge = Boolean(tplParams.showEditorialBadge);
  const heroBadge =
    String(tplParams.editorialBadgeText ?? "").trim() ||
    landing.heroConfig.ctaLabel?.trim() ||
    "NEW DROP";

  return (
    <div
      className={`${styles.root} ${isPreview ? styles.rootPreview : ""}`}
      data-template="boutique-minimal"
      data-luma-motion={motionLevel}
      style={{ "--bm-primary": primaryColor } as React.CSSProperties}
    >
      <AmbientEffectsOverlay
        effect={motionLevel === "none" ? "none" : ambientEffect}
        contained={isPreview}
      />

      {/* Top Announcement Bar */}
      {showAnnouncementBar && (
        <div className={styles.announceBar}>{announcementText}</div>
      )}

      {/* Editorial Header with Brand Logo */}
      <header className={styles.header} style={{ flexWrap: "wrap" }}>
        <BoutiqueHeaderSearchToggle
          tenantKey={tenantKey}
          tenantSlug={tenant.slug}
          categories={categories}
          primaryColor={primaryColor}
          isPreview={isPreview}
        />

        <LumaBrandMark
          name={tenant.name}
          logoUrl={tenant.logoUrl}
          primaryColor={primaryColor}
          size="sm"
          align="center"
          variant="editorial"
          href={isPreview ? undefined : `/${tenant.slug}`}
        />

        {!isPreview ? (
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
            pillClassName={styles.cartBtn}
            badgeClassName={styles.cartBadge}
            showStickyBar={false}
          />
        ) : (
          <div style={{ width: 32 }} />
        )}
      </header>

      {/* Hero / Slides Banner */}
      {(showHero || (showSlides && activeSlides.length > 0)) && (
        <BoutiqueHeroCarousel
          slides={activeSlides}
          fallbackImage={landing.heroConfig.imageUrl}
          fallbackHeadline={landing.heroConfig.headline || tenant.name}
          showHeroBadge={showEditorialBadge}
          heroBadge={heroBadge}
          primaryColor={primaryColor}
        />
      )}

      {/* Categories Showcase */}
      {(showCatalog || isPreview) && (
        <section id="bm-categories" className={styles.sectionWrap}>
          <h2 className={styles.sectionHeading}>Explora nuestras categorías</h2>
          <div className={styles.heartDivider}>
            <span className={styles.heartLine} />
            <Heart size={14} strokeWidth={1.75} />
            <span className={styles.heartLine} />
          </div>

          <div className={styles.categoriesGrid}>
            {isPreview && categories.length === 0
              ? PREVIEW_CATEGORIES.map((cat) => (
                  <div key={cat.id} className={styles.categoryCard}>
                    <div className={styles.categoryMedia}>
                      <div
                        style={{
                          width: "100%",
                          height: "100%",
                          background: `linear-gradient(160deg, #F3E9E2 0%, #E6D5CC 100%)`,
                        }}
                      />
                      <div className={styles.categoryInnerFrame} />
                      <span className={styles.categoryPill}>{cat.name}</span>
                    </div>
                    <div className={styles.categoryFooter}>
                      <span className={styles.categorySub}>{cat.subtitle}</span>
                      <span className={styles.categoryRef}>{cat.countLabel} →</span>
                    </div>
                  </div>
                ))
              : categories.map((cat) => {
                  const thumb =
                    cat.imageUrl ||
                    cat.items.find((i) => i.imageUrl)?.imageUrl ||
                    cat.subcategories?.flatMap((s) => s.items).find((i) => i.imageUrl)?.imageUrl ||
                    null;
                  const totalRef = countCategoryItems(cat);
                  return (
                    <BoutiqueCategoryCardButton
                      key={cat.id}
                      tenantKey={tenantKey}
                      categoryId={cat.id}
                      className={styles.categoryCard}
                    >
                      <div className={styles.categoryMedia}>
                        {thumb ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={thumb}
                            alt={cat.name}
                            className={styles.categoryImg}
                            loading="lazy"
                          />
                        ) : (
                          <div
                            style={{
                              width: "100%",
                              height: "100%",
                              background: "linear-gradient(160deg, #F3E9E2 0%, #E6D5CC 100%)",
                            }}
                          />
                        )}
                        <div className={styles.categoryInnerFrame} />
                        <span className={styles.categoryPill}>{cat.name}</span>
                      </div>
                      <div className={styles.categoryFooter}>
                        <span className={styles.categorySub}>
                          {cat.description || "Ver colección"}
                        </span>
                        <span className={styles.categoryRef}>{totalRef} ref. →</span>
                      </div>
                    </BoutiqueCategoryCardButton>
                  );
                })}
          </div>

          {/* Subcategory Filter & Search Bar */}
          {!isPreview && (
            <div id="bm-products" style={{ marginTop: 20 }}>
              <div style={{ marginBottom: 12 }}>
                <SearchBarIsland
                  tenantKey={tenantKey}
                  tenantSlug={tenant.slug}
                  categories={categories}
                  primaryColor={primaryColor}
                  isPreview={isPreview}
                />
              </div>

              <CategoryFilterIsland
                tenantKey={tenantKey}
                categories={categories}
                primaryColor={primaryColor}
                isPreview={isPreview}
              />

              <BoutiqueProductsHeading
                tenantKey={tenantKey}
                categories={categories.map((c) => ({ id: c.id, name: c.name }))}
              />

              <CatalogFilterController
                tenantKey={tenantKey}
                containerId="bm-products"
              />

              {allItems.length === 0 ? (
                <div style={{ textAlign: "center", padding: "24px 12px", color: "#6b5e60", fontSize: 14 }}>
                  No encontramos artículos disponibles todavía.
                </div>
              ) : (
                <div className={styles.productsGrid}>
                  {allItems.map((item: LumaCatalogItem) => {
                    const pricing = getEffectiveItemPrice(item);
                    const photoCount = getItemPhotoCount(item);
                    return (
                      <Link
                        key={item.id}
                        href={`/${tenant.slug}/a/${item.slug}`}
                        className={styles.productCard}
                        data-luma-card="true"
                        data-item-id={item.id}
                        data-cat-id={item.categoryId ?? ""}
                        data-sub-id={item.subcategoryId ?? ""}
                      >
                        <div className={styles.productImgWrap}>
                          {pricing.hasDiscount && pricing.badgeText && (
                            <span className={styles.discountTag}>{pricing.badgeText}</span>
                          )}
                          {photoCount > 1 && (
                            <span className={styles.multiPhotoTag}>
                              <Images size={11} /> {photoCount}
                            </span>
                          )}
                          {item.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={item.imageUrl}
                              alt={item.name}
                              className={styles.productImg}
                              loading="lazy"
                            />
                          ) : (
                            <div
                              style={{
                                width: "100%",
                                height: "100%",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontSize: 12,
                                color: "#8B7D80",
                              }}
                            >
                              Sin foto
                            </div>
                          )}
                        </div>
                        <div className={styles.productBody}>
                          <h4 className={styles.productName}>{item.name}</h4>
                          <div className={styles.productFooter}>
                            <div style={{ display: "flex", flexDirection: "column" }}>
                              <p className={styles.productPrice}>
                                {formatCOP(pricing.effectivePrice)}
                              </p>
                              {pricing.hasDiscount && pricing.originalPrice && (
                                <span className={styles.productOldPrice}>
                                  {formatCOP(pricing.originalPrice)}
                                </span>
                              )}
                            </div>
                            <AddToCartButton
                              tenantId={tenant.id}
                              tenantSlug={tenant.slug}
                              item={item}
                              isPreview={isPreview}
                              className={styles.productQuickAdd}
                            />
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {tenant.description && (
        <div className={styles.bottomNotice}>{tenant.description}</div>
      )}

      {!isPreview && tenant.whatsappUrl && (
        <a
          href={tenant.whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.whatsappFloat}
          aria-label="Escribir por WhatsApp"
        >
          <MessageCircle size={24} />
        </a>
      )}

      {!isPreview && (
        <>
          <LumaStoreFooter
            tenant={tenant}
            accentColor={primaryColor}
            footerConfig={landing.footerConfig}
            surfaceTone="soft"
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
