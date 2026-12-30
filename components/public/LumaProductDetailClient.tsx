"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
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
import { toast } from "sonner";
import { computeProductPricing } from "@/lib/pricing/discount-engine";
import { useStorefrontCart } from "@/hooks/useStorefrontCart";
import { LumaBrandMark } from "@/luma_templates/shared/LumaBrandMark";
import { LumaStoreFooter } from "@/luma_templates/shared/LumaStoreFooter";
import { LumaSocialDock } from "@/luma_templates/shared/LumaSocialDock";
import { CartDrawer } from "@/components/public/CartDrawer";
import type { LumaCatalogItem, LumaTenantContext } from "@/luma_templates/contracts";
import type { ProductRecommendationType } from "@/lib/types/product";
import { useIsStoreOpen } from "@/luma_templates/shared/useStoreStatus";
import styles from "./LumaProductDetailClient.module.css";

interface LumaProductDetailClientProps {
  tenant: LumaTenantContext;
  item: LumaCatalogItem;
  relatedItems: LumaCatalogItem[];
  primaryColor: string;
}

function formatCOP(n: number): string {
  const rounded = Math.round(n);
  return `$ ${rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
}

function getRecIcon(type: ProductRecommendationType) {
  switch (type) {
    case "care":
      return <Sparkles size={16} />;
    case "size_guide":
      return <Ruler size={16} />;
    case "materials":
      return <ShieldCheck size={16} />;
    case "shipping":
      return <Truck size={16} />;
    default:
      return <Tag size={16} />;
  }
}

export function LumaProductDetailClient({
  tenant,
  item,
  relatedItems,
  primaryColor,
}: LumaProductDetailClientProps) {
  const isStoreOpen = useIsStoreOpen(tenant);
  const gallery = useMemo(() => {
    const list = item.images && item.images.length > 0 ? item.images : [];
    if (list.length > 0) return list;
    return item.imageUrl ? [item.imageUrl] : [];
  }, [item.images, item.imageUrl]);

  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [selections, setSelections] = useState<Record<string, string[]>>({});
  const [copiedLink, setCopiedLink] = useState(false);
  const [isCartOpen, setIsCartOpen] = useState(false);

  const cartEnabled = !tenant.isMenuOnly && Boolean(tenant.allowWhatsAppOrdering);
  const { cart, setCart } = useStorefrontCart(tenant.id, !cartEnabled);

  const pricing = useMemo(
    () =>
      computeProductPricing({
        price: item.price,
        compareAtPrice: item.compareAtPrice,
        discount: item.discount,
      }),
    [item.price, item.compareAtPrice, item.discount]
  );

  const totalCartCount = cart.reduce((acc, c) => acc + c.quantity, 0);

  const handleOptionToggle = (
    groupId: string,
    optionId: string,
    maxSelections: number
  ) => {
    if (!cartEnabled) return;
    setSelections((prev) => {
      const current = prev[groupId] || [];
      if (current.includes(optionId)) {
        return { ...prev, [groupId]: current.filter((id) => id !== optionId) };
      }
      if (maxSelections === 1) {
        return { ...prev, [groupId]: [optionId] };
      }
      if (current.length >= maxSelections) {
        return prev;
      }
      return { ...prev, [groupId]: [...current, optionId] };
    });
  };

  const modifiersExtra = useMemo(() => {
    let extra = 0;
    for (const group of item.modifierGroups ?? []) {
      const chosen = selections[group.id] || [];
      for (const optId of chosen) {
        const opt = group.options.find((o) => o.id === optId);
        if (opt) extra += opt.priceExtra;
      }
    }
    return extra;
  }, [item.modifierGroups, selections]);

  const unitEffectiveTotal = pricing.effectivePrice + modifiersExtra;
  const lineTotal = unitEffectiveTotal * quantity;

  const isSelectionValid = useMemo(() => {
    for (const g of item.modifierGroups ?? []) {
      const count = (selections[g.id] || []).length;
      if (count < g.minSelections) return false;
    }
    return true;
  }, [item.modifierGroups, selections]);

  const handleAddToCart = () => {
    if (!cartEnabled || !isSelectionValid) return;
    setCart((prev) => [
      ...prev,
      {
        id: `${item.id}-${Date.now()}`,
        menuItem: {
          id: item.id,
          name: item.name,
          description: item.description,
          price: pricing.effectivePrice,
          imageUrl: gallery[0] ?? item.imageUrl,
          modifierGroups: item.modifierGroups,
        },
        quantity,
        selections,
        subtotal: lineTotal,
      },
    ]);
    toast.success(`"${item.name}" agregado a tu pedido`);
    setIsCartOpen(true);
  };

  const handleShare = async () => {
    if (typeof window === "undefined") return;
    const shareUrl = `${window.location.origin}/${tenant.slug}/a/${item.slug}`;
    const shareData: ShareData = {
      title: `${item.name} · ${tenant.name}`,
      text: item.description
        ? `${item.name} — ${item.description}`
        : `Mira ${item.name} en ${tenant.name}`,
      url: shareUrl,
    };

    try {
      if (typeof navigator.share === "function") {
        if (!navigator.canShare || navigator.canShare(shareData)) {
          await navigator.share(shareData);
          return;
        }
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
    }

    try {
      await navigator.clipboard?.writeText(shareUrl);
      setCopiedLink(true);
      toast.success("Enlace del producto copiado");
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // ignore
    }
  };

  const directWhatsAppUrl = useMemo(() => {
    const clean = (tenant.whatsappNumber || tenant.phone || "").replace(/\D/g, "");
    if (!clean) return tenant.whatsappUrl;
    const normalized = clean.length === 10 && clean.startsWith("3") ? `57${clean}` : clean;
    const productLink = `/${tenant.slug}/a/${item.slug}`;
    const text = encodeURIComponent(
      `Hola ${tenant.name}, me interesa el producto *${item.name}* (${formatCOP(
        pricing.effectivePrice
      )}). Link: ${
        typeof window !== "undefined" ? `${window.location.origin}${productLink}` : productLink
      }`
    );
    return `https://api.whatsapp.com/send?phone=${normalized}&text=${text}`;
  }, [tenant.whatsappNumber, tenant.phone, tenant.whatsappUrl, tenant.name, tenant.slug, item.name, item.slug, pricing.effectivePrice]);

  const recommendations = item.details?.recommendations ?? [];
  const currentPhoto = gallery[activePhotoIdx] ?? gallery[0] ?? null;

  return (
    <div
      className={styles.page}
      style={{ "--pd-primary": primaryColor } as React.CSSProperties}
    >
      {/* Top Bar */}
      <header className={styles.topBar}>
        <div className={styles.topBarInner}>
          <Link href={`/${tenant.slug}`} className={styles.backLink}>
            <ArrowLeft size={15} />
            <span>Catálogo</span>
          </Link>

          <LumaBrandMark
            name={tenant.name}
            logoUrl={tenant.logoUrl}
            primaryColor={primaryColor}
            size="sm"
            href={`/${tenant.slug}`}
          />

          {cartEnabled ? (
            <button
              type="button"
              className={styles.cartBtn}
              style={{ backgroundColor: primaryColor }}
              onClick={() => setIsCartOpen(true)}
            >
              <ShoppingBag size={15} />
              <span>{totalCartCount}</span>
            </button>
          ) : (
            <div style={{ width: 64 }} />
          )}
        </div>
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
          <span>{item.name}</span>
        </nav>

        <div className={styles.productGrid}>
          {/* Gallery */}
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

              {gallery.length > 1 && (
                <>
                  <button
                    type="button"
                    className={`${styles.galleryArrow} ${styles.galleryArrowPrev}`}
                    aria-label="Foto anterior"
                    onClick={() =>
                      setActivePhotoIdx((prev) => (prev - 1 + gallery.length) % gallery.length)
                    }
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button
                    type="button"
                    className={`${styles.galleryArrow} ${styles.galleryArrowNext}`}
                    aria-label="Siguiente foto"
                    onClick={() => setActivePhotoIdx((prev) => (prev + 1) % gallery.length)}
                  >
                    <ChevronRight size={18} />
                  </button>
                </>
              )}
            </div>

            {gallery.length > 1 && (
              <div className={styles.thumbsRow}>
                {gallery.map((url, idx) => (
                  <button
                    key={`${url}-${idx}`}
                    type="button"
                    className={`${styles.thumbBtn} ${
                      idx === activePhotoIdx ? styles.thumbBtnActive : ""
                    }`}
                    onClick={() => setActivePhotoIdx(idx)}
                    aria-label={`Ver foto ${idx + 1}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt={`${item.name} ${idx + 1}`} className={styles.thumbImg} />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Info & Purchase */}
          <div className={styles.infoCol}>
            <div className={styles.titleRow}>
              <h1 className={styles.productTitle}>{item.name}</h1>
              <button
                type="button"
                className={`${styles.shareBtn} ${copiedLink ? styles.shareBtnCopied : ""}`}
                onClick={handleShare}
              >
                {copiedLink ? <Check size={14} /> : <Share2 size={14} />}
                <span>{copiedLink ? "Copiado" : "Compartir"}</span>
              </button>
            </div>

            <div className={styles.pricingBox}>
              <div className={styles.priceRow}>
                <span className={styles.effectivePrice}>
                  {formatCOP(pricing.effectivePrice)}
                </span>
                {pricing.hasDiscount && pricing.originalPrice && (
                  <>
                    <span className={styles.originalPrice}>
                      {formatCOP(pricing.originalPrice)}
                    </span>
                    <span className={styles.savingsPill}>
                      Ahorras {formatCOP(pricing.savingsAmount)}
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

            {item.description && <p className={styles.description}>{item.description}</p>}

            {item.modifierGroups && item.modifierGroups.length > 0 && (
              <div className={styles.modifiersBlock}>
                {item.modifierGroups.map((group) => {
                  const chosen = selections[group.id] || [];
                  const isSingle = group.maxSelections === 1;
                  return (
                    <div key={group.id} className={styles.groupCard}>
                      <div className={styles.groupHeader}>
                        <div>
                          <h3 className={styles.groupTitle}>{group.name}</h3>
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
                      </div>

                      <div className={styles.optionList}>
                        {group.options
                          .filter((o) => o.isAvailable)
                          .map((opt) => {
                            const selected = chosen.includes(opt.id);
                            return (
                              <div
                                key={opt.id}
                                className={`${styles.optionRow} ${
                                  selected ? styles.optionRowSelected : ""
                                }`}
                                onClick={() =>
                                  handleOptionToggle(group.id, opt.id, group.maxSelections)
                                }
                              >
                                <div className={styles.optionLeft}>
                                  {cartEnabled && (
                                    <input
                                      type={isSingle ? "radio" : "checkbox"}
                                      checked={selected}
                                      readOnly
                                    />
                                  )}
                                  <span>{opt.name}</span>
                                </div>
                                <span className={styles.optionExtra}>
                                  {opt.priceExtra > 0 ? `+${formatCOP(opt.priceExtra)}` : "Incluido"}
                                </span>
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className={styles.purchaseBar}>
              {cartEnabled ? (
                <>
                  <div className={styles.qtyBox}>
                    <button
                      type="button"
                      className={styles.qtyBtn}
                      aria-label="Disminuir cantidad"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    >
                      −
                    </button>
                    <span className={styles.qtyValue}>{quantity}</span>
                    <button
                      type="button"
                      className={styles.qtyBtn}
                      aria-label="Aumentar cantidad"
                      onClick={() => setQuantity((q) => q + 1)}
                    >
                      +
                    </button>
                  </div>
                  <button
                    type="button"
                    className={styles.primaryCta}
                    style={{ backgroundColor: primaryColor }}
                    disabled={!isSelectionValid}
                    onClick={handleAddToCart}
                  >
                    <span>Agregar al pedido</span>
                    <span>{formatCOP(lineTotal)}</span>
                  </button>
                </>
              ) : (
                directWhatsAppUrl && (
                  <a
                    href={directWhatsAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.primaryCta}
                    style={{ backgroundColor: "#0F3D24", justifyContent: "center" }}
                  >
                    <MessageCircle size={18} />
                    <span>Consultar por WhatsApp</span>
                  </a>
                )
              )}
            </div>
          </div>
        </div>

        {/* Recommendations, Care Instructions, Size Guides */}
        {recommendations.length > 0 && (
          <section className={styles.recommendationsSection}>
            <h2 className={styles.sectionHeading}>Detalles y recomendaciones</h2>
            <div className={styles.recGrid}>
              {recommendations.map((rec) => (
                <article key={rec.id} className={styles.recCard}>
                  <div className={styles.recHeader}>
                    <span className={styles.recIcon}>{getRecIcon(rec.type)}</span>
                    <h3 className={styles.recTitle}>{rec.title}</h3>
                  </div>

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
                </article>
              ))}
            </div>
          </section>
        )}

        {/* Related Products */}
        {relatedItems.length > 0 && (
          <section className={styles.relatedSection}>
            <h2 className={styles.sectionHeading}>También te puede interesar</h2>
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
                          style={{ top: 8, left: 8, padding: "3px 8px", fontSize: "0.7rem" }}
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

      <LumaStoreFooter tenant={tenant} accentColor={primaryColor} />
      <LumaSocialDock
        tenantId={tenant.id}
        instagramUrl={tenant.instagramUrl}
        facebookUrl={tenant.facebookUrl}
        tiktokUrl={tenant.tiktokUrl}
      />

      {cartEnabled && (
        <CartDrawer
          tenantId={tenant.id}
          isOpen={isCartOpen}
          onClose={() => setIsCartOpen(false)}
          cart={cart}
          setCart={setCart}
          brandColor={primaryColor}
          buttonTextColor="#FFFFFF"
          isStoreOpen={isStoreOpen}
          allowTakeout={tenant.allowTakeout}
          allowDelivery={tenant.allowDelivery}
          allowWhatsAppOrdering={tenant.allowWhatsAppOrdering}
          whatsappNumber={tenant.whatsappNumber}
        />
      )}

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
