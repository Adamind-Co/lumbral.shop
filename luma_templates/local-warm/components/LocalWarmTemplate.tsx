import React from "react";
import Link from "next/link";
import { MessageCircle, Plus } from "lucide-react";
import type { LumaCatalogItem, LumaTemplateProps } from "../../contracts";
import { isSectionVisible } from "../../shared/themeVars";
import { AmbientEffectsOverlay } from "../../shared/AmbientEffectsOverlay";
import { LumaSocialDock } from "../../shared/LumaSocialDock";
import { LumaStoreFooter } from "../../shared/LumaStoreFooter";
import { LumaBrandMark } from "../../shared/LumaBrandMark";
import { formatCOP, getEffectiveItemPrice } from "../../shared/catalogHelpers";
import { AddToCartButton } from "../../shared/islands/AddToCartButton";
import { CartIsland } from "../../shared/islands/CartIsland";
import {
  CatalogFilterController,
  CategoryFilterIsland,
  SearchBarIsland,
} from "../../shared/islands/CatalogFilterIsland";
import { StoreOpenBadge } from "../../shared/islands/StorefrontActionIslands";
import { flattenCatalogItems } from "@/lib/storefront/catalog-serializer";
import { resolveStoredTemplateParams } from "@/lib/templates/registry";
import styles from "./LocalWarmTemplate.module.css";

export function LocalWarmTemplate({
  tenant,
  landing,
  categories,
  isPreview = false,
}: LumaTemplateProps) {
  const primaryColor = landing.themeConfig.primaryColor || "#0D9488";
  const motionLevel = landing.themeConfig.motionLevel ?? "subtle";
  const ambientEffect = landing.themeConfig.ambientEffect ?? "none";
  const tplParams = resolveStoredTemplateParams("local-warm", landing.themeConfig);
  const showOpenStatus = Boolean(tplParams.showOpenStatus);

  const showHero = isSectionVisible(landing.sectionsConfig, "hero");
  const showCatalog = isSectionVisible(landing.sectionsConfig, "catalog");
  const tenantKey = tenant.id || tenant.slug;
  const allItems = flattenCatalogItems(categories);

  const groups: Array<{ id: string; title: string; items: LumaCatalogItem[] }> = [];
  for (const root of categories) {
    if (root.items.length > 0) {
      groups.push({ id: root.id, title: root.name, items: root.items });
    }
    for (const sub of root.subcategories ?? []) {
      if (sub.items.length > 0) {
        groups.push({ id: sub.id, title: `${root.name} › ${sub.name}`, items: sub.items });
      }
    }
  }

  return (
    <div
      className={`${styles.root} ${isPreview ? styles.rootPreview : ""}`}
      data-template="local-warm"
      data-luma-motion={motionLevel}
      style={{ "--lw-primary": primaryColor } as React.CSSProperties}
    >
      <AmbientEffectsOverlay
        effect={motionLevel === "none" ? "none" : ambientEffect}
        contained={isPreview}
      />

      {/* Sticky Brand & Cart Header */}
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
            pillClassName={styles.topCartBtn}
            stickyClassName={styles.stickyCart}
          />
        )}
      </header>

      <div className={styles.container}>
        {/* Warm Profile Card */}
        {showHero && (
          <section className={styles.profileCard}>
            <div className={styles.profileTop}>
              {tenant.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={tenant.logoUrl}
                  alt={tenant.name}
                  className={styles.avatar}
                  style={{
                    objectFit: "contain",
                    background: "#FFFFFF",
                    border: "1px solid #EDE7DE",
                    padding: 4,
                  }}
                />
              ) : (
                <div className={styles.avatar}>{tenant.name.charAt(0).toUpperCase()}</div>
              )}
              <div>
                <h1 className={styles.bizName}>{tenant.name}</h1>
                {showOpenStatus && (
                  <StoreOpenBadge
                    businessHours={tenant.businessHours}
                    fallbackOpen={tenant.isStoreOpen}
                    className={styles.statusLine}
                  />
                )}
              </div>
            </div>

            {landing.heroConfig.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={landing.heroConfig.imageUrl}
                alt={landing.heroConfig.headline}
                className={styles.heroImg}
                fetchPriority="high"
              />
            )}

            <h2 className={styles.headline}>{landing.heroConfig.headline || tenant.name}</h2>
            {landing.heroConfig.subheadline && (
              <p className={styles.sub}>{landing.heroConfig.subheadline}</p>
            )}

            {tenant.whatsappUrl && (
              <a
                href={isPreview ? undefined : tenant.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.waBtn}
              >
                <MessageCircle size={17} />
                <span>Escribir por WhatsApp</span>
              </a>
            )}
          </section>
        )}

        {/* Search Bar + Compact Horizontal List Catalog */}
        {(showCatalog || isPreview) && (
          <section id="lw-catalog" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <SearchBarIsland
              tenantKey={tenantKey}
              tenantSlug={tenant.slug}
              categories={categories}
              primaryColor={primaryColor}
              isPreview={isPreview}
            />

            {isPreview && categories.length === 0 ? (
              <div className={styles.list}>
                {[
                  { name: "Artículo recomendado", desc: "Listo para pedir", price: 32000 },
                  { name: "Favorito del día", desc: "Entrega rápida", price: 45000 },
                ].map((sample, idx) => (
                  <div key={idx} className={styles.rowCard}>
                    <div className={styles.rowThumb} />
                    <div className={styles.rowInfo}>
                      <h3 className={styles.rowName}>{sample.name}</h3>
                      <p className={styles.rowDesc}>{sample.desc}</p>
                      <span className={styles.rowPrice}>{formatCOP(sample.price)}</span>
                    </div>
                    <span className={styles.rowAdd}>
                      <Plus size={18} />
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <>
                <CategoryFilterIsland
                  tenantKey={tenantKey}
                  categories={categories}
                  primaryColor={primaryColor}
                  isPreview={isPreview}
                />

                <CatalogFilterController
                  tenantKey={tenantKey}
                  containerId="lw-catalog"
                />

                {groups.length === 0 ? (
                  <div style={{ textAlign: "center", padding: "24px 12px", color: "#78716C", fontSize: 14 }}>
                    No encontramos artículos para esta selección.
                  </div>
                ) : (
                  groups.map((group) => (
                    <div key={group.id} data-luma-group="true" style={{ marginBottom: 14 }}>
                      <h3 className={styles.catTitle}>{group.title}</h3>
                      <div className={styles.list}>
                        {group.items.map((item: LumaCatalogItem) => {
                          const pricing = getEffectiveItemPrice(item);
                          const rowInner = (
                            <>
                              <div className={styles.rowThumbWrap}>
                                {item.imageUrl ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={item.imageUrl}
                                    alt={item.name}
                                    className={styles.rowThumb}
                                    loading="lazy"
                                  />
                                ) : (
                                  <div className={styles.rowThumb} />
                                )}
                                {pricing.hasDiscount && pricing.badgeText && (
                                  <span className={styles.rowDiscountBadge}>
                                    {pricing.badgeText}
                                  </span>
                                )}
                              </div>
                              <div className={styles.rowInfo}>
                                <h4 className={styles.rowName}>{item.name}</h4>
                                {item.description && (
                                  <p className={styles.rowDesc}>{item.description}</p>
                                )}
                                <div className={styles.rowPriceRow}>
                                  <span className={styles.rowPrice}>
                                    {formatCOP(pricing.effectivePrice)}
                                  </span>
                                  {pricing.hasDiscount && pricing.originalPrice && (
                                    <span className={styles.rowOldPrice}>
                                      {formatCOP(pricing.originalPrice)}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <AddToCartButton
                                tenantId={tenant.id}
                                tenantSlug={tenant.slug}
                                item={item}
                                isPreview={isPreview}
                                className={styles.rowAdd}
                              >
                                <Plus size={18} />
                              </AddToCartButton>
                            </>
                          );

                          const cardDataAttrs = {
                            "data-luma-card": "true",
                            "data-item-id": item.id,
                            "data-cat-id": item.categoryId ?? "",
                            "data-sub-id": item.subcategoryId ?? "",
                          };

                          return isPreview ? (
                            <div key={item.id} className={styles.rowCard} {...cardDataAttrs}>
                              {rowInner}
                            </div>
                          ) : (
                            <Link
                              key={item.id}
                              href={`/${tenant.slug}/a/${item.slug}`}
                              className={styles.rowCard}
                              {...cardDataAttrs}
                            >
                              {rowInner}
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
              </>
            )}
          </section>
        )}
      </div>

      {!isPreview && (
        <>
          <LumaStoreFooter
            tenant={tenant}
            accentColor={primaryColor}
            footerConfig={landing.footerConfig}
            surfaceTone="warm"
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
