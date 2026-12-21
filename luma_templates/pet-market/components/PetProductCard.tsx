"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CalendarPlus, Check, Plus } from "lucide-react";
import { toast } from "sonner";
import { addCartItem } from "@/lib/storefront/core/cart-store";
import { formatCOP, getEffectiveItemPrice } from "../../shared/catalogHelpers";
import { buildQuickCartItem } from "../../shared/useStorefrontCatalogState";
import type { LumaCatalogItem } from "../../contracts";
import {
  getPetPresentationGroup,
  getPetStartingPrice,
  itemRequiresPetDetail,
} from "../utils/pet-mapping";
import styles from "./PetMarketTemplate.module.css";

interface PetProductCardProps {
  tenantId: string;
  tenantSlug: string;
  item: LumaCatalogItem;
  priority?: boolean;
  isPreview?: boolean;
  /** Button text for service items (e.g. "Reservar"); omit for regular products */
  serviceCtaLabel?: string;
}

export function PetProductCard({
  tenantId,
  tenantSlug,
  item,
  priority = false,
  isPreview = false,
  serviceCtaLabel,
}: PetProductCardProps) {
  const router = useRouter();
  const [justAdded, setJustAdded] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    if (!justAdded) return;
    const timer = setTimeout(() => setJustAdded(false), 1400);
    return () => clearTimeout(timer);
  }, [justAdded]);

  const pricing = getEffectiveItemPrice(item);
  const starting = getPetStartingPrice(item);
  const requiresDetail = itemRequiresPetDetail(item);
  const presentationGroup = getPetPresentationGroup(item);
  const optionCount = presentationGroup?.options.filter((o) => o.isAvailable).length ?? 0;

  const primaryPhoto = item.images?.[0] || item.imageUrl;
  const secondaryPhoto =
    item.images && item.images.length > 1 && item.images[1] !== primaryPhoto
      ? item.images[1]
      : null;
  const activePhoto = isHovered && secondaryPhoto ? secondaryPhoto : primaryPhoto;

  // Plain-text teaser: collapse line breaks/markdown marks; CSS clamps it to 2 lines
  const descriptionSnippet = (item.description ?? "")
    .replace(/[*_`#>]+/g, "")
    .replace(/\s+/g, " ")
    .trim();

  const categoryLabel = item.subcategoryName || item.categoryName || "";
  const badgeLabel = !item.isAvailable
    ? "Agotado"
    : pricing.hasDiscount && pricing.badgeText
      ? pricing.badgeText
      : item.isHighlighted
        ? "Destacado"
        : null;

  const productHref = `/${tenantSlug}/a/${item.slug}`;

  const handleActionClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (isPreview || !item.isAvailable) return;

    // Services pick their suggested date on the detail page; options are chosen there too
    if (requiresDetail || serviceCtaLabel) {
      router.push(productHref);
      return;
    }

    addCartItem(tenantId, buildQuickCartItem(item));
    setJustAdded(true);
    toast.success(`"${item.name}" agregado al carrito`);
  };

  const mediaContent = (
    <div className={styles.cardMedia}>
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

      {secondaryPhoto && (
        <span className={styles.cardPhotoDots} aria-hidden="true">
          <span className={`${styles.cardPhotoDot} ${!isHovered ? styles.cardPhotoDotActive : ""}`} />
          <span className={`${styles.cardPhotoDot} ${isHovered ? styles.cardPhotoDotActive : ""}`} />
        </span>
      )}

      {activePhoto ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={activePhoto}
          alt={item.name}
          width={600}
          height={600}
          className={styles.cardImg}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
        />
      ) : (
        <span className={styles.cardFallback} aria-hidden="true">
          {item.name.slice(0, 2).toUpperCase()}
        </span>
      )}
    </div>
  );

  return (
    <article
      className={styles.card}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {isPreview ? (
        <div className={styles.cardMediaWrap}>{mediaContent}</div>
      ) : (
        <Link href={productHref} className={styles.cardMediaWrap}>
          {mediaContent}
        </Link>
      )}

      <div className={styles.cardBody}>
        {(categoryLabel || optionCount > 1) && (
          <div className={styles.cardMetaRow}>
            {categoryLabel && <span className={styles.cardCategory}>{categoryLabel}</span>}
            {optionCount > 1 && (
              <span className={styles.cardOptionPill}>{optionCount} opciones</span>
            )}
          </div>
        )}

        <h3 className={styles.cardTitle} title={item.name}>
          {isPreview ? (
            <span>{item.name}</span>
          ) : (
            <Link href={productHref} className={styles.cardTitleLink}>
              {item.name}
            </Link>
          )}
        </h3>

        {descriptionSnippet && <p className={styles.cardDescription}>{descriptionSnippet}</p>}

        <div className={styles.cardFooter}>
          <div className={styles.cardPriceBlock}>
            {starting.hasRange && <span className={styles.cardPriceFrom}>Desde</span>}
            <div className={styles.cardPriceRow}>
              <span
                className={`${styles.cardPrice} ${
                  pricing.hasDiscount ? styles.cardPriceOffer : ""
                }`}
              >
                {formatCOP(starting.amount)}
              </span>
              {pricing.hasDiscount && pricing.originalPrice && !starting.hasRange && (
                <span className={styles.cardComparePrice}>
                  {formatCOP(pricing.originalPrice)}
                </span>
              )}
            </div>
            {pricing.hasDiscount && pricing.savingsAmount > 0 && !starting.hasRange && (
              <span className={styles.cardSavings}>
                Ahorras {formatCOP(pricing.savingsAmount)}
              </span>
            )}
          </div>

          {!isPreview && (
            <button
              type="button"
              className={`${styles.cardActionBtn} ${
                justAdded
                  ? styles.cardActionBtnDone
                  : requiresDetail && !serviceCtaLabel
                    ? styles.cardActionBtnOption
                    : styles.cardActionBtnAdd
              }`}
              onClick={handleActionClick}
              disabled={!item.isAvailable}
              aria-label={
                !item.isAvailable
                  ? `${item.name} agotado`
                  : serviceCtaLabel
                    ? `${serviceCtaLabel} ${item.name}`
                    : requiresDetail
                      ? `Elegir opción para ${item.name}`
                      : `Agregar ${item.name} al carrito`
              }
            >
              {!item.isAvailable ? (
                <span>Agotado</span>
              ) : justAdded ? (
                <>
                  <Check size={16} strokeWidth={2.2} aria-hidden="true" />
                  <span>Agregado</span>
                </>
              ) : serviceCtaLabel ? (
                <>
                  <CalendarPlus size={16} strokeWidth={2.2} aria-hidden="true" />
                  <span>{serviceCtaLabel}</span>
                </>
              ) : requiresDetail ? (
                <>
                  <span>Elegir opción</span>
                  <ArrowRight size={15} strokeWidth={2} aria-hidden="true" />
                </>
              ) : (
                <>
                  <Plus size={16} strokeWidth={2.2} aria-hidden="true" />
                  <span>{serviceCtaLabel ?? "Agregar"}</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
