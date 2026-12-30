"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  MessageCircle,
  Share2,
  ShoppingBag,
  X,
} from "lucide-react";
import type { LumaProductDetailProps } from "../../contracts";
import { LumaBrandMark } from "../../shared/LumaBrandMark";
import { LumaSocialDock } from "../../shared/LumaSocialDock";
import { useProductDetailState } from "../../shared/useProductDetailState";
import { modernMarketCssVars, resolveModernMarketParams } from "../utils/config";
import { ModernCartDrawer } from "./ModernCartDrawer";
import { ModernProductCard } from "./ModernProductCard";
import { ModernStoreFooter } from "./ModernStoreFooter";
import { useIsStoreOpen } from "../../shared/useStoreStatus";
import styles from "./ModernProductDetail.module.css";

export function ModernProductDetail({
  tenant,
  landing,
  item,
  relatedItems,
}: LumaProductDetailProps) {
  const isStoreOpen = useIsStoreOpen(tenant);
  const config = resolveModernMarketParams(
    landing.themeConfig.templateParams,
    landing.themeConfig,
    tenant.brandColor
  );
  const motionLevel = landing.themeConfig.motionLevel ?? "subtle";
  const cssVars = modernMarketCssVars(config.accentColor, config.accentForeground);

  const {
    images,
    activeImageIndex,
    setActiveImageIndex,
    currentPhoto,
    goPrevImage,
    goNextImage,
    lightboxSrc,
    setLightboxSrc,
    pricing,
    selections,
    toggleOption,
    isSelectionValid,
    unitPrice,
    lineSubtotal,
    quantity,
    incrementQuantity,
    decrementQuantity,
    cart,
    setCart,
    totalItems,
    cartOpen,
    setCartOpen,
    handleAddToCart,
    copied,
    handleShare,
    directWhatsAppUrl,
    formatCOP,
  } = useProductDetailState({ tenant, item });

  const visibleRelated = relatedItems.slice(0, 4);
  const photoBadge = !item.isAvailable
    ? "Agotado"
    : pricing.hasDiscount && pricing.badgeText
      ? pricing.badgeText
      : null;

  const ctaLabel = !item.isAvailable
    ? "Agotado"
    : !isSelectionValid
      ? "Elige las opciones requeridas"
      : `Agregar a la bolsa · ${formatCOP(lineSubtotal)}`;

  return (
    <div
      className={styles.root}
      data-template-product-detail="modern-market"
      data-luma-motion={motionLevel}
      style={cssVars as React.CSSProperties}
    >
      <header className={styles.topNav}>
        <Link href={`/${tenant.slug}`} className={styles.backLink}>
          <ArrowLeft size={16} strokeWidth={1.5} aria-hidden="true" />
          <span>Catálogo</span>
        </Link>

        <LumaBrandMark
          name={tenant.name}
          logoUrl={tenant.logoUrl}
          primaryColor={config.accentColor}
          size="sm"
          variant="default"
          href={`/${tenant.slug}`}
        />

        <button
          type="button"
          className={styles.cartBtn}
          aria-label="Abrir bolsa de compras"
          onClick={() => setCartOpen(true)}
        >
          <ShoppingBag size={16} strokeWidth={1.5} aria-hidden="true" />
          <span className={styles.cartCount}>{totalItems}</span>
        </button>
      </header>

      <main className={styles.main}>
        <nav className={styles.breadcrumb} aria-label="Ruta del producto">
          <Link href={`/${tenant.slug}`} className={styles.breadcrumbLink}>
            Catálogo
          </Link>
          {item.categoryName && (
            <>
              <span aria-hidden="true">/</span>
              <Link
                href={`/${tenant.slug}?cat=${encodeURIComponent(item.categoryId || "")}`}
                className={styles.breadcrumbLink}
              >
                {item.categoryName}
              </Link>
            </>
          )}
          <span aria-hidden="true">/</span>
          <span>{item.name}</span>
        </nav>

        <div className={styles.productGrid}>
          <div className={styles.gallery}>
            <div
              className={`${styles.mainMedia} ${
                config.imageRatio === "4:5"
                  ? styles.mainMediaPortrait
                  : styles.mainMediaSquare
              }`}
            >
              {photoBadge && <span className={styles.mediaBadge}>{photoBadge}</span>}

              {currentPhoto ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={currentPhoto} alt={item.name} className={styles.mainImg} />
                  <button
                    type="button"
                    className={styles.zoomBtn}
                    aria-label="Ampliar fotografía"
                    onClick={() => setLightboxSrc(currentPhoto)}
                  >
                    <Maximize2 size={16} strokeWidth={1.5} aria-hidden="true" />
                  </button>
                </>
              ) : null}

              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    className={`${styles.navArrow} ${styles.navPrev}`}
                    aria-label="Foto anterior"
                    onClick={goPrevImage}
                  >
                    <ChevronLeft size={18} strokeWidth={1.5} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className={`${styles.navArrow} ${styles.navNext}`}
                    aria-label="Foto siguiente"
                    onClick={goNextImage}
                  >
                    <ChevronRight size={18} strokeWidth={1.5} aria-hidden="true" />
                  </button>
                </>
              )}
            </div>

            {images.length > 1 && (
              <div className={styles.thumbsRow}>
                {images.map((src, idx) => (
                  <button
                    key={`${src}-${idx}`}
                    type="button"
                    className={`${styles.thumbBtn} ${
                      idx === activeImageIndex ? styles.thumbBtnActive : ""
                    }`}
                    onClick={() => setActiveImageIndex(idx)}
                    aria-label={`Ver foto ${idx + 1}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt="" className={styles.thumbImg} />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className={styles.infoCol}>
            <h1 className={styles.title}>{item.name}</h1>

            <div className={styles.priceRow}>
              <span className={styles.price}>{formatCOP(unitPrice)}</span>
              {pricing.hasDiscount && pricing.originalPrice && (
                <span className={styles.comparePrice}>
                  {formatCOP(pricing.originalPrice)}
                </span>
              )}
            </div>

            {item.description && <p className={styles.description}>{item.description}</p>}

            {(item.modifierGroups ?? []).map((group) => {
              const selectedIds = selections[group.id] || [];
              return (
                <div key={group.id} className={styles.modifierGroup}>
                  <div className={styles.modifierHeader}>
                    <span className={styles.modifierName}>{group.name}</span>
                    <span className={styles.modifierMeta}>
                      {group.isRequired || group.minSelections > 0
                        ? "Requerido"
                        : `Hasta ${group.maxSelections}`}
                    </span>
                  </div>
                  <div className={styles.optionsGrid}>
                    {group.options.map((opt) => {
                      const selected = selectedIds.includes(opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={!opt.isAvailable}
                          className={`${styles.optionBtn} ${
                            selected ? styles.optionBtnSelected : ""
                          }`}
                          onClick={() =>
                            toggleOption(group.id, opt.id, group.maxSelections)
                          }
                        >
                          {selected && <Check size={14} strokeWidth={2} aria-hidden="true" />}
                          <span>{opt.name}</span>
                          {opt.priceExtra > 0 && (
                            <span className={styles.optionExtra}>
                              +{formatCOP(opt.priceExtra)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            <div className={styles.purchaseRow}>
              <div className={styles.qtyBox}>
                <button
                  type="button"
                  className={styles.qtyBtn}
                  onClick={decrementQuantity}
                  aria-label="Disminuir cantidad"
                >
                  -
                </button>
                <span className={styles.qtyValue}>{quantity}</span>
                <button
                  type="button"
                  className={styles.qtyBtn}
                  onClick={incrementQuantity}
                  aria-label="Aumentar cantidad"
                >
                  +
                </button>
              </div>

              <button
                type="button"
                className={styles.addBtn}
                disabled={!item.isAvailable}
                onClick={handleAddToCart}
              >
                {ctaLabel}
              </button>
            </div>

            <div className={styles.secondaryActions}>
              <button type="button" className={styles.secondaryBtn} onClick={handleShare}>
                <Share2 size={15} strokeWidth={1.5} aria-hidden="true" />
                <span>{copied ? "Enlace copiado" : "Compartir"}</span>
              </button>

              {directWhatsAppUrl && (
                <a
                  href={directWhatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.secondaryBtn}
                >
                  <MessageCircle size={15} strokeWidth={1.5} aria-hidden="true" />
                  <span>Consultar por WhatsApp</span>
                </a>
              )}
            </div>

            {config.shippingNote && (
              <div className={styles.shippingNoteCard}>{config.shippingNote}</div>
            )}
          </div>
        </div>

        {visibleRelated.length > 0 && (
          <section className={styles.relatedSection} aria-label="Productos relacionados">
            <h2 className={styles.relatedHeading}>Productos relacionados</h2>
            <div className={styles.relatedGrid}>
              {visibleRelated.map((rel) => (
                <ModernProductCard
                  key={rel.id}
                  tenantId={tenant.id}
                  tenantSlug={tenant.slug}
                  item={rel}
                  imageRatio={config.imageRatio}
                />
              ))}
            </div>
          </section>
        )}
      </main>

      <ModernStoreFooter tenant={tenant} footerConfig={landing.footerConfig} />

      <LumaSocialDock
        tenantId={tenant.id}
        instagramUrl={tenant.instagramUrl}
        facebookUrl={tenant.facebookUrl}
        tiktokUrl={tenant.tiktokUrl}
      />

      <ModernCartDrawer
        tenantId={tenant.id}
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        setCart={setCart}
        brandColor={config.accentColor}
        buttonTextColor={config.accentForeground}
        isStoreOpen={isStoreOpen}
        allowTakeout={tenant.allowTakeout}
        allowDelivery={tenant.allowDelivery}
        allowWhatsAppOrdering={true}
        whatsappNumber={tenant.whatsappNumber || tenant.phone}
      />

      {lightboxSrc && (
        <div
          className={styles.lightboxOverlay}
          role="dialog"
          aria-modal="true"
          aria-label="Vista ampliada"
          onClick={() => setLightboxSrc(null)}
        >
          <button
            type="button"
            className={styles.lightboxClose}
            aria-label="Cerrar vista ampliada"
            onClick={() => setLightboxSrc(null)}
          >
            <X size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightboxSrc}
            alt={item.name}
            className={styles.lightboxImg}
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
