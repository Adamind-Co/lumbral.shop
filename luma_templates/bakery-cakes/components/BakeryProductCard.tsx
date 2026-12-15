"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Plus, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { addCartItem } from "@/lib/storefront/core/cart-store";
import { formatCOP, getEffectiveItemPrice } from "../../shared/catalogHelpers";
import { buildQuickCartItem } from "../../shared/useStorefrontCatalogState";
import type { LumaCatalogItem } from "../../contracts";
import {
  getBakeryStartingPrice,
  itemRequiresBakeryDetail,
} from "../utils/bakery-mapping";
import { animateFlyToBag } from "../utils/vitrina-animations";
import styles from "./BakeryCatalogTemplate.module.css";

interface BakeryProductCardProps {
  tenantId: string;
  tenantSlug: string;
  item: LumaCatalogItem;
  imageRatio: "4:5" | "1:1";
  minLeadHours?: number;
  variant?: "default" | "featured-single";
  isPreview?: boolean;
}

export function BakeryProductCard({
  tenantId,
  tenantSlug,
  item,
  imageRatio,
  variant = "default",
  isPreview = false,
}: BakeryProductCardProps) {
  const router = useRouter();
  const [justAdded, setJustAdded] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (!justAdded) return;
    const timer = setTimeout(() => setJustAdded(false), 1200);
    return () => clearTimeout(timer);
  }, [justAdded]);

  const pricing = getEffectiveItemPrice(item);
  const starting = getBakeryStartingPrice(item);
  const requiresDetail = itemRequiresBakeryDetail(item);
  const primaryPhoto = item.images?.[0] || item.imageUrl;
  const secondaryPhoto =
    item.images && item.images.length > 1 && item.images[1] !== primaryPhoto
      ? item.images[1]
      : null;

  const badgeLabel = !item.isAvailable
    ? "Agotado"
    : pricing.hasDiscount && pricing.badgeText
      ? pricing.badgeText
      : item.isHighlighted
        ? "Destacado"
        : null;

  const categoryLabel = item.subcategoryName || item.categoryName || "";
  const optionCount = item.modifierGroups?.reduce(
    (sum, g) => sum + g.options.filter((o) => o.isAvailable).length,
    0
  ) ?? 0;

  const priceText = starting.hasRange
    ? `Desde ${formatCOP(starting.amount)}`
    : formatCOP(starting.amount);

  const handleActionClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (isPreview || !item.isAvailable) return;

    if (requiresDetail) {
      router.push(`/${tenantSlug}/a/${item.slug}`);
      return;
    }

    addCartItem(tenantId, buildQuickCartItem(item));
    animateFlyToBag(imgRef.current);
    setJustAdded(true);
    toast.success(`"${item.name}" agregado a tu bolsa`);
  };

  const isSingle = variant === "featured-single";

  const inner = (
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
              ref={imgRef}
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
          <span className={styles.cardFallback} aria-hidden="true">
            {item.name.slice(0, 2).toUpperCase()}
          </span>
        )}
      </div>

      <div className={styles.cardBody}>
        {categoryLabel && <span className={styles.cardCategory}>{categoryLabel}</span>}
        <h3 className={styles.cardTitle}>{item.name}</h3>
        {item.description && <p className={styles.cardSubtitle}>{item.description}</p>}

        <div className={styles.cardFooter}>
          <div className={styles.cardPriceGroup}>
            <span className={styles.cardPrice}>{priceText}</span>
            {pricing.hasDiscount && pricing.originalPrice && !starting.hasRange ? (
              <span className={styles.cardComparePrice}>
                {formatCOP(pricing.originalPrice)}
              </span>
            ) : optionCount > 1 ? (
              <span className={styles.cardOptionHint}>{optionCount} opciones</span>
            ) : null}
          </div>

          {!isPreview && (
            <button
              type="button"
              className={`${styles.cardAddBtn} ${justAdded ? styles.cardAddBtnDone : ""}`}
              onClick={handleActionClick}
              disabled={!item.isAvailable}
              title={
                !item.isAvailable
                  ? `${item.name} agotado`
                  : requiresDetail
                    ? `Elegir opciones de ${item.name}`
                    : `Agregar ${item.name} a la bolsa`
              }
              aria-label={
                !item.isAvailable
                  ? `${item.name} agotado`
                  : requiresDetail
                    ? `Elegir opciones de ${item.name}`
                    : `Agregar ${item.name} a la bolsa`
              }
            >
              {justAdded ? (
                <Check size={17} strokeWidth={2.2} aria-hidden="true" />
              ) : requiresDetail ? (
                <SlidersHorizontal size={15} strokeWidth={2} aria-hidden="true" />
              ) : (
                <Plus size={17} strokeWidth={2.2} aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </div>
    </>
  );

  const cardClass = isSingle ? `${styles.card} ${styles.cardSingle}` : styles.card;

  if (isPreview) {
    return <article className={cardClass}>{inner}</article>;
  }

  return (
    <Link href={`/${tenantSlug}/a/${item.slug}`} className={cardClass}>
      {inner}
    </Link>
  );
}
