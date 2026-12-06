"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Plus } from "lucide-react";
import { toast } from "sonner";
import { addCartItem } from "@/lib/storefront/core/cart-store";
import { formatCOP, getEffectiveItemPrice } from "../../shared/catalogHelpers";
import { buildQuickCartItem } from "../../shared/useStorefrontCatalogState";
import type { LumaCatalogItem } from "../../contracts";
import { getStartingPrice, itemRequiresDetailSelection } from "../utils/floral-mapping";
import styles from "./FloralCatalogTemplate.module.css";

interface FloralProductCardProps {
  tenantId: string;
  tenantSlug: string;
  item: LumaCatalogItem;
  imageRatio: "4:5" | "1:1";
  isPreview?: boolean;
}

/**
 * Tarjeta editorial de producto floral:
 * - Todo el tarjetón es clicable hacia el detalle.
 * - Título serif unificado con la ficha, 1 línea descriptiva, máx. 1 etiqueta en foto.
 * - Cross-fade a segunda foto al pasar el cursor (si existe) y feedback visual al agregar.
 */
export function FloralProductCard({
  tenantId,
  tenantSlug,
  item,
  imageRatio,
  isPreview = false,
}: FloralProductCardProps) {
  const router = useRouter();
  const [justAdded, setJustAdded] = useState(false);

  useEffect(() => {
    if (!justAdded) return;
    const timer = setTimeout(() => setJustAdded(false), 1200);
    return () => clearTimeout(timer);
  }, [justAdded]);

  const pricing = getEffectiveItemPrice(item);
  const starting = getStartingPrice(item);
  const requiresDetailChoice = itemRequiresDetailSelection(item);
  const primaryPhoto = item.images?.[0] || item.imageUrl;
  const secondaryPhoto =
    item.images && item.images.length > 1 && item.images[1] !== primaryPhoto
      ? item.images[1]
      : null;

  const subtitle = item.description || item.subcategoryName || item.categoryName || "";

  const badgeLabel = !item.isAvailable
    ? "Agotado hoy"
    : pricing.hasDiscount && pricing.badgeText
      ? pricing.badgeText
      : item.isHighlighted
        ? "Más vendido"
        : null;

  const priceText = starting.hasRange
    ? `Desde ${formatCOP(starting.amount)}`
    : formatCOP(starting.amount);

  const handleActionClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (isPreview) return;

    if (requiresDetailChoice) {
      router.push(`/${tenantSlug}/a/${item.slug}`);
      return;
    }

    addCartItem(tenantId, buildQuickCartItem(item));
    setJustAdded(true);
    toast.success(`"${item.name}" agregado al pedido`);
  };

  const cardInner = (
    <>
      <div
        className={`${styles.cardMedia} ${
          imageRatio === "1:1" ? styles.cardMediaSquare : styles.cardMediaPortrait
        }`}
      >
        {badgeLabel && (
          <span
            className={`${styles.cardBadge} ${
              !item.isAvailable
                ? styles.cardBadgeMuted
                : pricing.hasDiscount
                  ? styles.cardBadgeOffer
                  : styles.cardBadgeFeatured
            }`}
          >
            {badgeLabel}
          </span>
        )}

        {primaryPhoto ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={primaryPhoto}
              alt={item.name}
              className={styles.cardImg}
              loading="lazy"
            />
            {secondaryPhoto && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={secondaryPhoto}
                alt=""
                aria-hidden="true"
                className={styles.cardImgSecondary}
                loading="lazy"
              />
            )}
          </>
        ) : (
          <div className={styles.cardMediaFallback} aria-hidden="true">
            <span>{item.name.slice(0, 2).toUpperCase()}</span>
          </div>
        )}
      </div>

      <div className={styles.cardBody}>
        <div className={styles.cardTextGroup}>
          <h3 className={styles.cardTitle}>{item.name}</h3>
          {subtitle && <p className={styles.cardSubtitle}>{subtitle}</p>}
        </div>

        <div className={styles.cardFooter}>
          <div className={styles.priceStack}>
            <span className={styles.cardPrice}>{priceText}</span>
            {!starting.hasRange && pricing.hasDiscount && pricing.originalPrice && (
              <span className={styles.cardOldPrice}>{formatCOP(pricing.originalPrice)}</span>
            )}
          </div>

          {item.isAvailable ? (
            <button
              type="button"
              onClick={handleActionClick}
              className={`${styles.cardActionBtn} ${
                justAdded ? styles.cardActionBtnAdded : ""
              }`}
              aria-label={
                requiresDetailChoice
                  ? `Elegir tamaño de ${item.name}`
                  : `Agregar ${item.name}`
              }
            >
              {justAdded ? (
                <>
                  <Check size={14} strokeWidth={2} aria-hidden="true" />
                  <span>Agregado</span>
                </>
              ) : requiresDetailChoice ? (
                <span>Elegir tamaño</span>
              ) : (
                <>
                  <Plus size={14} strokeWidth={2} aria-hidden="true" />
                  <span>Agregar</span>
                </>
              )}
            </button>
          ) : (
            <span className={styles.cardUnavailableNote}>Sin stock</span>
          )}
        </div>
      </div>
    </>
  );

  const dataAttrs = {
    "data-luma-card": "true",
    "data-item-id": item.id,
    "data-cat-id": item.categoryId ?? "",
    "data-sub-id": item.subcategoryId ?? "",
  };

  if (isPreview) {
    return (
      <article className={styles.card} {...dataAttrs}>
        {cardInner}
      </article>
    );
  }

  return (
    <Link
      href={`/${tenantSlug}/a/${item.slug}`}
      className={styles.card}
      {...dataAttrs}
    >
      {cardInner}
    </Link>
  );
}
