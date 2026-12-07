"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Lock,
  Maximize2,
  MessageCircle,
  Share2,
  ShoppingBag,
  Store,
  Truck,
  X,
} from "lucide-react";
import { computeProductPricing } from "@/lib/pricing/discount-engine";
import type { LumaProductDetailProps } from "../../contracts";
import { useProductDetailState } from "../../shared/useProductDetailState";
import { LumaBrandMark } from "../../shared/LumaBrandMark";
import { LumaSocialDock } from "../../shared/LumaSocialDock";
import { UrbanCartDrawer } from "./UrbanCartDrawer";
import { UrbanStoreFooter } from "./UrbanStoreFooter";
import styles from "./UrbanCatalogProductDetail.module.css";

/**
 * Vista de detalle de producto dedicada a la plantilla Urban Catalog.
 * Incluye galería de estudio #ECEFF1, precios con descuento destacado,
 * selector en grilla para variantes/tallas, CTA arquitectónico y notas desplegables (acordeón).
 */
export function UrbanCatalogProductDetail({
  tenant,
  landing,
  item,
  relatedItems,
}: LumaProductDetailProps) {
  const primaryColor = "#111111";
  const motionLevel = landing.themeConfig.motionLevel ?? "subtle";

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
    recommendations,
    formatCOP,
  } = useProductDetailState({ tenant, item });

  // Accordion state for notes/description/details (title + collapsible content)
  const [openAccordions, setOpenAccordions] = useState<Record<string, boolean>>({
    description: false,
  });

  const toggleAccordion = (key: string) => {
    setOpenAccordions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div
      className={styles.root}
      data-template-product-detail="urban-catalog"
      data-luma-motion={motionLevel}
      style={{ "--uc-primary": primaryColor } as React.CSSProperties}
    >
      {/* Top Bar */}
      <header className={styles.topNav}>
        <Link href={`/${tenant.slug}`} className={styles.backLink}>
          <ArrowLeft size={16} />
          <span>Catálogo</span>
        </Link>

        <LumaBrandMark
          name={tenant.name}
          logoUrl={tenant.logoUrl}
          primaryColor={primaryColor}
          size="sm"
          href={`/${tenant.slug}`}
        />

        <button
          type="button"
          className={styles.cartBtn}
          aria-label="Abrir carrito"
          onClick={() => setCartOpen(true)}
        >
          <ShoppingBag size={15} />
          <span className={styles.cartCount}>{totalItems}</span>
        </button>
      </header>

      <main className={styles.main}>
        {/* Breadcrumb */}
        <nav className={styles.breadcrumb} aria-label="Ruta del producto">
          <Link href={`/${tenant.slug}`} className={styles.breadcrumbLink}>
            Inicio
          </Link>
          {item.categoryName && (
            <>
              <span>/</span>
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
              <span>/</span>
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
          <span>/</span>
          <span className={styles.breadcrumbCurrent}>{item.name}</span>
        </nav>

        <div className={styles.productLayout}>
          {/* Left Column: Studio Gallery */}
          <div className={styles.galleryCol}>
            <div className={styles.mainImageBox}>
              {pricing.hasDiscount && pricing.badgeText && (
                <span className={styles.discountBadge}>{pricing.badgeText}</span>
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
                    aria-label="Ampliar imagen"
                    onClick={() => setLightboxSrc(currentPhoto)}
                  >
                    <Maximize2 size={15} />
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
                    <ChevronLeft size={18} />
                  </button>
                  <button
                    type="button"
                    className={`${styles.galleryArrow} ${styles.galleryArrowNext}`}
                    aria-label="Siguiente foto"
                    onClick={goNextImage}
                  >
                    <ChevronRight size={18} />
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

          {/* Right Column: Info, Discount Pricing, Variants/Sizes, CTA & Accordions */}
          <div className={styles.infoCol}>
            <div className={styles.eyebrowRow}>
              <span className={styles.eyebrow}>
                {item.subcategoryName || item.categoryName || tenant.name}
              </span>
              <button
                type="button"
                className={`${styles.shareBtn} ${copied ? styles.shareBtnCopied : ""}`}
                onClick={handleShare}
              >
                {copied ? <Check size={13} /> : <Share2 size={13} />}
                <span>{copied ? "Copiado" : "Compartir"}</span>
              </button>
            </div>

            <h1 className={styles.productTitle}>{item.name}</h1>

            {item.description && (
              <p className={styles.shortLead}>{item.description}</p>
            )}

            {/* Pricing with Discount */}
            <div className={styles.pricingBox}>
              <div className={styles.pricePrimaryRow}>
                <span
                  className={
                    pricing.hasDiscount ? styles.effectivePriceDiscount : styles.effectivePrice
                  }
                >
                  {formatCOP(pricing.effectivePrice)}
                </span>
                {pricing.hasDiscount && pricing.badgeText && (
                  <span className={styles.discountInlineTag}>{pricing.badgeText}</span>
                )}
              </div>

              {pricing.hasDiscount && pricing.originalPrice && (
                <div className={styles.priceOriginalRow}>
                  <span className={styles.originalPrice}>
                    {formatCOP(pricing.originalPrice)}
                  </span>
                  <span className={styles.originalPriceLabel}>Precio original</span>
                  <span className={styles.savingsText}>
                    · Ahorras {formatCOP(pricing.savingsAmount)}
                  </span>
                </div>
              )}

              {pricing.hasDiscount && pricing.endsAt && (
                <span className={styles.promoDeadline}>
                  Oferta válida hasta{" "}
                  {new Date(pricing.endsAt).toLocaleDateString("es-CO", {
                    day: "numeric",
                    month: "short",
                  })}
                </span>
              )}
            </div>

            {/* Variants & Sizes Grid */}
            {item.modifierGroups && item.modifierGroups.length > 0 && (
              <div className={styles.modifiersBlock}>
                {item.modifierGroups.map((group) => {
                  const chosen = selections[group.id] || [];
                  return (
                    <div key={group.id} className={styles.groupBlock}>
                      <div className={styles.groupHeader}>
                        <div className={styles.groupTitleWrap}>
                          <h2 className={styles.groupTitle}>{group.name}</h2>
                          {group.maxSelections > 1 && (
                            <span className={styles.groupHint}>
                              {group.minSelections > 0
                                ? `Mín. ${group.minSelections} · Máx. ${group.maxSelections}`
                                : `Hasta ${group.maxSelections}`}
                            </span>
                          )}
                        </div>
                        <span
                          className={
                            group.isRequired ? styles.badgeRequired : styles.badgeOptional
                          }
                        >
                          {group.isRequired ? "Obligatorio" : "Opcional"}
                        </span>
                      </div>

                      <div className={styles.variantGrid}>
                        {group.options.map((opt) => {
                          const selected = chosen.includes(opt.id);
                          const disabled = !opt.isAvailable;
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
                              className={`${styles.variantCell} ${
                                selected ? styles.variantCellSelected : ""
                              } ${disabled ? styles.variantCellDisabled : ""}`}
                            >
                              <span className={styles.variantName}>{opt.name}</span>
                              {opt.priceExtra > 0 && (
                                <span className={styles.variantExtra}>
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
              </div>
            )}

            {/* Quantity + Architectural CTA */}
            <div className={styles.purchaseStack}>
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

                <div className={styles.ctaFrame}>
                  <button
                    type="button"
                    className={styles.primaryCta}
                    disabled={!isSelectionValid}
                    onClick={handleAddToCart}
                  >
                    <span>
                      {isSelectionValid
                        ? `Agregar al pedido · ${formatCOP(lineSubtotal)}`
                        : "Selecciona las opciones"}
                    </span>
                    <ArrowRight size={17} />
                  </button>
                </div>
              </div>

              {directWhatsAppUrl && (
                <a
                  href={directWhatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.whatsappSecondary}
                >
                  <MessageCircle size={16} />
                  <span>Consultar por WhatsApp</span>
                </a>
              )}
            </div>

            {/* Store Trust / Fulfillment Rows */}
            <div className={styles.trustList}>
              {tenant.allowDelivery && (
                <div className={styles.trustRow}>
                  <Truck size={16} />
                  <span>Envío a domicilio disponible en {tenant.city || "tu ciudad"}</span>
                </div>
              )}
              {tenant.allowTakeout && (
                <div className={styles.trustRow}>
                  <Store size={16} />
                  <span>
                    Recogida en tienda
                    {tenant.address ? ` (${tenant.address})` : ""}
                  </span>
                </div>
              )}
              <div className={styles.trustRow}>
                <Lock size={16} />
                <span>Pedido directo y seguro con {tenant.name}</span>
              </div>
            </div>

            {/* Collapsible Notes / Recommendations Accordion (Title + Expandable Description) */}
            {(item.description || recommendations.length > 0) && (
              <section
                className={styles.accordionSection}
                aria-label="Información del producto"
              >
                {item.description && (
                  <div className={styles.accordionItem}>
                    <button
                      type="button"
                      className={styles.accordionTrigger}
                      aria-expanded={Boolean(openAccordions.description)}
                      onClick={() => toggleAccordion("description")}
                    >
                      <span className={styles.accordionTitle}>Descripción</span>
                      <ChevronDown
                        size={18}
                        className={
                          openAccordions.description
                            ? styles.accordionIconOpen
                            : styles.accordionIcon
                        }
                      />
                    </button>
                    {openAccordions.description && (
                      <div className={styles.accordionContent}>
                        <p className={styles.accordionText}>{item.description}</p>
                      </div>
                    )}
                  </div>
                )}

                {recommendations.map((rec) => {
                  const isOpen = Boolean(openAccordions[rec.id]);
                  return (
                    <div key={rec.id} className={styles.accordionItem}>
                      <button
                        type="button"
                        className={styles.accordionTrigger}
                        aria-expanded={isOpen}
                        onClick={() => toggleAccordion(rec.id)}
                      >
                        <span className={styles.accordionTitle}>{rec.title}</span>
                        <ChevronDown
                          size={18}
                          className={
                            isOpen ? styles.accordionIconOpen : styles.accordionIcon
                          }
                        />
                      </button>

                      {isOpen && (
                        <div className={styles.accordionContent}>
                          {rec.content && (
                            <p className={styles.accordionText}>{rec.content}</p>
                          )}

                          {rec.columns &&
                            rec.columns.length > 0 &&
                            rec.rows &&
                            rec.rows.length > 0 && (
                              <div className={styles.sizeTableWrap}>
                                <table className={styles.sizeTable}>
                                  <thead>
                                    <tr>
                                      <th>Medida</th>
                                      {rec.columns.map((col, idx) => (
                                        <th key={idx}>{col}</th>
                                      ))}
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {rec.rows.map((row, rIdx) => (
                                      <tr key={rIdx}>
                                        <td>
                                          <strong>{row.label}</strong>
                                        </td>
                                        {rec.columns!.map((_, cIdx) => (
                                          <td key={cIdx}>{row.values[cIdx] ?? "—"}</td>
                                        ))}
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}

                          {rec.imageUrl && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={rec.imageUrl}
                              alt={rec.title}
                              className={styles.recImage}
                            />
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>
            )}
          </div>
        </div>

        {/* Related Products */}
        {relatedItems.length > 0 && (
          <section className={styles.relatedSection}>
            <h2 className={styles.relatedHeading}>TAMBIÉN TE PUEDE INTERESAR</h2>
            <div className={styles.relatedGrid}>
              {relatedItems.map((rel) => {
                const relPricing = computeProductPricing({
                  price: rel.price,
                  compareAtPrice: rel.compareAtPrice,
                  discount: rel.discount,
                });
                const relPhoto = rel.images?.[0] || rel.imageUrl;
                return (
                  <Link
                    key={rel.id}
                    href={`/${tenant.slug}/a/${rel.slug}`}
                    className={styles.relatedCard}
                  >
                    <div className={styles.relatedMedia}>
                      {relPricing.hasDiscount && relPricing.badgeText && (
                        <span className={styles.relatedDiscount}>
                          {relPricing.badgeText}
                        </span>
                      )}
                      {relPhoto && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={relPhoto}
                          alt={rel.name}
                          className={styles.relatedImg}
                          loading="lazy"
                        />
                      )}
                    </div>
                    <div className={styles.relatedBody}>
                      <span
                        className={
                          relPricing.hasDiscount
                            ? styles.relatedPriceDiscount
                            : styles.relatedPrice
                        }
                      >
                        {formatCOP(relPricing.effectivePrice)}
                      </span>
                      {relPricing.hasDiscount && relPricing.originalPrice && (
                        <span className={styles.relatedOldPrice}>
                          {formatCOP(relPricing.originalPrice)}
                        </span>
                      )}
                      <h3 className={styles.relatedTitle}>{rel.name}</h3>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </main>

      <UrbanStoreFooter
        tenant={tenant}
        primaryColor={primaryColor}
        footerConfig={landing.footerConfig}
      />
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
          onClick={() => setLightboxSrc(null)}
        >
          <button
            type="button"
            className={styles.lightboxClose}
            aria-label="Cerrar imagen"
            onClick={() => setLightboxSrc(null)}
          >
            <X size={20} />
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

      <UrbanCartDrawer
        tenantId={tenant.id}
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        setCart={setCart}
        brandColor={primaryColor}
        isStoreOpen={tenant.isStoreOpen}
        allowTakeout={tenant.allowTakeout}
        allowDelivery={tenant.allowDelivery}
        allowWhatsAppOrdering={tenant.allowWhatsAppOrdering}
        whatsappNumber={tenant.whatsappNumber || tenant.phone}
      />
    </div>
  );
}
