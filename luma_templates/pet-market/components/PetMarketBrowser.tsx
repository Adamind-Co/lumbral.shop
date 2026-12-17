"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { LayoutGrid, PackageOpen, SlidersHorizontal, X } from "lucide-react";
import type { MotionLevel } from "@/lib/types/landing";
import type { LumaCatalogCategory, LumaCatalogItem, LumaTenantContext } from "../../contracts";
import { LumaSearchBar } from "../../shared/LumaSearchBar";
import type { PetTemplateConfig } from "../utils/config";
import {
  filterAndSortPetItems,
  getCategoryItemCount,
  type PetPriceRange,
  type PetSortBy,
} from "../utils/pet-mapping";
import { PetProductCard } from "./PetProductCard";
import styles from "./PetMarketTemplate.module.css";

gsap.registerPlugin(useGSAP);

interface PetMarketBrowserProps {
  tenant: LumaTenantContext;
  categories: LumaCatalogCategory[];
  orderedItems: LumaCatalogItem[];
  config: PetTemplateConfig;
  motionLevel?: MotionLevel;
  selectedCategoryId?: string;
  selectedSubcategoryId?: string;
  onSelectCategory?: (categoryId: string, subcategoryId: string) => void;
  isPreview?: boolean;
}

const PRICE_RANGE_OPTIONS: Array<{ value: PetPriceRange; label: string }> = [
  { value: "all", label: "Todos" },
  { value: "under-50", label: "Hasta $50.000" },
  { value: "50-120", label: "$50.000 – $120.000" },
  { value: "over-120", label: "+$120.000" },
];

export function PetMarketBrowser({
  tenant,
  categories,
  orderedItems,
  config,
  motionLevel = "subtle",
  selectedCategoryId: controlledCategoryId,
  selectedSubcategoryId: controlledSubcategoryId,
  onSelectCategory,
  isPreview = false,
}: PetMarketBrowserProps) {
  const [internalCategoryId, setInternalCategoryId] = useState<string>("all");
  const [internalSubcategoryId, setInternalSubcategoryId] = useState<string>("all");
  const [searchItemIds, setSearchItemIds] = useState<string[] | null>(null);
  const [appliedSearchQuery, setAppliedSearchQuery] = useState<string>("");
  const [priceRange, setPriceRange] = useState<PetPriceRange>("all");
  const [onlyAvailable, setOnlyAvailable] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<PetSortBy>("featured");
  const [filtersOpen, setFiltersOpen] = useState<boolean>(false);

  const browserRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const advancedPanelRef = useRef<HTMLDivElement>(null);

  const selectedCategoryId = controlledCategoryId ?? internalCategoryId;
  const selectedSubcategoryId = controlledSubcategoryId ?? internalSubcategoryId;

  const setCategorySelection = (catId: string, subId: string) => {
    if (onSelectCategory) {
      onSelectCategory(catId, subId);
    } else {
      setInternalCategoryId(catId);
      setInternalSubcategoryId(subId);
    }
  };

  const activeAdvancedCount =
    (priceRange !== "all" ? 1 : 0) +
    (onlyAvailable ? 1 : 0) +
    (sortBy !== "featured" ? 1 : 0);

  useEffect(() => {
    if (onSelectCategory || isPreview || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const cat = params.get("cat");
    const sub = params.get("sub");
    if (!cat || !categories.some((c) => c.id === cat)) return;
    const matchedCat = categories.find((c) => c.id === cat);
    const validSub =
      sub && matchedCat?.subcategories?.some((s) => s.id === sub) ? sub : "all";

    const raf = window.requestAnimationFrame(() => {
      setInternalCategoryId(cat);
      setInternalSubcategoryId(validSub);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [categories, isPreview, onSelectCategory]);

  const nonEmptyCategories = useMemo(
    () => categories.filter((c) => getCategoryItemCount(c) > 0),
    [categories]
  );

  const singleRoot = nonEmptyCategories.length === 1 ? nonEmptyCategories[0] : undefined;
  const activeRoot =
    selectedCategoryId !== "all"
      ? nonEmptyCategories.find((c) => c.id === selectedCategoryId)
      : singleRoot;
  const subcategories = (activeRoot?.subcategories ?? []).filter((s) => s.items.length > 0);

  const filteredItems = useMemo(() => {
    const base = filterAndSortPetItems(orderedItems, {
      categoryId: selectedCategoryId,
      subcategoryId: selectedSubcategoryId,
      priceRange,
      onlyAvailable,
      sortBy,
    });
    if (!searchItemIds) return base;
    const allowed = new Set(searchItemIds);
    return base.filter((item) => allowed.has(item.id));
  }, [
    orderedItems,
    selectedCategoryId,
    selectedSubcategoryId,
    priceRange,
    onlyAvailable,
    sortBy,
    searchItemIds,
  ]);

  useGSAP(
    () => {
      if (motionLevel === "none" || typeof window.matchMedia !== "function") return;
      const cards = gridRef.current ? Array.from(gridRef.current.children) : [];
      if (cards.length === 0) return;

      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          cards,
          { y: 12, autoAlpha: 0 },
          {
            y: 0,
            autoAlpha: 1,
            duration: 0.28,
            stagger: 0.035,
            ease: "power2.out",
            clearProps: "transform,opacity,visibility",
          }
        );
      });
      return () => mm.revert();
    },
    {
      scope: browserRef,
      dependencies: [
        motionLevel,
        selectedCategoryId,
        selectedSubcategoryId,
        priceRange,
        onlyAvailable,
        sortBy,
        appliedSearchQuery,
      ],
      revertOnUpdate: true,
    }
  );

  useGSAP(
    () => {
      if (
        !filtersOpen ||
        !advancedPanelRef.current ||
        motionLevel === "none" ||
        typeof window.matchMedia !== "function"
      ) {
        return;
      }
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          advancedPanelRef.current,
          { y: -8, autoAlpha: 0 },
          {
            y: 0,
            autoAlpha: 1,
            duration: 0.2,
            ease: "power2.out",
            clearProps: "transform,opacity,visibility",
          }
        );
      });
      return () => mm.revert();
    },
    { scope: browserRef, dependencies: [filtersOpen, motionLevel], revertOnUpdate: true }
  );

  const hasActiveFilter =
    selectedCategoryId !== "all" ||
    selectedSubcategoryId !== "all" ||
    appliedSearchQuery.trim().length > 0 ||
    priceRange !== "all" ||
    onlyAvailable ||
    sortBy !== "featured";

  const clearAllFilters = () => {
    setCategorySelection("all", "all");
    setSearchItemIds(null);
    setAppliedSearchQuery("");
    setPriceRange("all");
    setOnlyAvailable(false);
    setSortBy("featured");
  };

  const gridClass =
    config.desktopColumns === 3
      ? `${styles.grid} ${styles.gridCols3}`
      : `${styles.grid} ${styles.gridCols4}`;

  const activeCategoryName =
    selectedCategoryId !== "all"
      ? nonEmptyCategories.find((c) => c.id === selectedCategoryId)?.name
      : null;

  return (
    <div ref={browserRef} className={styles.catalogSection}>
      <div className={styles.catalogHeader}>
        <div className={styles.catalogHeaderText}>
          <h2 className={styles.sectionHeading}>
            {activeCategoryName ? activeCategoryName : "Explora nuestro catálogo"}
          </h2>
          <p className={styles.sectionSubheading}>
            Precios claros, selección rápida y atención directa para tu pedido.
          </p>
        </div>
        <span className={styles.catalogCountBadge}>
          {filteredItems.length} {filteredItems.length === 1 ? "producto" : "productos"}
        </span>
      </div>

      {config.showCategoryStrip && nonEmptyCategories.length >= 1 && (
        <div className={styles.categoryStrip} role="navigation" aria-label="Accesos por categoría">
          <a
            href="#pt-catalog-main"
            className={`${styles.stripCard} ${
              selectedCategoryId === "all" ? styles.stripCardActive : ""
            }`}
            aria-current={selectedCategoryId === "all" ? "page" : undefined}
            onClick={(e) => {
              e.preventDefault();
              setCategorySelection("all", "all");
            }}
          >
            <div className={styles.stripMedia}>
              <span className={styles.stripFallback} aria-hidden="true">
                <LayoutGrid size={20} strokeWidth={1.85} />
              </span>
            </div>
            <div className={styles.stripMeta}>
              <span className={styles.stripName}>Todo el catálogo</span>
              <span className={styles.stripCount}>
                {orderedItems.length} {orderedItems.length === 1 ? "producto" : "productos"}
              </span>
            </div>
          </a>

          {nonEmptyCategories.map((cat) => {
            const active = selectedCategoryId === cat.id;
            const count = getCategoryItemCount(cat);
            return (
              <a
                key={cat.id}
                href="#pt-catalog-main"
                className={`${styles.stripCard} ${active ? styles.stripCardActive : ""}`}
                aria-current={active ? "page" : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  setCategorySelection(active ? "all" : cat.id, "all");
                }}
              >
                <div className={styles.stripMedia}>
                  {cat.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={cat.imageUrl}
                      alt={cat.name}
                      width={56}
                      height={56}
                      loading="lazy"
                      decoding="async"
                      className={styles.stripImg}
                    />
                  ) : (
                    <span className={styles.stripFallback} aria-hidden="true">
                      {cat.name.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>
                <div className={styles.stripMeta}>
                  <span className={styles.stripName}>{cat.name}</span>
                  <span className={styles.stripCount}>
                    {count} {count === 1 ? "producto" : "productos"}
                  </span>
                </div>
              </a>
            );
          })}
        </div>
      )}

      <div className={styles.controlsBar}>
        <div className={styles.searchWrap}>
          <LumaSearchBar
            tenantSlug={tenant.slug}
            categories={nonEmptyCategories}
            primaryColor={config.palette.accent}
            placeholder={`Buscar producto, categoría o marca en ${tenant.name}...`}
            selectedCategoryId={selectedCategoryId === "all" ? null : selectedCategoryId}
            selectedSubcategoryId={selectedSubcategoryId === "all" ? null : selectedSubcategoryId}
            isPreview={isPreview}
            debounceMs={180}
            searchMode="local"
            onSelectCategory={(catId, subId) => {
              setCategorySelection(catId || "all", subId || "all");
            }}
            onApplySearchResults={(ids, q) => {
              setSearchItemIds(ids);
              setAppliedSearchQuery(q);
            }}
          />
        </div>

        <div className={styles.controlsActions}>
          <div className={styles.inlineSortWrap}>
            <label htmlFor="pt-sort-inline" className={styles.inlineSortLabel}>
              Ordenar:
            </label>
            <select
              id="pt-sort-inline"
              className={styles.sortSelect}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as PetSortBy)}
            >
              <option value="featured">Destacados</option>
              <option value="price-asc">Menor precio</option>
              <option value="price-desc">Mayor precio</option>
              <option value="discount">Ofertas primero</option>
            </select>
          </div>

          <button
            type="button"
            className={`${styles.filterToggleBtn} ${
              filtersOpen || activeAdvancedCount > 0 ? styles.filterToggleBtnActive : ""
            }`}
            onClick={() => setFiltersOpen((v) => !v)}
            aria-expanded={filtersOpen}
          >
            <SlidersHorizontal size={17} strokeWidth={1.85} aria-hidden="true" />
            <span>Filtrar catálogo</span>
            {activeAdvancedCount > 0 && (
              <span className={styles.filterBadge}>{activeAdvancedCount}</span>
            )}
          </button>
        </div>
      </div>

      {filtersOpen && (
        <div ref={advancedPanelRef} className={styles.advancedPanel}>
          <div className={styles.advancedGroup}>
            <span className={styles.advancedLabel}>Rango de precio</span>
            <div className={styles.pillRow}>
              {PRICE_RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`${styles.filterPill} ${
                    priceRange === opt.value ? styles.filterPillActive : ""
                  }`}
                  onClick={() => setPriceRange(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.advancedGroup}>
            <span className={styles.advancedLabel}>Disponibilidad</span>
            <button
              type="button"
              className={`${styles.filterPill} ${
                onlyAvailable ? styles.filterPillActive : ""
              }`}
              onClick={() => setOnlyAvailable((v) => !v)}
            >
              Solo disponibles
            </button>
          </div>

          <div className={`${styles.advancedGroup} ${styles.mobileSortGroup}`}>
            <label htmlFor="pt-sort-select" className={styles.advancedLabel}>
              Ordenar por
            </label>
            <select
              id="pt-sort-select"
              className={styles.sortSelect}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as PetSortBy)}
            >
              <option value="featured">Destacados</option>
              <option value="price-asc">Menor precio</option>
              <option value="price-desc">Mayor precio</option>
              <option value="discount">Ofertas primero</option>
            </select>
          </div>
        </div>
      )}

      {subcategories.length > 0 && (
        <div className={styles.subcatBar} role="tablist" aria-label="Subcategorías">
          <button
            type="button"
            role="tab"
            aria-selected={selectedSubcategoryId === "all"}
            className={`${styles.subcatPill} ${
              selectedSubcategoryId === "all" ? styles.subcatPillActive : ""
            }`}
            onClick={() => setCategorySelection(selectedCategoryId, "all")}
          >
            Todo en {activeRoot?.name}
          </button>
          {subcategories.map((sub) => {
            const active = selectedSubcategoryId === sub.id;
            return (
              <button
                key={sub.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`${styles.subcatPill} ${active ? styles.subcatPillActive : ""}`}
                onClick={() =>
                  setCategorySelection(
                    selectedCategoryId === "all" && singleRoot ? singleRoot.id : selectedCategoryId,
                    sub.id
                  )
                }
              >
                {sub.name}
              </button>
            );
          })}
        </div>
      )}

      {hasActiveFilter && (
        <div className={styles.resultsMeta}>
          <span>
            Mostrando {filteredItems.length}{" "}
            {filteredItems.length === 1 ? "producto" : "productos"}
            {appliedSearchQuery.trim() ? ` para “${appliedSearchQuery.trim()}”` : ""}
          </span>
          <button type="button" className={styles.clearFiltersBtn} onClick={clearAllFilters}>
            <X size={15} strokeWidth={2} aria-hidden="true" />
            <span>Limpiar filtros</span>
          </button>
        </div>
      )}

      {filteredItems.length === 0 ? (
        <div className={styles.emptyBox}>
          <PackageOpen size={32} strokeWidth={1.6} aria-hidden="true" />
          <h3 className={styles.emptyBoxTitle}>No encontramos productos con esos filtros</h3>
          <p className={styles.emptyBoxDesc}>
            Restablece los filtros activos para volver a ver todo nuestro catálogo disponible.
          </p>
          <button type="button" className={styles.emptyResetBtn} onClick={clearAllFilters}>
            Ver todos los productos
          </button>
        </div>
      ) : (
        <div ref={gridRef} className={gridClass}>
          {filteredItems.map((item, idx) => (
            <PetProductCard
              key={item.id}
              tenantId={tenant.id}
              tenantSlug={tenant.slug}
              item={item}
              priority={idx < 4}
              isPreview={isPreview}
            />
          ))}
        </div>
      )}
    </div>
  );
}
