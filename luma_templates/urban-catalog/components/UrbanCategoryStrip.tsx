"use client";

import React from "react";
import {
  setCatalogCategory,
  useCatalogFilterStore,
} from "@/lib/storefront/core/catalog-filter-store";
import type { LumaCatalogCategory } from "../../contracts";
import styles from "./UrbanCatalogTemplate.module.css";

interface UrbanCategoryStripProps {
  tenantKey: string;
  categories: LumaCatalogCategory[];
  isPreview?: boolean;
}

/**
 * Tira horizontal de tarjetas visuales por categoría con etiqueta inferior de alto contraste.
 */
export function UrbanCategoryStrip({
  tenantKey,
  categories,
  isPreview = false,
}: UrbanCategoryStripProps) {
  const { selectedCategoryId } = useCatalogFilterStore(tenantKey);

  if (categories.length === 0) return null;

  return (
    <div className={styles.catStripWrap} role="region" aria-label="Explorar categorías">
      <div className={styles.catStripScroll}>
        {categories.map((cat) => {
          const isActive = selectedCategoryId === cat.id;
          const allCatItems = [
            ...cat.items,
            ...(cat.subcategories?.flatMap((s) => s.items) ?? []),
          ];
          const firstItemWithPhoto = allCatItems.find(
            (i) => i.imageUrl || (i.images && i.images[0])
          );
          const coverImg =
            cat.imageUrl ||
            firstItemWithPhoto?.imageUrl ||
            firstItemWithPhoto?.images?.[0] ||
            null;

          return (
            <button
              key={cat.id}
              type="button"
              className={`${styles.catVisualCard} ${
                isActive ? styles.catVisualCardActive : ""
              }`}
              onClick={() => {
                if (isPreview) return;
                setCatalogCategory(
                  tenantKey,
                  isActive ? "all" : cat.id,
                  "all"
                );
              }}
            >
              <div className={styles.catVisualMedia}>
                {coverImg ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={coverImg}
                    alt={cat.name}
                    className={styles.catVisualImg}
                    loading="lazy"
                  />
                ) : (
                  <div className={styles.catVisualPlaceholder}>
                    <span>{cat.name.slice(0, 2).toUpperCase()}</span>
                  </div>
                )}
              </div>
              <div
                className={`${styles.catVisualLabelBar} ${
                  isActive ? styles.catVisualLabelBarActive : ""
                }`}
              >
                <span className={styles.catVisualLabel}>{cat.name}</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
