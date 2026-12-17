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
import {
  getMarketStartingPrice,
  itemRequiresMarketDetail,
} from "../utils/market-mapping";
import styles from "./ModernMarketTemplate.module.css";

interface ModernProductCardProps {
  tenantId: string;
  tenantSlug: string;
  item: LumaCatalogItem;
  imageRatio: "1:1" | "4:5";
  isPreview?: boolean;
}

export function ModernProductCard({
  tenantId,
  tenantSlug,
  item,
  imageRatio,
  isPreview = false,
}: ModernProductCardProps) {
  const router = useRouter();
  const [justAdded, setJustAdded] = useState(false);

  useEffect(() => {
    if (!justAdded) return;
    const timer = setTimeout(() => setJustAdded(false), 1200);
    return () => clearTimeout(timer);
  }, [justAdded]);

  const pricing = getEffectiveItemPrice(item);
  const starting = getMarketStartingPrice(item);
  const requiresDetail = itemRequiresMarketDetail(item);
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
    setJustAdded(true);
    toast.success(`"${item.name}" agregado a tu bolsa`);
  };

  const inner = (
    <>
      <div
        className={`${styles.cardMedia} ${
          imageRatio === "4:5" ? styles.cardMediaPortrait : styles.cardMediaSquare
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
          <span className={styles.cardFallback} aria-hidden="true">
            {item.name.slice(0, 2).toUpperCase()}
          </span>
        )}
      </div>

      <div className={styles.cardBody}>
        {item.categoryName && <span className={styles.cardCategory}>{item.categoryName}</span>}
        <h3 className={styles.cardTitle}>{item.name}</h3>

        <div className={styles.cardFooter}>
          <div className={styles.cardPriceGroup}>
            <span className={styles.cardPrice}>{priceText}</span>
            {pricing.hasDiscount && pricing.originalPrice && !starting.hasRange && (
              <span className={styles.cardComparePrice}>
                {formatCOP(pricing.originalPrice)}
              </span>
            )}
          </div>

          {!isPreview && (
            <button
              type="button"
              className={`${styles.cardAddBtn} ${justAdded ? styles.cardAddBtnDone : ""}`}
              onClick={handleActionClick}
              disabled={!item.isAvailable}
              aria-label={
                !item.isAvailable
                  ? `${item.name} agotado`
                  : requiresDetail
                    ? `Elegir opciones de ${item.name}`
                    : `Agregar ${item.name} a la bolsa`
              }
            >
              {justAdded ? (
                <Check size={16} strokeWidth={2} aria-hidden="true" />
              ) : requiresDetail ? (
                <span>Opciones</span>
              ) : (
                <Plus size={16} strokeWidth={2} aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </div>
    </>
  );

  if (isPreview) {
    return <article className={styles.card}>{inner}</article>;
  }

  return (
    <Link href={`/${tenantSlug}/a/${item.slug}`} className={styles.card}>
      {inner}
    </Link>
  );
}
