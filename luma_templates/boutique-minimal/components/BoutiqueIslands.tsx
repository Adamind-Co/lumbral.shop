"use client";

import React, { useState } from "react";
import { ChevronLeft, ChevronRight, Menu, Search, X } from "lucide-react";
import {
  setCatalogCategory,
  setCatalogSearchResults,
  useCatalogFilterStore,
} from "@/lib/storefront/core/catalog-filter-store";
import { SearchBarIsland } from "../../shared/islands/CatalogFilterIsland";
import type { LumaCatalogCategory } from "../../contracts";
import type { LandingSlide } from "@/lib/types/landing";
import styles from "./BoutiqueMinimalTemplate.module.css";

interface BoutiqueHeaderControlsProps {
  tenantKey: string;
  tenantSlug: string;
  categories: LumaCatalogCategory[];
  primaryColor: string;
  isPreview?: boolean;
}

export function BoutiqueHeaderSearchToggle({
  tenantKey,
  tenantSlug,
  categories,
  primaryColor,
  isPreview = false,
}: BoutiqueHeaderControlsProps) {
  const [searchOpen, setSearchOpen] = useState(false);

  return (
    <>
      <div className={styles.headerLeft}>
        <button
          type="button"
          className={styles.iconBtn}
          aria-label="Categorías"
          onClick={() => {
            setCatalogCategory(tenantKey, "all", "all");
            document.getElementById("bm-categories")?.scrollIntoView({ behavior: "smooth" });
          }}
        >
          <Menu size={20} strokeWidth={1.75} />
        </button>
        <button
          type="button"
          className={styles.iconBtn}
          aria-label="Buscar"
          onClick={() => setSearchOpen((prev) => !prev)}
        >
          {searchOpen ? <X size={19} strokeWidth={1.75} /> : <Search size={19} strokeWidth={1.75} />}
        </button>
      </div>

      {searchOpen && (
        <div className={styles.searchBar} style={{ gridColumn: "1 / -1", order: 10 }}>
          <div style={{ flex: 1 }}>
            <SearchBarIsland
              tenantKey={tenantKey}
              tenantSlug={tenantSlug}
              categories={categories}
              primaryColor={primaryColor}
              isPreview={isPreview}
            />
          </div>
        </div>
      )}
    </>
  );
}

interface BoutiqueHeroCarouselProps {
  slides: LandingSlide[];
  fallbackImage: string | null;
  fallbackHeadline: string;
  showHeroBadge?: boolean;
  heroBadge: string;
  primaryColor: string;
}

export function BoutiqueHeroCarousel({
  slides,
  fallbackImage,
  fallbackHeadline,
  showHeroBadge = true,
  heroBadge,
  primaryColor,
}: BoutiqueHeroCarouselProps) {
  const [slideIdx, setSlideIdx] = useState(0);
  const safeSlideIdx = slides.length > 0 ? slideIdx % slides.length : 0;
  const currentSlide = slides[safeSlideIdx];
  const heroBannerImage = currentSlide?.imageUrl || fallbackImage;
  const heroHeadline = currentSlide?.title || fallbackHeadline;

  return (
    <section className={styles.heroSection}>
      <div className={styles.heroViewport}>
        {heroBannerImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={heroBannerImage}
            alt={heroHeadline}
            className={styles.heroImg}
            fetchPriority="high"
          />
        ) : (
          <div
            style={{
              width: "100%",
              height: "100%",
              background: `linear-gradient(135deg, ${primaryColor} 0%, #2B1D21 100%)`,
            }}
          />
        )}

        <div className={styles.heroScrim}>
          {showHeroBadge && heroBadge.trim() && (
            <span className={styles.heroPill}>{heroBadge}</span>
          )}
          <h2 className={styles.heroHeadline}>{heroHeadline}</h2>
        </div>

        {slides.length > 1 && (
          <>
            <button
              type="button"
              className={`${styles.sliderArrow} ${styles.sliderArrowPrev}`}
              aria-label="Anterior"
              onClick={() =>
                setSlideIdx((prev) => (prev - 1 + slides.length) % slides.length)
              }
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              className={`${styles.sliderArrow} ${styles.sliderArrowNext}`}
              aria-label="Siguiente"
              onClick={() => setSlideIdx((prev) => (prev + 1) % slides.length)}
            >
              <ChevronRight size={18} />
            </button>
          </>
        )}
      </div>

      {slides.length > 1 && (
        <div className={styles.dotsRow}>
          {slides.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              aria-label={`Ir al slide ${idx + 1}`}
              className={`${styles.dot} ${idx === safeSlideIdx ? styles.dotActive : ""}`}
              onClick={() => setSlideIdx(idx)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

interface BoutiqueCategoryCardButtonProps {
  tenantKey: string;
  categoryId: string;
  className?: string;
  children: React.ReactNode;
}

export function BoutiqueCategoryCardButton({
  tenantKey,
  categoryId,
  className,
  children,
}: BoutiqueCategoryCardButtonProps) {
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        setCatalogCategory(tenantKey, categoryId, "all");
        document.getElementById("bm-products")?.scrollIntoView({ behavior: "smooth" });
      }}
    >
      {children}
    </button>
  );
}

interface BoutiqueProductsHeadingProps {
  tenantKey: string;
  categories: Array<{ id: string; name: string }>;
}

export function BoutiqueProductsHeading({
  tenantKey,
  categories,
}: BoutiqueProductsHeadingProps) {
  const { selectedCategoryId, appliedSearchQuery } = useCatalogFilterStore(tenantKey);
  const activeCategoryObj =
    selectedCategoryId !== "all"
      ? categories.find((c) => c.id === selectedCategoryId)
      : undefined;

  return (
    <div className={styles.productsHeader}>
      <h3 className={styles.productsTitle}>
        {appliedSearchQuery
          ? `Resultados: "${appliedSearchQuery}"`
          : activeCategoryObj
          ? activeCategoryObj.name
          : "Todos los artículos"}
      </h3>
      {(selectedCategoryId !== "all" || appliedSearchQuery) && (
        <button
          type="button"
          className={styles.clearFilterBtn}
          onClick={() => {
            setCatalogCategory(tenantKey, "all", "all");
            setCatalogSearchResults(tenantKey, null, "");
          }}
        >
          Ver todas
        </button>
      )}
    </div>
  );
}
