"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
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
  Ruler,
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
import { useIsStoreOpen } from "../../shared/useStoreStatus";
import styles from "./UrbanCatalogProductDetail.module.css";

/**
 * Vista de detalle de producto dedicada a la plantilla `urban-catalog` (mobile-first):
 * - Galería acotada al ~58% de pantalla sin recorte, swipe táctil y contador "1/N" en móvil.
 * - Jerarquía: Nombre -> Precio -> Talla/Opciones -> Compra -> Envíos -> Descripción única.
 * - Barra fija inferior cuando el botón principal sale de pantalla.
 */
export function UrbanCatalogProductDetail({
  tenant,
  landing,
  item,
  relatedItems,
}: LumaProductDetailProps) {
  const isStoreOpen = useIsStoreOpen(tenant);
  const router = useRouter();
  const primaryColor = "#111111";
  const motionLevel = landing.themeConfig.motionLevel ?? "subtle";
  const [descExpanded, setDescExpanded] = useState(false);
  const [highlightedGroupId, setHighlightedGroupId] = useState<string | null>(null);
  const [isMainCtaVisible, setIsMainCtaVisible] = useState(true);

  const detailRootRef = useRef<HTMLDivElement>(null);
  const modifiersRef = useRef<HTMLDivElement>(null);
  const purchaseRowRef = useRef<HTMLDivElement>(null);
  const accordionRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const touchStartX = useRef<number | null>(null);

  useGSAP(
    () => {
      if (motionLevel === "none" || typeof window.matchMedia !== "function") return;
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from("[data-detail-reveal]", {
          autoAlpha: 0,
          y: 14,
          duration: 0.36,
          stagger: 0.08,
          ease: "power3.out",
          clearProps: "opacity,visibility,transform",
        });
      });
      return () => mm.revert();
    },
    { scope: detailRootRef, dependencies: [item.id, motionLevel], revertOnUpdate: true }
  );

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
    missingRequiredGroup,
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

  const [openAccordions, setOpenAccordions] = useState<Record<string, boolean>>({});

  const toggleAccordion = (key: string) => {
    setOpenAccordions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  useEffect(() => {
    const target = purchaseRowRef.current;
    if (!target || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setIsMainCtaVisible(entry.isIntersecting);
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [item.id]);

  const sizeGuideRec = useMemo(
    () =>
      recommendations.find(
        (rec) =>
          rec.type === "size_guide" ||
          /(talla|medida|size|gu[ií]a)/i.test(rec.title) ||
          Boolean(rec.columns && rec.columns.length > 0)
      ) ?? null,
    [recommendations]
  );

  const openSizeGuide = useCallback(() => {
    if (!sizeGuideRec) return;
    setOpenAccordions((prev) => ({ ...prev, [sizeGuideRec.id]: true }));
    requestAnimationFrame(() => {
      accordionRefs.current[sizeGuideRec.id]?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    });
  }, [sizeGuideRec]);

  const handleBackToCatalog = useCallback(() => {
    if (
      typeof window !== "undefined" &&
      window.history.length > 1 &&
      document.referrer.startsWith(window.location.origin)
    ) {
      router.back();
      return;
    }
    router.push(`/${tenant.slug}`);
  }, [router, tenant.slug]);

  const handlePrimaryCtaClick = useCallback(() => {
    if (!item.isAvailable) return;
    if (!isSelectionValid && missingRequiredGroup) {
      setHighlightedGroupId(missingRequiredGroup.id);
      modifiersRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
      setTimeout(() => setHighlightedGroupId(null), 1600);
      return;
    }
    handleAddToCart();
  }, [item.isAvailable, isSelectionValid, missingRequiredGroup, handleAddToCart]);

  const handleGalleryTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleGalleryTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartX.current === null || images.length <= 1) return;
    const endX = e.changedTouches[0]?.clientX;
    if (typeof endX !== "number") return;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) < 36) return;
    if (delta < 0) {
      goNextImage();
    } else {
      goPrevImage();
    }
  };

  const hasLongDescription = (item.description?.trim().length ?? 0) > 150;
  const missingIsSize = Boolean(
    missingRequiredGroup && /(talla|size)/i.test(missingRequiredGroup.name)
  );
  const ctaBaseLabel = !item.isAvailable
    ? "Agotado"
    : !isSelectionValid
      ? missingIsSize
        ? "Selecciona tu talla"
        : "Selecciona una opción"
      : "Agregar al carrito";

  return (
    <div
      ref={detailRootRef}
      className={styles.root}
      data-template-product-detail="urban-catalog"
      data-luma-motion={motionLevel}
      style={{ "--uc-primary": primaryColor } as React.CSSProperties}
    >
      {/* Top Bar */}
      <header className={styles.topNav}>
        <button
          type="button"
          className={styles.backLink}
          aria-label="Volver al catálogo"
          onClick={handleBackToCatalog}
        >
          <ArrowLeft size={20} strokeWidth={2.25} aria-hidden="true" />
        </button>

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
          <ShoppingBag size={20} strokeWidth={2} aria-hidden="true" />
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
          <div className={styles.galleryCol} data-detail-reveal>
            <div
              className={styles.mainImageBox}
              onTouchStart={handleGalleryTouchStart}
              onTouchEnd={handleGalleryTouchEnd}
            >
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
                    <Maximize2 size={16} />
                  </button>
                </>
              ) : (
                <div className={styles.placeholderImage}>Sin fotografía</div>
              )}

              {images.length > 1 && (
                <>
                  <span className={styles.mobileCounter} aria-live="polite">
                    {activeImageIndex + 1}/{images.length}
                  </span>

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

          {/* Right Column: Nombre -> Precio -> Talla -> Botón -> Envíos -> Descripción */}
          <div className={styles.infoCol} data-detail-reveal>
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

            {/* Pricing with single inline discount tag */}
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
                  <span className={styles.savingsText}>
                    Ahorras {formatCOP(pricing.savingsAmount)}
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
              <div ref={modifiersRef} className={styles.modifiersBlock}>
                {item.modifierGroups.map((group) => {
                  const chosen = selections[group.id] || [];
                  const isHighlighted = highlightedGroupId === group.id;
                  const isSizeGroup = /(talla|size)/i.test(group.name);
                  return (
                    <div
                      key={group.id}
                      className={`${styles.groupBlock} ${
                        isHighlighted ? styles.groupBlockHighlighted : ""
                      }`}
                    >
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

                        {sizeGuideRec && isSizeGroup ? (
                          <button
                            type="button"
                            className={styles.sizeGuideLink}
                            onClick={openSizeGuide}
                          >
                            <Ruler size={13} aria-hidden="true" />
                            <span>Guía de tallas</span>
                          </button>
                        ) : !group.isRequired ? (
                          <span className={styles.badgeOptional}>Opcional</span>
                        ) : null}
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

            {/* Quantity + Primary CTA */}
            <div ref={purchaseRowRef} className={styles.purchaseStack}>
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
                  disabled={!item.isAvailable}
                  onClick={handlePrimaryCtaClick}
                >
                  <span>
                    {isSelectionValid && item.isAvailable
                      ? `${ctaBaseLabel} · ${formatCOP(lineSubtotal)}`
                      : ctaBaseLabel}
                  </span>
                  <ArrowRight size={17} />
                </button>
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

            {/* Single Description Block (after delivery info) */}
            {item.description && (
              <section className={styles.descriptionSection} aria-label="Descripción del producto">
                <h2 className={styles.descriptionHeading}>Descripción</h2>
                <p
                  className={`${styles.shortLead} ${
                    hasLongDescription && !descExpanded ? styles.shortLeadClamped : ""
                  }`}
                >
                  {item.description}
                </p>
                {hasLongDescription && (
                  <button
                    type="button"
                    className={styles.readMoreBtn}
                    aria-expanded={descExpanded}
                    onClick={() => setDescExpanded((prev) => !prev)}
                  >
                    {descExpanded ? "Ver menos" : "Ver más"}
                  </button>
                )}
              </section>
            )}

            {/* Recommendations / Size Guide / Returns Accordion */}
            {recommendations.length > 0 && (
              <section
                className={styles.accordionSection}
                aria-label="Información adicional del producto"
              >
                {recommendations.map((rec) => {
                  const isOpen = Boolean(openAccordions[rec.id]);
                  return (
                    <div
                      key={rec.id}
                      ref={(el) => {
                        accordionRefs.current[rec.id] = el;
                      }}
                      className={styles.accordionItem}
                    >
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
            <div
              className={
                relatedItems.length === 1
                  ? styles.relatedSingleWrap
                  : styles.relatedCarousel
              }
            >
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
                    className={
                      relatedItems.length === 1
                        ? styles.relatedCardSingle
                        : styles.relatedCard
                    }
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

      {/* Fixed Bottom Purchase Bar when main CTA scrolls out of viewport */}
      {!isMainCtaVisible && (
        <div className={styles.stickyPurchaseBar} data-sticky-purchase-bar="true">
          <div className={styles.stickyPriceCol}>
            <span className={styles.stickyPriceLabel}>Total</span>
            <span className={styles.stickyPriceValue}>{formatCOP(lineSubtotal)}</span>
          </div>
          <button
            type="button"
            className={styles.stickyCtaBtn}
            disabled={!item.isAvailable}
            onClick={handlePrimaryCtaClick}
          >
            {ctaBaseLabel}
          </button>
        </div>
      )}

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
        motionLevel={motionLevel}
        onClose={() => setCartOpen(false)}
        cart={cart}
        setCart={setCart}
        brandColor={primaryColor}
        isStoreOpen={isStoreOpen}
        allowTakeout={tenant.allowTakeout}
        allowDelivery={tenant.allowDelivery}
        allowWhatsAppOrdering={tenant.allowWhatsAppOrdering}
        whatsappNumber={tenant.whatsappNumber || tenant.phone}
      />
    </div>
  );
}
