"use client";

import React, { useEffect, useMemo, useState } from "react";
import { LayoutGrid, SlidersHorizontal, X } from "lucide-react";
import type { LumaCatalogCategory, LumaCatalogItem, LumaTenantContext } from "../../contracts";
import { LumaSearchBar } from "../../shared/LumaSearchBar";
import type { ModernMarketConfig } from "../utils/config";
import {
  filterAndSortMarketItems,
  getCategoryItemCount,
  type MarketPriceRange,
  type MarketSortBy,
} from "../utils/market-mapping";
import { ModernProductCard } from "./ModernProductCard";
import styles from "./ModernMarketTemplate.module.css";

interface ModernMarketBrowserProps {
  tenant: LumaTenantContext;
  categories: LumaCatalogCategory[];
  orderedItems: LumaCatalogItem[];
  config: ModernMarketConfig;
  isPreview?: boolean;
}

const PRICE_RANGE_OPTIONS: Array<{ value: MarketPriceRange; label: string }> = [
  { value: "all", label: "Todos" },
  { value: "under-50", label: "Hasta $50.000" },
  { value: "50-150", label: "$50.000 – $150.000" },
  { value: "over-150", label: "+$150.000" },
];

export function ModernMarketBrowser({
  tenant,
  categories,
  orderedItems,
  config,
  isPreview = false,
}: ModernMarketBrowserProps) {
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");
  const [selectedSubcategoryId, setSelectedSubcategoryId] = useState<string>("all");
  const [searchItemIds, setSearchItemIds] = useState<string[] | null>(null);
  const [appliedSearchQuery, setAppliedSearchQuery] = useState<string>("");
  const [priceRange, setPriceRange] = useState<MarketPriceRange>("all");
  const [onlyAvailable, setOnlyAvailable] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<MarketSortBy>("featured");
  const [filtersOpen, setFiltersOpen] = useState<boolean>(false);

  const activeAdvancedCount =
    (priceRange !== "all" ? 1 : 0) +
    (onlyAvailable ? 1 : 0) +
    (sortBy !== "featured" ? 1 : 0);

  useEffect(() => {
    if (isPreview || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const cat = params.get("cat");
    const sub = params.get("sub");
    if (!cat || !categories.some((c) => c.id === cat)) return;
    const matchedCat = categories.find((c) => c.id === cat);
    const validSub =
      sub && matchedCat?.subcategories?.some((s) => s.id === sub) ? sub : "all";

    const raf = window.requestAnimationFrame(() => {
      setSelectedCategoryId(cat);
      setSelectedSubcategoryId(validSub);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [categories, isPreview]);

  const singleRoot = categories.length === 1 ? categories[0] : undefined;
  const activeRoot =
    selectedCategoryId !== "all"
      ? categories.find((c) => c.id === selectedCategoryId)
      : singleRoot;
  const subcategories = activeRoot?.subcategories ?? [];

  const filteredItems = useMemo(() => {
    const base = filterAndSortMarketItems(orderedItems, {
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

  const hasActiveFilter =
    selectedCategoryId !== "all" ||
    selectedSubcategoryId !== "all" ||
    appliedSearchQuery.trim().length > 0 ||
    priceRange !== "all" ||
    onlyAvailable ||
    sortBy !== "featured";

  const clearAllFilters = () => {
    setSelectedCategoryId("all");
    setSelectedSubcategoryId("all");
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

  return (
    <section className={styles.catalogSection} aria-label="Catálogo de productos">
      {config.showCategoryStrip && categories.length > 1 && (
        <div className={styles.categoryStrip} role="navigation" aria-label="Categorías destacadas">
          {categories.map((cat) => {
            const active = selectedCategoryId === cat.id;
            const count = getCategoryItemCount(cat);
            return (
              <button
                key={cat.id}
                type="button"
                className={`${styles.stripCard} ${active ? styles.stripCardActive : ""}`}
                onClick={() => {
                  setSelectedCategoryId(active ? "all" : cat.id);
                  setSelectedSubcategoryId("all");
                }}
              >
                <div className={styles.stripMedia}>
                  {cat.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={cat.imageUrl} alt={cat.name} className={styles.stripImg} />
                  ) : (
                    <span className={styles.stripFallback} aria-hidden="true">
                      <LayoutGrid size={18} strokeWidth={1.5} />
                    </span>
                  )}
                </div>
                <div className={styles.stripMeta}>
                  <span className={styles.stripName}>{cat.name}</span>
                  <span className={styles.stripCount}>{count} artículos</span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      <div className={styles.controlsBar}>
        <div className={styles.searchWrap}>
          <LumaSearchBar
            tenantSlug={tenant.slug}
            categories={categories}
            primaryColor={config.accentColor}
            placeholder="Buscar productos, referencias o categorías..."
            selectedCategoryId={selectedCategoryId === "all" ? null : selectedCategoryId}
            selectedSubcategoryId={selectedSubcategoryId === "all" ? null : selectedSubcategoryId}
            isPreview={isPreview}
            debounceMs={1000}
            searchMode="local"
            onSelectCategory={(catId, subId) => {
              setSelectedCategoryId(catId || "all");
              setSelectedSubcategoryId(subId || "all");
            }}
            onApplySearchResults={(ids, q) => {
              setSearchItemIds(ids);
              setAppliedSearchQuery(q);
            }}
          />
        </div>

        <button
          type="button"
          className={`${styles.filterToggleBtn} ${
            filtersOpen || activeAdvancedCount > 0 ? styles.filterToggleBtnActive : ""
          }`}
          onClick={() => setFiltersOpen((v) => !v)}
          aria-expanded={filtersOpen}
        >
          <SlidersHorizontal size={16} strokeWidth={1.5} aria-hidden="true" />
          <span>Filtrar y ordenar</span>
          {activeAdvancedCount > 0 && (
            <span className={styles.filterBadge}>{activeAdvancedCount}</span>
          )}
        </button>
      </div>

      {filtersOpen && (
        <div className={styles.advancedPanel}>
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

          <div className={styles.advancedGroup}>
            <label htmlFor="mm-sort-select" className={styles.advancedLabel}>
              Ordenar por
            </label>
            <select
              id="mm-sort-select"
              className={styles.sortSelect}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as MarketSortBy)}
            >
              <option value="featured">Destacados</option>
              <option value="price-asc">Menor precio</option>
              <option value="price-desc">Mayor precio</option>
              <option value="discount">Ofertas</option>
            </select>
          </div>
        </div>
      )}

      {categories.length > 1 && (
        <div className={styles.categoryBar} role="tablist" aria-label="Categorías">
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategoryId === "all"}
            className={`${styles.catPill} ${
              selectedCategoryId === "all" ? styles.catPillActive : ""
            }`}
            onClick={() => {
              setSelectedCategoryId("all");
              setSelectedSubcategoryId("all");
            }}
          >
            Todo ({orderedItems.length})
          </button>
          {categories.map((cat) => {
            const active = selectedCategoryId === cat.id;
            const count = getCategoryItemCount(cat);
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`${styles.catPill} ${active ? styles.catPillActive : ""}`}
                onClick={() => {
                  setSelectedCategoryId(cat.id);
                  setSelectedSubcategoryId("all");
                }}
              >
                {cat.name} ({count})
              </button>
            );
          })}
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
            onClick={() => setSelectedSubcategoryId("all")}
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
                onClick={() => setSelectedSubcategoryId(sub.id)}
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
            {filteredItems.length}{" "}
            {filteredItems.length === 1 ? "resultado" : "resultados"}
          </span>
          <button type="button" className={styles.clearFiltersBtn} onClick={clearAllFilters}>
            <X size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Limpiar filtros</span>
          </button>
        </div>
      )}

      {filteredItems.length === 0 ? (
        <div className={styles.emptyBox}>
          <LayoutGrid size={28} strokeWidth={1.5} aria-hidden="true" />
          <p className={styles.emptyBoxTitle}>No hay productos que coincidan</p>
          <p className={styles.emptyBoxDesc}>
            Cambia los filtros o limpia la búsqueda para explorar todo el catálogo.
          </p>
          <button type="button" className={styles.emptyResetBtn} onClick={clearAllFilters}>
            Mostrar todo el catálogo
          </button>
        </div>
      ) : (
        <div className={gridClass}>
          {filteredItems.map((item) => (
            <ModernProductCard
              key={item.id}
              tenantId={tenant.id}
              tenantSlug={tenant.slug}
              item={item}
              imageRatio={config.imageRatio}
              isPreview={isPreview}
            />
          ))}
        </div>
      )}
    </section>
  );
}
