"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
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
import { useProductDetailState } from "../../shared/useProductDetailState";
import { resolvePetParams } from "../utils/config";
import { isPetServiceItem } from "../utils/pet-mapping";
import { formatSuggestedSlot, todayInputValue } from "../utils/suggested-slot";
import { petPaletteToCssVars } from "../utils/palettes";
import { PetCartDrawer } from "./PetCartDrawer";
import { PetProductCard } from "./PetProductCard";
import { PetStoreFooter } from "./PetStoreFooter";
import { useIsStoreOpen } from "../../shared/useStoreStatus";
import styles from "./PetProductDetail.module.css";

gsap.registerPlugin(useGSAP);

export function PetProductDetail({
  tenant,
  landing,
  item,
  relatedItems,
}: LumaProductDetailProps) {
  const isStoreOpen = useIsStoreOpen(tenant);
  const router = useRouter();
  const config = resolvePetParams(
    landing.themeConfig.templateParams,
    landing.themeConfig
  );
  const motionLevel = landing.themeConfig.motionLevel ?? "subtle";
  const paletteVars = petPaletteToCssVars(config.palette);

  const [descExpanded, setDescExpanded] = useState(false);
  const [highlightedGroupId, setHighlightedGroupId] = useState<string | null>(null);
  const [isMainCtaVisible, setIsMainCtaVisible] = useState(true);
  const [justAdded, setJustAdded] = useState(false);
  const [slotDate, setSlotDate] = useState("");
  const [slotWindow, setSlotWindow] = useState("");
  const isService = isPetServiceItem(item, config.serviceCategories);

  const detailRef = useRef<HTMLDivElement>(null);
  const galleryRef = useRef<HTMLDivElement>(null);
  const infoColRef = useRef<HTMLDivElement>(null);
  const mainImgRef = useRef<HTMLImageElement>(null);
  const modifiersRef = useRef<HTMLDivElement>(null);
  const purchaseRowRef = useRef<HTMLDivElement>(null);
  const zoomBtnRef = useRef<HTMLButtonElement>(null);
  const lightboxCloseRef = useRef<HTMLButtonElement>(null);
  const touchStartX = useRef<number | null>(null);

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

  useGSAP(
    () => {
      if (motionLevel === "none" || typeof window.matchMedia !== "function") return;
      const targets = [galleryRef.current, infoColRef.current].filter(Boolean);
      if (targets.length === 0) return;

      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          targets,
          { y: 12, autoAlpha: 0 },
          {
            y: 0,
            autoAlpha: 1,
            duration: 0.32,
            stagger: 0.06,
            ease: "power2.out",
            clearProps: "transform,opacity,visibility",
          }
        );
      });
      return () => mm.revert();
    },
    { scope: detailRef, dependencies: [item.id, motionLevel], revertOnUpdate: true }
  );

  useGSAP(
    () => {
      if (
        !mainImgRef.current ||
        motionLevel === "none" ||
        typeof window.matchMedia !== "function"
      ) {
        return;
      }
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          mainImgRef.current,
          { opacity: 0.65 },
          { opacity: 1, duration: 0.2, ease: "power2.out", clearProps: "opacity" }
        );
      });
      return () => mm.revert();
    },
    { scope: detailRef, dependencies: [activeImageIndex, motionLevel], revertOnUpdate: true }
  );

  useEffect(() => {
    const target = purchaseRowRef.current;
    if (!target || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setIsMainCtaVisible(entry.isIntersecting);
      },
      { threshold: 0.1 }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [item.id]);

  useEffect(() => {
    if (!justAdded) return;
    const t = setTimeout(() => setJustAdded(false), 1300);
    return () => clearTimeout(t);
  }, [justAdded]);

  useEffect(() => {
    if (!lightboxSrc) return;
    lightboxCloseRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightboxSrc(null);
        zoomBtnRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxSrc, setLightboxSrc]);

  const handleBack = useCallback(() => {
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

  const handlePrimaryCtaClick = () => {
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
    handleAddToCart(isService ? formatSuggestedSlot(slotDate, slotWindow) : undefined);
    setJustAdded(true);
  };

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
    if (delta < 0) goNextImage();
    else goPrevImage();
  };

  const visibleRelated = relatedItems.slice(0, 4);
  const hasLongDescription = (item.description?.trim().length ?? 0) > 140;
  const missingIsSize = Boolean(
    missingRequiredGroup && /(talla|size)/i.test(missingRequiredGroup.name)
  );
  const photoBadge = !item.isAvailable
    ? "Agotado"
    : pricing.hasDiscount && pricing.badgeText
      ? pricing.badgeText
      : null;

  const ctaBaseLabel = !item.isAvailable
    ? "Agotado"
    : !isSelectionValid
      ? missingIsSize
        ? "Selecciona tu talla"
        : "Elige una presentación"
      : isService
        ? config.serviceCtaLabel
        : "Agregar al carrito";

  return (
    <div
      ref={detailRef}
      className={styles.root}
      data-template-product-detail="pet-market"
      data-luma-motion={motionLevel}
      style={paletteVars as React.CSSProperties}
    >
      <header className={styles.topNav}>
        <button
          type="button"
          className={styles.backLink}
          aria-label="Volver al catálogo"
          onClick={handleBack}
        >
          <ArrowLeft size={20} strokeWidth={2.2} aria-hidden="true" />
        </button>

        <LumaBrandMark
          name={tenant.name}
          logoUrl={tenant.logoUrl}
          primaryColor={config.palette.accent}
          size="sm"
          variant="default"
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
        <nav className={styles.breadcrumb} aria-label="Ruta del producto">
          <Link href={`/${tenant.slug}`} className={styles.breadcrumbLink}>
            Catálogo
          </Link>
          {item.categoryName && (
            <>
              <span className={styles.breadcrumbSep} aria-hidden="true">
                /
              </span>
              <Link
                href={`/${tenant.slug}?cat=${encodeURIComponent(item.categoryId || "")}`}
                className={`${styles.breadcrumbLink} ${
                  !item.subcategoryName ? styles.breadcrumbCurrent : ""
                }`}
              >
                {item.categoryName}
              </Link>
            </>
          )}
          {item.subcategoryName && (
            <>
              <span className={styles.breadcrumbSep} aria-hidden="true">
                /
              </span>
              {item.categoryId && item.subcategoryId ? (
                <Link
                  href={`/${tenant.slug}?cat=${encodeURIComponent(item.categoryId)}&sub=${encodeURIComponent(item.subcategoryId)}`}
                  className={`${styles.breadcrumbLink} ${styles.breadcrumbCurrent}`}
                >
                  {item.subcategoryName}
                </Link>
              ) : (
                <span className={styles.breadcrumbCurrent}>{item.subcategoryName}</span>
              )}
            </>
          )}
        </nav>

        <div className={styles.productGrid}>
          <div ref={galleryRef} className={styles.gallery}>
            <div
              className={styles.mainMedia}
              onTouchStart={handleGalleryTouchStart}
              onTouchEnd={handleGalleryTouchEnd}
            >
              {photoBadge && <span className={styles.mediaBadge}>{photoBadge}</span>}

              {currentPhoto ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    ref={mainImgRef}
                    src={currentPhoto}
                    alt={item.name}
                    width={720}
                    height={720}
                    className={styles.mainImg}
                    onClick={() => setLightboxSrc(currentPhoto)}
                  />
                  <button
                    ref={zoomBtnRef}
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
                  <span className={styles.mobileCounter} aria-live="polite">
                    {activeImageIndex + 1}/{images.length}
                  </span>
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
                    <img src={src} alt="" width={72} height={72} className={styles.thumbImg} />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div ref={infoColRef} className={styles.infoCol}>
            <div className={styles.titleRow}>
              <h1 className={styles.title}>{item.name}</h1>
              <button
                type="button"
                className={styles.shareIconBtn}
                aria-label={copied ? "Enlace copiado" : "Compartir producto"}
                onClick={handleShare}
              >
                {copied ? (
                  <Check size={16} strokeWidth={2} aria-hidden="true" />
                ) : (
                  <Share2 size={16} strokeWidth={1.75} aria-hidden="true" />
                )}
              </button>
            </div>

            <div className={styles.priceBox}>
              <div className={styles.priceRow}>
                <span className={styles.price}>{formatCOP(unitPrice)}</span>
                {pricing.hasDiscount && pricing.originalPrice && (
                  <span className={styles.comparePrice}>
                    {formatCOP(pricing.originalPrice)}
                  </span>
                )}
              </div>
              {pricing.hasDiscount && pricing.savingsAmount > 0 && (
                <span className={styles.savingsText}>
                  Ahorras {formatCOP(pricing.savingsAmount)}
                </span>
              )}
            </div>

            {(item.modifierGroups ?? []).length > 0 && (
              <div ref={modifiersRef} className={styles.modifiersStack}>
                {(item.modifierGroups ?? []).map((group) => {
                  const selectedIds = selections[group.id] || [];
                  const isHighlighted = highlightedGroupId === group.id;
                  return (
                    <div
                      key={group.id}
                      className={`${styles.modifierGroup} ${
                        isHighlighted ? styles.modifierGroupHighlighted : ""
                      }`}
                    >
                      <div className={styles.modifierHeader}>
                        <span className={styles.modifierName}>{group.name}</span>
                        {!group.isRequired && group.minSelections === 0 && (
                          <span className={styles.modifierMeta}>
                            Hasta {group.maxSelections}
                          </span>
                        )}
                      </div>
                      <div className={styles.optionsGrid}>
                        {group.options.map((opt) => {
                          const selected = selectedIds.includes(opt.id);
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={!opt.isAvailable}
                              aria-pressed={selected}
                              className={`${styles.optionBtn} ${
                                selected ? styles.optionBtnSelected : ""
                              }`}
                              onClick={() =>
                                toggleOption(group.id, opt.id, group.maxSelections)
                              }
                            >
                              {selected && (
                                <Check size={14} strokeWidth={2} aria-hidden="true" />
                              )}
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
              </div>
            )}

            {isService && item.isAvailable && tenant.onlineBookingUrl && (
              <div className={styles.slotBox}>
                <p className={styles.slotTitle}>Reserva tu hora en línea</p>
                <p className={styles.slotNote}>
                  Elige el día y la hora que te queden bien entre los horarios libres de {tenant.name}.
                </p>
                <a
                  className={styles.bookingLink}
                  href={`${tenant.onlineBookingUrl}?servicio=${encodeURIComponent(item.id)}`}
                >
                  Ver horarios disponibles
                </a>
              </div>
            )}

            {isService && item.isAvailable && !tenant.onlineBookingUrl && (
              <fieldset className={styles.slotBox}>
                <legend className={styles.slotTitle}>¿Cuándo te queda bien? (opcional)</legend>
                <div className={styles.slotFields}>
                  <label className={styles.slotField}>
                    <span>Fecha</span>
                    <input
                      type="date"
                      className={styles.slotInput}
                      min={todayInputValue()}
                      value={slotDate}
                      onChange={(e) => setSlotDate(e.target.value)}
                    />
                  </label>
                  <label className={styles.slotField}>
                    <span>Franja</span>
                    <select
                      className={styles.slotInput}
                      value={slotWindow}
                      onChange={(e) => setSlotWindow(e.target.value)}
                    >
                      <option value="">Cualquiera</option>
                      <option value="en la mañana">Mañana</option>
                      <option value="en la tarde">Tarde</option>
                    </select>
                  </label>
                </div>
                <p className={styles.slotNote}>
                  Es solo una sugerencia. {tenant.name} te confirma el horario por WhatsApp según
                  su disponibilidad.
                </p>
              </fieldset>
            )}

            <div ref={purchaseRowRef} className={styles.purchaseStack}>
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
                  onClick={handlePrimaryCtaClick}
                >
                  {justAdded
                    ? "Agregado al carrito ✓"
                    : isSelectionValid && item.isAvailable
                      ? `${ctaBaseLabel} · ${formatCOP(lineSubtotal)}`
                      : ctaBaseLabel}
                </button>
              </div>

              {directWhatsAppUrl && (
                <a
                  href={directWhatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.whatsappSecondaryBtn}
                >
                  <MessageCircle size={15} strokeWidth={1.75} aria-hidden="true" />
                  <span>Preguntar por WhatsApp</span>
                </a>
              )}
            </div>

            {item.description && (
              <section className={styles.descriptionSection} aria-label="Descripción">
                <h2 className={styles.descriptionTitle}>Descripción</h2>
                <p
                  className={`${styles.description} ${
                    hasLongDescription && !descExpanded ? styles.descriptionClamped : ""
                  }`}
                >
                  {item.description}
                </p>
                {hasLongDescription && (
                  <button
                    type="button"
                    className={styles.readMoreBtn}
                    aria-expanded={descExpanded}
                    onClick={() => setDescExpanded((v) => !v)}
                  >
                    {descExpanded ? "Ver menos" : "Ver más"}
                  </button>
                )}
              </section>
            )}

            {config.careNote && <div className={styles.careNoteCard}>{config.careNote}</div>}
          </div>
        </div>

        {visibleRelated.length > 0 && (
          <section className={styles.relatedSection} aria-label="Productos relacionados">
            <h2 className={styles.relatedHeading}>También te puede servir</h2>
            <div className={styles.relatedGrid}>
              {visibleRelated.map((rel) => (
                <PetProductCard
                  key={rel.id}
                  tenantId={tenant.id}
                  tenantSlug={tenant.slug}
                  item={rel}
                  serviceCtaLabel={
                    isPetServiceItem(rel, config.serviceCategories)
                      ? config.serviceCtaLabel
                      : undefined
                  }
                />
              ))}
            </div>
          </section>
        )}
      </main>

      {!isMainCtaVisible && (
        <div className={styles.stickyPurchaseBar}>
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

      <PetStoreFooter
        tenant={tenant}
        footerConfig={landing.footerConfig}
        motionLevel={motionLevel}
      />

      <PetCartDrawer
        tenantId={tenant.id}
        isOpen={cartOpen}
        motionLevel={motionLevel}
        onClose={() => setCartOpen(false)}
        cart={cart}
        setCart={setCart}
        brandColor={config.palette.accent}
        buttonTextColor={config.palette.accentForeground}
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
            ref={lightboxCloseRef}
            type="button"
            className={styles.lightboxClose}
            aria-label="Cerrar vista ampliada"
            onClick={() => {
              setLightboxSrc(null);
              zoomBtnRef.current?.focus();
            }}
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
