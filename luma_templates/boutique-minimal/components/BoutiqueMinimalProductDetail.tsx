"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Heart,
  Maximize2,
  MessageCircle,
  Ruler,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Tag,
  Truck,
  X,
} from "lucide-react";
import { computeProductPricing } from "@/lib/pricing/discount-engine";
import type { ProductRecommendationType } from "@/lib/types/product";
import type { LumaProductDetailProps } from "../../contracts";
import { BOUTIQUE_MINIMAL_META } from "../utils/config";
import { useProductDetailState } from "../../shared/useProductDetailState";
import { getTemplateById, resolveStoredTemplateParams } from "@/lib/templates/registry";
import { LumaBrandMark } from "../../shared/LumaBrandMark";
import { LumaStoreFooter } from "../../shared/LumaStoreFooter";
import { LumaSocialDock } from "../../shared/LumaSocialDock";
import { CartDrawer } from "@/components/public/CartDrawer";
import { BoutiqueSidebar } from "./BoutiqueIslands";
import { ViewportMotionGrid } from "../../shared/ViewportMotion";
import { BoutiqueMotionDisclosure, useBoutiquePhotoMotion } from "./BoutiqueMotion";
import { useIsStoreOpen } from "../../shared/useStoreStatus";
import styles from "./BoutiqueMinimalProductDetail.module.css";

function getRecIcon(type: ProductRecommendationType) {
  switch (type) {
    case "care":
      return <Sparkles size={14} />;
    case "size_guide":
      return <Ruler size={14} />;
    case "materials":
      return <ShieldCheck size={14} />;
    case "shipping":
      return <Truck size={14} />;
    default:
      return <Tag size={14} />;
  }
}

/**
 * Vista de detalle de producto dedicada a la plantilla Boutique Minimal.
 * Mantiene la estética revista cálida en crema (#FAF5F0), tipografía serif y carrito integrado.
 */
export function BoutiqueMinimalProductDetail({
  tenant,
  landing,
  item,
  relatedItems,
}: LumaProductDetailProps) {
  const isStoreOpen = useIsStoreOpen(tenant);
  const tplParams = resolveStoredTemplateParams("boutique-minimal", landing.themeConfig);
  const theme = getTemplateById("boutique-minimal").themes?.find((item) => item.id === tplParams.palette)
    ?? getTemplateById("boutique-minimal").themes?.[0];
  const primaryColor = theme?.primaryColor ?? BOUTIQUE_MINIMAL_META.defaultPrimaryColor;
  const motionLevel = String(tplParams.motionLevel ?? "subtle");
  const description = item.description?.trim();
  const descriptionExcerpt = description && description.length > 160
    ? description.slice(0, 160).replace(/\s+\S*$/, "").trimEnd() + "…"
    : null;
  const announcementText = String(tplParams.announcementText ?? "").trim();
  const showAnnouncementBar = Boolean(tplParams.showAnnouncementBar) &&
    announcementText !== "PEDIDO POR WHATSAPP • NUEVA COLECCIÓN";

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
  const photoRef = useBoutiquePhotoMotion(currentPhoto, motionLevel);

  return (
    <div
      className={styles.root}
      data-template-product-detail="boutique-minimal"
      data-luma-motion={motionLevel}
      style={{
        "--bm-primary": primaryColor,
        "--bm-accent": theme?.accentColor ?? primaryColor,
        "--bm-bg": theme?.backgroundColor ?? "#F7F3ED",
        "--bm-surface": theme?.surfaceColor ?? "#FFFCF7",
        "--bm-ink": theme?.textColor ?? "#27211F",
        "--bm-muted": theme?.mutedColor ?? "#706761",
      } as React.CSSProperties}
    >
      {showAnnouncementBar && announcementText && (
        <div className={styles.announceBar}>{announcementText}</div>
      )}

      <header className={styles.header}>
        <BoutiqueSidebar title="Explorar la tienda" motionLevel={motionLevel}>
          {(close) => (
            <nav className={styles.productMenu} aria-label="Navegación de la ficha" data-boutique-menu>
              <Link href={`/${tenant.slug}`} onClick={close}><ArrowLeft size={17} /> Catálogo</Link>
              <a href="#product-details" onClick={close}>Detalles del artículo</a>
              {recommendations.length > 0 && <a href="#product-notes" onClick={close}>Notas y guías</a>}
            </nav>
          )}
        </BoutiqueSidebar>

        <LumaBrandMark
          name={tenant.name}
          logoUrl={tenant.logoUrl}
          primaryColor={primaryColor}
          size="sm"
          align="center"
          variant="editorial"
          href={`/${tenant.slug}`}
        />

        <button
          type="button"
          className={styles.cartBtn}
          aria-label="Abrir carrito"
          onClick={() => setCartOpen(true)}
        >
          <ShoppingBag size={20} strokeWidth={1.75} />
          <span className={styles.cartBadge}>{totalItems}</span>
        </button>
      </header>

      <main className={styles.main}>
        <nav className={styles.breadcrumb} aria-label="Ruta del producto">
          <Link href={`/${tenant.slug}`} className={styles.breadcrumbLink}>
            Inicio
          </Link>
          {item.categoryName && (
            <>
              <span>·</span>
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
              <span>·</span>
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
          <span>·</span>
          <span className={styles.breadcrumbCurrent} aria-current="page" title={item.name}>{item.name}</span>
        </nav>

        <div className={styles.productGrid} id="product-details">
          {/* Editorial Portrait Gallery */}
          <div className={styles.galleryCol}>
            <div className={styles.mainImageBox}>
              <div className={styles.innerFrame} />
              {currentPhoto ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    ref={photoRef}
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
                    <ChevronLeft size={17} />
                  </button>
                  <button
                    type="button"
                    className={`${styles.galleryArrow} ${styles.galleryArrowNext}`}
                    aria-label="Siguiente foto"
                    onClick={goNextImage}
                  >
                    <ChevronRight size={17} />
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
                    <img src={url} alt={`${item.name} ${idx + 1}`} className={styles.thumbImg} />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Boutique Ivory Card */}
          <div className={styles.infoCard}>
            <div className={styles.titleRow}>
              <h1 className={styles.productTitle} title={item.name}>{item.name}</h1>
              <button
                type="button"
                className={`${styles.shareBtn} ${copied ? styles.shareBtnCopied : ""}`}
                onClick={handleShare}
              >
                {copied ? <Check size={13} /> : <Share2 size={13} />}
                <span>{copied ? "Copiado" : "Compartir"}</span>
              </button>
            </div>

            <div className={styles.pricingBox}>
              <div className={styles.priceRow}>
                <span className={styles.effectivePrice}>
                  {formatCOP(pricing.effectivePrice)}
                </span>
                {pricing.hasDiscount && pricing.originalPrice !== null && (
                  <>
                    <span className={styles.originalPrice}>
                      {formatCOP(pricing.originalPrice)}
                    </span>
                    <span className={styles.savingsPill} title={pricing.badgeText ?? undefined}>
                      −{pricing.discountPercent}%
                    </span>
                  </>
                )}
              </div>
              {pricing.hasDiscount && pricing.endsAt && (
                <span className={styles.promoDeadline}>
                  Promoción válida hasta{" "}
                  {new Date(pricing.endsAt).toLocaleDateString("es-CO", {
                    day: "numeric",
                    month: "short",
                  })}
                </span>
              )}
            </div>

            <div className={styles.heartDivider}>
              <span className={styles.heartLine} />
              <Heart size={13} strokeWidth={1.75} />
              <span className={styles.heartLine} />
            </div>

            {descriptionExcerpt ? (
              <BoutiqueMotionDisclosure
                className={styles.descriptionDetails}
                level={motionLevel}
                summary={
                  <summary className={styles.descriptionSummary}>
                    <span className={styles.descriptionExcerpt}>{descriptionExcerpt}</span>
                    <span className={styles.readMore}>Leer descripción completa</span>
                    <span className={styles.readLess}>Ocultar descripción</span>
                  </summary>
                }
              >
                <p className={styles.description}>{description}</p>
              </BoutiqueMotionDisclosure>
            ) : description && <p className={styles.description}>{description}</p>}

            {item.modifierGroups && item.modifierGroups.length > 0 && (
              <div className={styles.modifiersBlock}>
                {item.modifierGroups.map((group) => {
                  const chosen = selections[group.id] || [];
                  return (
                    <BoutiqueMotionDisclosure
                      key={group.id}
                      className={styles.groupCard}
                      level={motionLevel}
                      summary={
                        <summary className={styles.groupHeader}>
                          <div>
                            <span className={styles.groupTitle}>{group.name}</span>
                            {chosen.length > 0 && (
                              <span className={styles.groupHint}>
                                {group.options.filter((option) => chosen.includes(option.id)).map((option) => option.name).join(", ")}
                              </span>
                            )}
                            {group.maxSelections > 1 && (
                              <span className={styles.groupHint}>
                                {group.minSelections > 0
                                  ? `Mínimo ${group.minSelections} · Máximo ${group.maxSelections}`
                                  : `Hasta ${group.maxSelections} opciones`}
                              </span>
                            )}
                          </div>
                          {group.isRequired ? (
                            <span className={styles.badgeRequired}>Obligatorio</span>
                          ) : (
                            <span className={styles.badgeOptional}>Opcional</span>
                          )}
                          <ChevronDown className={styles.disclosureIcon} size={16} aria-hidden="true" />
                        </summary>
                      }
                    >

                      <div className={styles.optionList}>
                        {group.options
                          .filter((o) => o.isAvailable)
                          .map((opt) => {
                            const selected = chosen.includes(opt.id);
                            return (
                              <label
                                key={opt.id}
                                className={`${styles.optionRow} ${
                                  selected ? styles.optionRowSelected : ""
                                }`}
                              >
                                <div className={styles.optionLeft}>
                                  <input
                                    type="checkbox"
                                    checked={selected}
                                    disabled={!selected && group.maxSelections > 1 && chosen.length >= group.maxSelections}
                                    onChange={() => toggleOption(group.id, opt.id, group.maxSelections)}
                                  />
                                  <span>{opt.name}</span>
                                </div>
                                <span className={styles.optionExtra}>
                                  {opt.priceExtra > 0 ? `+${formatCOP(opt.priceExtra)}` : "Incluido"}
                                </span>
                              </label>
                            );
                          })}
                      </div>
                    </BoutiqueMotionDisclosure>
                  );
                })}
              </div>
            )}

            <div className={styles.purchaseBar}>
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
                disabled={!isSelectionValid}
                onClick={handleAddToCart}
              >
                <span>Agregar al pedido</span>
                <span>{formatCOP(lineSubtotal)}</span>
              </button>
            </div>
          </div>
        </div>

        {recommendations.length > 0 && (
          <section className={styles.sectionWrap} id="product-notes">
            <h2 className={styles.sectionHeading}>Cuidados y recomendaciones</h2>
            <div className={styles.sectionHeartDivider}>
              <span className={styles.sectionHeartLine} />
              <Heart size={14} strokeWidth={1.75} />
              <span className={styles.sectionHeartLine} />
            </div>

            <ViewportMotionGrid className={styles.recGrid} level={motionLevel}>
              {recommendations.map((rec) => (
                <BoutiqueMotionDisclosure
                  key={rec.id}
                  className={styles.recCard}
                  level={motionLevel}
                  reveal
                  summary={
                    <summary className={styles.recHeader}>
                      <span className={styles.recIcon}>{getRecIcon(rec.type)}</span>
                      <span className={styles.recTitle}>{rec.title}</span>
                      <ChevronDown className={styles.disclosureIcon} size={16} aria-hidden="true" />
                    </summary>
                  }
                >

                  {rec.content && <p className={styles.recContent}>{rec.content}</p>}

                  {rec.columns && rec.columns.length > 0 && rec.rows && rec.rows.length > 0 && (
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
                      onClick={() => setLightboxSrc(rec.imageUrl!)}
                    />
                  )}
                </BoutiqueMotionDisclosure>
              ))}
            </ViewportMotionGrid>
          </section>
        )}

        {relatedItems.length > 0 && (
          <section className={styles.sectionWrap}>
            <h2 className={styles.sectionHeading}>Combínalo con esta selección</h2>
            <div className={styles.sectionHeartDivider}>
              <span className={styles.sectionHeartLine} />
              <Heart size={14} strokeWidth={1.75} />
              <span className={styles.sectionHeartLine} />
            </div>
            <div className={styles.relatedGrid}>
              {relatedItems.map((rel) => {
                const relPricing = computeProductPricing({
                  price: rel.price,
                  compareAtPrice: rel.compareAtPrice,
                  discount: rel.discount,
                });
                return (
                  <Link
                    key={rel.id}
                    href={`/${tenant.slug}/a/${rel.slug}`}
                    className={styles.relatedCard}
                  >
                    <div className={styles.relatedMedia}>
                      {relPricing.hasDiscount && relPricing.badgeText && (
                        <span
                          className={styles.discountBadge}
                          style={{ top: 8, left: 8, padding: "2px 8px", fontSize: "0.66rem" }}
                        >
                          {relPricing.badgeText}
                        </span>
                      )}
                      {rel.imageUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={rel.imageUrl} alt={rel.name} className={styles.relatedImg} />
                      )}
                    </div>
                    <div className={styles.relatedBody}>
                      <h3 className={styles.relatedName}>{rel.name}</h3>
                      <span className={styles.relatedPrice}>
                        {formatCOP(relPricing.effectivePrice)}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </main>

      {directWhatsAppUrl && (
        <a
          href={directWhatsAppUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.whatsappFloat}
          aria-label="Consultar por WhatsApp"
        >
          <MessageCircle size={24} />
        </a>
      )}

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
      />

      <CartDrawer
        tenantId={tenant.id}
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        setCart={setCart}
        brandColor={primaryColor}
        buttonTextColor="#FFFFFF"
        isStoreOpen={isStoreOpen}
        allowTakeout={tenant.allowTakeout}
        allowDelivery={tenant.allowDelivery}
        allowWhatsAppOrdering={true}
        whatsappNumber={tenant.whatsappNumber || tenant.phone}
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
            aria-label="Cerrar vista ampliada"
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
    </div>
  );
}
