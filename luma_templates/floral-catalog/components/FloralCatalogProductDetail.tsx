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
import { FloralCartDrawer } from "./FloralCartDrawer";
import type { LumaProductDetailProps } from "../../contracts";
import { LumaBrandMark } from "../../shared/LumaBrandMark";
import { LumaSocialDock } from "../../shared/LumaSocialDock";
import { useProductDetailState } from "../../shared/useProductDetailState";
import { resolveFloralParams } from "../utils/config";
import { getSizeGroup, getStartingPrice } from "../utils/floral-mapping";
import { paletteToCssVars } from "../utils/palettes";
import { FloralInfoAccordion } from "./FloralInfoAccordion";
import { FloralStoreFooter } from "./FloralStoreFooter";
import { useIsStoreOpen } from "../../shared/useStoreStatus";
import styles from "./FloralCatalogProductDetail.module.css";

/**
 * Vista de detalle de arreglo floral dedicada a la plantilla `floral-catalog`.
 * Presenta galería vertical, selector de tamaño con precio real por opción,
 * acción única de pedido y acordeones de composición, cuidados y entrega.
 */
export function FloralCatalogProductDetail({
  tenant,
  landing,
  item,
  relatedItems,
}: LumaProductDetailProps) {
  const isStoreOpen = useIsStoreOpen(tenant);
  const config = resolveFloralParams(
    landing.themeConfig.templateParams,
    landing.themeConfig
  );
  const motionLevel = landing.themeConfig.motionLevel ?? "subtle";
  const paletteVars = paletteToCssVars(config.palette);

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

  const sizeGroup = getSizeGroup(item);
  const visibleRelated = relatedItems.slice(0, 4);

  const photoBadge = !item.isAvailable
    ? "Agotado hoy"
    : pricing.hasDiscount && pricing.badgeText
      ? pricing.badgeText
      : null;

  const ctaLabel = !item.isAvailable
    ? "Agotado hoy"
    : !isSelectionValid
      ? "Elige las opciones requeridas"
      : `Agregar al pedido · ${formatCOP(lineSubtotal)}`;

  return (
    <div
      className={styles.root}
      data-template-product-detail="floral-catalog"
      data-luma-motion={motionLevel}
      style={paletteVars as React.CSSProperties}
    >
      <header className={styles.topNav}>
        <Link href={`/${tenant.slug}`} className={styles.backLink}>
          <ArrowLeft size={16} strokeWidth={1.5} aria-hidden="true" />
          <span>Catálogo</span>
        </Link>

        <LumaBrandMark
          name={tenant.name}
          logoUrl={tenant.logoUrl}
          primaryColor={config.palette.accent}
          size="sm"
          variant="editorial"
          href={`/${tenant.slug}`}
        />

        <button
          type="button"
          className={styles.cartBtn}
          aria-label="Abrir carrito"
          onClick={() => setCartOpen(true)}
        >
          <ShoppingBag size={16} strokeWidth={1.5} aria-hidden="true" />
          <span className={styles.cartCount}>{totalItems}</span>
        </button>
      </header>

      <main className={styles.main}>
        <nav className={styles.breadcrumb} aria-label="Ruta del arreglo">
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
          {item.subcategoryName && (
            <>
              <span aria-hidden="true">/</span>
              <Link
                href={`/${tenant.slug}?cat=${encodeURIComponent(
                  item.categoryId || ""
                )}&sub=${encodeURIComponent(item.subcategoryId || "")}`}
                className={styles.breadcrumbLink}
              >
                {item.subcategoryName}
              </Link>
            </>
          )}
          <span aria-hidden="true">/</span>
          <span className={styles.breadcrumbCurrent}>{item.name}</span>
        </nav>

        <div className={styles.productLayout}>
          {/* Columna izquierda: galería vertical */}
          <div className={styles.galleryCol}>
            <div
              className={`${styles.mainImageBox} ${
                config.imageRatio === "1:1"
                  ? styles.mainImageSquare
                  : styles.mainImagePortrait
              }`}
            >
              {photoBadge && (
                <span
                  className={`${styles.photoBadge} ${
                    !item.isAvailable ? styles.photoBadgeMuted : styles.photoBadgeOffer
                  }`}
                >
                  {photoBadge}
                </span>
              )}

              {currentPhoto ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={currentPhoto}
                    alt={item.name}
                    className={styles.mainImage}
                    onClick={() => setLightboxSrc(currentPhoto)}
                  />
                  <button
                    type="button"
                    className={styles.zoomBtn}
                    aria-label="Ampliar fotografía"
                    onClick={() => setLightboxSrc(currentPhoto)}
                  >
                    <Maximize2 size={15} strokeWidth={1.5} aria-hidden="true" />
                  </button>
                </>
              ) : (
                <div className={styles.placeholderImage}>Sin fotografía</div>
              )}

              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    className={`${styles.galleryArrow} ${styles.galleryArrowPrev}`}
                    aria-label="Foto anterior"
                    onClick={goPrevImage}
                  >
                    <ChevronLeft size={18} strokeWidth={1.5} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className={`${styles.galleryArrow} ${styles.galleryArrowNext}`}
                    aria-label="Siguiente foto"
                    onClick={goNextImage}
                  >
                    <ChevronRight size={18} strokeWidth={1.5} aria-hidden="true" />
                  </button>
                </>
              )}
            </div>

            {images.length > 1 && (
              <div className={styles.thumbsRow}>
                {images.map((url, idx) => (
                  <button
                    key={`${url}-${idx}`}
                    type="button"
                    className={`${styles.thumbBtn} ${
                      idx === activeImageIndex ? styles.thumbBtnActive : ""
                    }`}
                    onClick={() => setActiveImageIndex(idx)}
                    aria-label={`Ver foto ${idx + 1}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={url}
                      alt={`${item.name} ${idx + 1}`}
                      className={styles.thumbImg}
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Columna derecha: título, precio en vivo, tamaños, extras, CTA */}
          <div className={styles.infoCol}>
            <div className={styles.metaRow}>
              <span className={styles.categoryLabel}>
                {item.subcategoryName || item.categoryName || tenant.name}
              </span>
              <button
                type="button"
                className={styles.shareBtn}
                onClick={handleShare}
              >
                {copied ? (
                  <Check size={14} strokeWidth={1.5} aria-hidden="true" />
                ) : (
                  <Share2 size={14} strokeWidth={1.5} aria-hidden="true" />
                )}
                <span>{copied ? "Copiado" : "Compartir"}</span>
              </button>
            </div>

            <h1 className={styles.productTitle}>{item.name}</h1>

            <div className={styles.pricingBox}>
              <div className={styles.priceRow}>
                <span className={styles.effectivePrice}>{formatCOP(unitPrice)}</span>
                {pricing.hasDiscount && pricing.originalPrice && (
                  <span className={styles.originalPrice}>
                    {formatCOP(pricing.originalPrice)}
                  </span>
                )}
              </div>

              {pricing.hasDiscount && pricing.endsAt && (
                <p className={styles.promoDeadline}>
                  Precio vigente hasta el{" "}
                  {new Date(pricing.endsAt).toLocaleDateString("es-CO", {
                    day: "numeric",
                    month: "short",
                  })}
                </p>
              )}
            </div>

            {item.description && (
              <p className={styles.productDescription}>{item.description}</p>
            )}

            {/* Selector de tamaño y extras opcionales */}
            {item.modifierGroups && item.modifierGroups.length > 0 && (
              <div className={styles.modifiersBlock}>
                {item.modifierGroups.map((group) => {
                  const chosen = selections[group.id] || [];
                  const isSize = sizeGroup?.id === group.id;

                  return (
                    <div key={group.id} className={styles.groupBlock}>
                      <div className={styles.groupHeader}>
                        <h2 className={styles.groupTitle}>{group.name}</h2>
                        <span className={styles.groupMeta}>
                          {group.isRequired
                            ? "Obligatorio"
                            : group.maxSelections > 1
                              ? `Opcional · hasta ${group.maxSelections}`
                              : "Opcional"}
                        </span>
                      </div>

                      <div className={styles.optionGrid}>
                        {group.options.map((opt) => {
                          const selected = chosen.includes(opt.id);
                          const disabled = !opt.isAvailable;
                          const optionPriceLabel = isSize
                            ? formatCOP(pricing.effectivePrice + opt.priceExtra)
                            : opt.priceExtra > 0
                              ? `+${formatCOP(opt.priceExtra)}`
                              : "Incluido";

                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={disabled}
                              aria-pressed={selected}
                              onClick={() => {
                                if (!disabled) {
                                  toggleOption(group.id, opt.id, group.maxSelections);
                                }
                              }}
                              className={`${styles.optionBtn} ${
                                selected ? styles.optionBtnSelected : ""
                              } ${disabled ? styles.optionBtnDisabled : ""}`}
                            >
                              <span className={styles.optionName}>{opt.name}</span>
                              <span className={styles.optionPrice}>{optionPriceLabel}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Cantidad + CTA único */}
            <div className={styles.purchaseBlock}>
              <div className={styles.purchaseRow}>
                <div className={styles.qtyBox}>
                  <button
                    type="button"
                    className={styles.qtyBtn}
                    aria-label="Disminuir cantidad"
                    onClick={decrementQuantity}
                  >
                    −
                  </button>
                  <span className={styles.qtyValue}>{quantity}</span>
                  <button
                    type="button"
                    className={styles.qtyBtn}
                    aria-label="Aumentar cantidad"
                    onClick={incrementQuantity}
                  >
                    +
                  </button>
                </div>

                <button
                  type="button"
                  className={styles.primaryCta}
                  disabled={!item.isAvailable || !isSelectionValid}
                  onClick={handleAddToCart}
                >
                  {ctaLabel}
                </button>
              </div>

              <p className={styles.whatsappCoordNote}>
                Puedes escribir la dedicatoria en tu pedido o coordinarla junto con la entrega por WhatsApp.
              </p>

              {directWhatsAppUrl && (
                <a
                  href={directWhatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.whatsappTextLink}
                >
                  <MessageCircle size={15} strokeWidth={1.5} aria-hidden="true" />
                  <span>Preguntar por WhatsApp</span>
                </a>
              )}
            </div>

            {config.seasonalNote && (
              <p className={styles.seasonalNote}>{config.seasonalNote}</p>
            )}

            <FloralInfoAccordion details={item.details} />
          </div>
        </div>

        {visibleRelated.length > 0 && (
          <section className={styles.relatedSection}>
            <h2 className={styles.relatedHeading}>Te puede gustar</h2>
            <div className={styles.relatedGrid}>
              {visibleRelated.map((rel) => {
                const relPhoto = rel.images?.[0] || rel.imageUrl;
                const relStart = getStartingPrice(rel);
                const relPriceLabel = relStart.hasRange
                  ? `Desde ${formatCOP(relStart.amount)}`
                  : formatCOP(relStart.amount);

                return (
                  <Link
                    key={rel.id}
                    href={`/${tenant.slug}/a/${rel.slug}`}
                    className={styles.relatedCard}
                  >
                    <div className={styles.relatedMedia}>
                      {relPhoto ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={relPhoto}
                          alt={rel.name}
                          className={styles.relatedImg}
                          loading="lazy"
                        />
                      ) : (
                        <div className={styles.relatedMediaFallback} aria-hidden="true">
                          <span>{rel.name.slice(0, 2).toUpperCase()}</span>
                        </div>
                      )}
                    </div>
                    <div className={styles.relatedBody}>
                      <h3 className={styles.relatedTitle}>{rel.name}</h3>
                      <span className={styles.relatedPrice}>{relPriceLabel}</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </main>

      <FloralStoreFooter tenant={tenant} footerConfig={landing.footerConfig} />
      <LumaSocialDock
        tenantId={tenant.id}
        instagramUrl={tenant.instagramUrl}
        facebookUrl={tenant.facebookUrl}
        tiktokUrl={tenant.tiktokUrl}
      />

      {lightboxSrc && (
        <div
          className={styles.lightbox}
          role="dialog"
          aria-modal="true"
          aria-label={`Fotografía ampliada de ${item.name}`}
          onClick={() => setLightboxSrc(null)}
        >
          <button
            type="button"
            className={styles.lightboxClose}
            aria-label="Cerrar imagen"
            onClick={() => setLightboxSrc(null)}
          >
            <X size={20} strokeWidth={1.5} aria-hidden="true" />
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

      <FloralCartDrawer
        tenantId={tenant.id}
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        setCart={setCart}
        brandColor={config.palette.accent}
        buttonTextColor={config.palette.accentForeground}
        isStoreOpen={isStoreOpen}
        allowTakeout={tenant.allowTakeout}
        allowDelivery={tenant.allowDelivery}
        allowWhatsAppOrdering={tenant.allowWhatsAppOrdering}
        whatsappNumber={tenant.whatsappNumber || tenant.phone}
      />
    </div>
  );
}
