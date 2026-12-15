"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Flower2, MessageCircle, Search, SlidersHorizontal, X } from "lucide-react";
import type { LumaCatalogCategory, LumaCatalogItem, LumaTenantContext } from "../../contracts";
import type { FloralTemplateConfig } from "../utils/config";
import {
  filterAndSortFloralItems,
  getCategoryItemCount,
  getCategoryItemsUnique,
  type FloralPriceRange,
  type FloralSortBy,
} from "../utils/floral-mapping";
import { FloralEmptyState } from "./FloralEmptyState";
import { FloralProductCard } from "./FloralProductCard";
import { FloralPromoBand } from "./FloralPromoBand";
import styles from "./FloralCatalogTemplate.module.css";

interface FloralCatalogBrowserProps {
  tenant: LumaTenantContext;
  categories: LumaCatalogCategory[];
  orderedItems: LumaCatalogItem[];
  config: FloralTemplateConfig;
  isPreview?: boolean;
}

const PRICE_RANGE_OPTIONS: Array<{ value: FloralPriceRange; label: string }> = [
  { value: "all", label: "Todos" },
  { value: "under-80", label: "Hasta $80.000" },
  { value: "80-150", label: "$80.000 – $150.000" },
  { value: "over-150", label: "+$150.000" },
];

export function FloralCatalogBrowser({
  tenant,
  categories,
  orderedItems,
  config,
  isPreview = false,
}: FloralCatalogBrowserProps) {
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");
  const [selectedSubcategoryId, setSelectedSubcategoryId] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [priceRange, setPriceRange] = useState<FloralPriceRange>("all");
  const [sortBy, setSortBy] = useState<FloralSortBy>("featured");
  const [filtersOpen, setFiltersOpen] = useState<boolean>(false);

  const activeAdvancedCount =
    (priceRange !== "all" ? 1 : 0) + (sortBy !== "featured" ? 1 : 0);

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

  const filteredItems = useMemo(
    () =>
      filterAndSortFloralItems(orderedItems, {
        categoryId: selectedCategoryId,
        subcategoryId: selectedSubcategoryId,
        searchQuery,
        priceRange,
        sortBy,
      }),
    [orderedItems, selectedCategoryId, selectedSubcategoryId, searchQuery, priceRange, sortBy]
  );

  const hasActiveFilter =
    selectedCategoryId !== "all" ||
    selectedSubcategoryId !== "all" ||
    searchQuery.trim().length > 0 ||
    priceRange !== "all" ||
    sortBy !== "featured";

  const isCuratedView =
    config.groupByOccasion && !hasActiveFilter && categories.length > 0;

  const highlightedItems = useMemo(
    () => orderedItems.filter((item) => item.isHighlighted).slice(0, 4),
    [orderedItems]
  );

  const occasionSections = useMemo(
    () =>
      categories
        .map((cat) => ({
          id: cat.id,
          name: cat.name,
          items: getCategoryItemsUnique(cat),
        }))
        .filter((sec) => sec.items.length > 0),
    [categories]
  );

  const clearAllFilters = () => {
    setSelectedCategoryId("all");
    setSelectedSubcategoryId("all");
    setSearchQuery("");
    setPriceRange("all");
    setSortBy("featured");
  };

  const colsPerRow = config.desktopColumns === "3" ? 3 : 4;
  const itemsPerTwoRows = colsPerRow * 2;

  if (isPreview && categories.length === 0) {
    return (
      <div className={styles.grid} data-cols={config.desktopColumns}>
        {[
          { name: "Ramo de temporada", desc: "Flores frescas del día", price: "$ 95.000", note: "Agregar" },
          { name: "Caja floral mediana", desc: "Rosas y eucalipto", price: "Desde $ 125.000", note: "Elegir tamaño" },
          { name: "Orquídea en cerámica", desc: "Planta de interior", price: "$ 110.000", note: "Agregar" },
          { name: "Girasoles al natural", desc: "Tallo largo", price: "$ 78.000", note: "Agregar" },
        ].map((sample, idx) => (
          <article key={idx} className={styles.card}>
            <div
              className={`${styles.cardMedia} ${
                config.imageRatio === "1:1"
                  ? styles.cardMediaSquare
                  : styles.cardMediaPortrait
              }`}
            >
              <div className={styles.cardMediaFallback} aria-hidden="true">
                <span>{sample.name.slice(0, 2).toUpperCase()}</span>
              </div>
            </div>
            <div className={styles.cardBody}>
              <div className={styles.cardTextGroup}>
                <h3 className={styles.cardTitle}>{sample.name}</h3>
                <p className={styles.cardSubtitle}>{sample.desc}</p>
              </div>
              <div className={styles.cardFooter}>
                <span className={styles.cardPrice}>{sample.price}</span>
                <span className={styles.cardActionBtnPreview}>{sample.note}</span>
              </div>
            </div>
          </article>
        ))}
      </div>
    );
  }

  if (orderedItems.length === 0) {
    return <FloralEmptyState />;
  }

  const renderGridChunks = (items: LumaCatalogItem[], allowPromoBands: boolean) => {
    if (!allowPromoBands || !config.showPromoBand || items.length <= itemsPerTwoRows) {
      return (
        <div className={styles.grid} data-cols={config.desktopColumns}>
          {items.map((item) => (
            <FloralProductCard
              key={item.id}
              tenantId={tenant.id}
              tenantSlug={tenant.slug}
              item={item}
              imageRatio={config.imageRatio}
              isPreview={isPreview}
            />
          ))}
        </div>
      );
    }

    const chunks: LumaCatalogItem[][] = [];
    for (let i = 0; i < items.length; i += itemsPerTwoRows) {
      chunks.push(items.slice(i, i + itemsPerTwoRows));
    }

    return chunks.map((chunk, chunkIdx) => (
      <React.Fragment key={chunkIdx}>
        <div className={styles.grid} data-cols={config.desktopColumns}>
          {chunk.map((item) => (
            <FloralProductCard
              key={item.id}
              tenantId={tenant.id}
              tenantSlug={tenant.slug}
              item={item}
              imageRatio={config.imageRatio}
              isPreview={isPreview}
            />
          ))}
        </div>
        {chunkIdx < chunks.length - 1 && (
          <FloralPromoBand
            text={config.promoBandText}
            whatsappUrl={tenant.whatsappUrl}
            isPreview={isPreview}
          />
        )}
      </React.Fragment>
    ));
  };

  return (
    <>
      {/* Sticky Filter & Search Control Bar */}
      <div className={styles.stickyControls}>
        {(categories.length > 1 || subcategories.length > 0) && (
          <div className={styles.chipsStack}>
            {categories.length > 1 && (
              <div className={styles.chipsRow} role="tablist" aria-label="Filtrar por ocasión">
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedCategoryId === "all"}
                  className={`${styles.filterChip} ${
                    selectedCategoryId === "all" ? styles.filterChipActive : ""
                  }`}
                  onClick={() => {
                    setSelectedCategoryId("all");
                    setSelectedSubcategoryId("all");
                  }}
                >
                  <span>Todas</span>
                  <span className={styles.chipCount}>{orderedItems.length}</span>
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
                      className={`${styles.filterChip} ${
                        active ? styles.filterChipActive : ""
                      }`}
                      onClick={() => {
                        setSelectedCategoryId(cat.id);
                        setSelectedSubcategoryId("all");
                      }}
                    >
                      <span>{cat.name}</span>
                      <span className={styles.chipCount}>{count}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {subcategories.length > 0 && (
              <div
                className={styles.chipsRow}
                role="tablist"
                aria-label="Filtrar por tipo"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedSubcategoryId === "all"}
                  className={`${styles.subChip} ${
                    selectedSubcategoryId === "all" ? styles.subChipActive : ""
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
                      className={`${styles.subChip} ${
                        active ? styles.subChipActive : ""
                      }`}
                      onClick={() => setSelectedSubcategoryId(sub.id)}
                    >
                      <span>{sub.name}</span>
                      <span className={styles.chipCount}>{sub.items.length}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <div className={styles.toolbarRow}>
          <div className={styles.searchField}>
            <Search size={15} strokeWidth={1.5} aria-hidden="true" className={styles.searchIcon} />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Buscar en ${tenant.name}...`}
              aria-label="Buscar arreglos"
              className={styles.searchInput}
            />
            {searchQuery && (
              <button
                type="button"
                className={styles.searchClearBtn}
                onClick={() => setSearchQuery("")}
                aria-label="Limpiar búsqueda"
              >
                <X size={14} strokeWidth={1.75} aria-hidden="true" />
              </button>
            )}
          </div>

          <button
            type="button"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((prev) => !prev)}
            className={`${styles.filterToggleBtn} ${
              filtersOpen || activeAdvancedCount > 0 ? styles.filterToggleBtnActive : ""
            }`}
          >
            <SlidersHorizontal size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Filtrar</span>
            {activeAdvancedCount > 0 && (
              <span className={styles.filterBadgeCount}>{activeAdvancedCount}</span>
            )}
          </button>
        </div>

        {filtersOpen && (
          <div className={styles.filtersDrawerPanel}>
            <div className={styles.filterGroup}>
              <span className={styles.filterGroupLabel}>Precio</span>
              <div className={styles.pricePills} role="group" aria-label="Rango de precio">
                {PRICE_RANGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={priceRange === opt.value}
                    onClick={() => setPriceRange(opt.value)}
                    className={`${styles.pricePill} ${
                      priceRange === opt.value ? styles.pricePillActive : ""
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className={styles.filterGroup}>
              <label htmlFor="fl-sort-select" className={styles.filterGroupLabel}>
                Orden
              </label>
              <select
                id="fl-sort-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as FloralSortBy)}
                aria-label="Ordenar arreglos"
                className={styles.sortSelect}
              >
                <option value="featured">Destacados</option>
                <option value="price-asc">Menor precio</option>
                <option value="price-desc">Mayor precio</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Catalog Content: Curated Sections vs Filtered Flat Grid */}
      {isCuratedView ? (
        <div className={styles.sectionsStack}>
          {highlightedItems.length > 0 && (
            <section className={styles.catalogSection} aria-labelledby="fl-sec-featured">
              <div className={styles.sectionHeader}>
                <h2 id="fl-sec-featured" className={styles.sectionTitle}>
                  Destacados
                </h2>
                <span className={styles.sectionCount}>{highlightedItems.length}</span>
              </div>
              <div className={styles.grid} data-cols={config.desktopColumns}>
                {highlightedItems.map((item) => (
                  <FloralProductCard
                    key={`feat-${item.id}`}
                    tenantId={tenant.id}
                    tenantSlug={tenant.slug}
                    item={item}
                    imageRatio={config.imageRatio}
                    isPreview={isPreview}
                  />
                ))}
              </div>
            </section>
          )}

          {occasionSections.map((section, idx) => (
            <React.Fragment key={section.id}>
              <section
                className={styles.catalogSection}
                aria-labelledby={`fl-sec-${section.id}`}
              >
                <div className={styles.sectionHeader}>
                  <h2 id={`fl-sec-${section.id}`} className={styles.sectionTitle}>
                    {section.name}
                  </h2>
                  <span className={styles.sectionCount}>{section.items.length}</span>
                </div>
                {renderGridChunks(section.items, false)}
              </section>

              {config.showPromoBand &&
                (idx + 1) % 2 === 0 &&
                idx < occasionSections.length - 1 && (
                  <FloralPromoBand
                    text={config.promoBandText}
                    whatsappUrl={tenant.whatsappUrl}
                    isPreview={isPreview}
                  />
                )}
            </React.Fragment>
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className={styles.emptyState}>
          <Flower2 size={24} strokeWidth={1.5} aria-hidden="true" className={styles.emptyIcon} />
          <p className={styles.emptyTitle}>No encontramos arreglos con esos filtros</p>
          <p className={styles.emptyDesc}>
            Prueba limpiando la búsqueda o cuéntanos qué buscas para armarlo a tu medida.
          </p>
          <div className={styles.emptyActions}>
            <button type="button" className={styles.emptyResetBtn} onClick={clearAllFilters}>
              Limpiar filtros
            </button>
            {tenant.whatsappUrl && !isPreview && (
              <a
                href={tenant.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.emptyWhatsappBtn}
              >
                <MessageCircle size={15} strokeWidth={1.5} aria-hidden="true" />
                <span>Preguntar por WhatsApp</span>
              </a>
            )}
          </div>
        </div>
      ) : (
        <div className={styles.sectionsStack}>
          {renderGridChunks(filteredItems, true)}
        </div>
      )}
    </>
  );
}
