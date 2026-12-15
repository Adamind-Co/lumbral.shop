"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { MessageCircle, PackageOpen, SlidersHorizontal, Sparkles, X } from "lucide-react";
import type { LumaCatalogCategory, LumaCatalogItem, LumaTenantContext } from "../../contracts";
import { LumaSearchBar } from "../../shared/LumaSearchBar";
import type { BakeryTemplateConfig } from "../utils/config";
import {
  filterAndSortBakeryItems,
  getCategoryItemCount,
  type BakeryPriceRange,
  type BakerySortBy,
} from "../utils/bakery-mapping";
import { BakeryProductCard } from "./BakeryProductCard";
import styles from "./BakeryCatalogTemplate.module.css";

interface BakeryCatalogBrowserProps {
  tenant: LumaTenantContext;
  categories: LumaCatalogCategory[];
  orderedItems: LumaCatalogItem[];
  config: BakeryTemplateConfig;
  isPreview?: boolean;
}

type DeliveryDayFilter = "all" | "today" | "scheduled";

const PRICE_RANGE_OPTIONS: Array<{ value: BakeryPriceRange; label: string }> = [
  { value: "all", label: "Todos" },
  { value: "under-60", label: "Hasta $60.000" },
  { value: "60-120", label: "$60.000 – $120.000" },
  { value: "over-120", label: "+$120.000" },
];

export function BakeryCatalogBrowser({
  tenant,
  categories,
  orderedItems,
  config,
  isPreview = false,
}: BakeryCatalogBrowserProps) {
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");
  const [selectedSubcategoryId, setSelectedSubcategoryId] = useState<string>("all");
  const [searchItemIds, setSearchItemIds] = useState<string[] | null>(null);
  const [appliedSearchQuery, setAppliedSearchQuery] = useState<string>("");
  const [priceRange, setPriceRange] = useState<BakeryPriceRange>("all");
  const [deliveryDay, setDeliveryDay] = useState<DeliveryDayFilter>("all");
  const [sortBy, setSortBy] = useState<BakerySortBy>("featured");
  const [filtersOpen, setFiltersOpen] = useState<boolean>(false);
  const filterPanelRef = useRef<HTMLDivElement>(null);
  const filterTriggerRef = useRef<HTMLButtonElement>(null);
  const filterCloseRef = useRef<HTMLButtonElement>(null);
  const stateRestoredRef = useRef<boolean>(false);

  useGSAP(
    () => {
      if (!filtersOpen || !filterPanelRef.current || typeof window.matchMedia !== "function") {
        return;
      }
      const mm = gsap.matchMedia();
      mm.add(
        {
          isMobile: "(max-width: 767px)",
          isDesktop: "(min-width: 768px)",
          reduceMotion: "(prefers-reduced-motion: reduce)",
        },
        (context) => {
          if (context.conditions?.reduceMotion) return;
          if (context.conditions?.isMobile) {
            gsap.fromTo(
              filterPanelRef.current,
              { yPercent: 100 },
              { yPercent: 0, duration: 0.25, ease: "power2.out", clearProps: "transform" }
            );
          } else {
            gsap.fromTo(
              filterPanelRef.current,
              { autoAlpha: 0, scale: 0.96 },
              {
                autoAlpha: 1,
                scale: 1,
                duration: 0.25,
                ease: "power2.out",
                clearProps: "opacity,visibility,transform",
              }
            );
          }
        }
      );
      return () => mm.revert();
    },
    { dependencies: [filtersOpen], revertOnUpdate: true }
  );

  const activeAdvancedCount =
    (priceRange !== "all" ? 1 : 0) +
    (deliveryDay !== "all" ? 1 : 0) +
    (sortBy !== "featured" ? 1 : 0);

  useEffect(() => {
    if (isPreview || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const cat = params.get("cat");
    const sub = params.get("sub");

    let nextCat = "all";
    let nextSub = "all";
    let nextPrice: BakeryPriceRange = "all";
    let nextDay: DeliveryDayFilter = "all";
    let nextSort: BakerySortBy = "featured";
    let savedScrollY: number | null = null;

    if (cat && categories.some((c) => c.id === cat)) {
      const matchedCat = categories.find((c) => c.id === cat);
      nextCat = cat;
      nextSub = sub && matchedCat?.subcategories?.some((s) => s.id === sub) ? sub : "all";
    } else {
      try {
        const raw = window.sessionStorage.getItem(`bk_catalog_state_${tenant.slug}`);
        if (raw) {
          const parsed = JSON.parse(raw) as {
            cat?: string;
            sub?: string;
            price?: BakeryPriceRange;
            day?: DeliveryDayFilter;
            sort?: BakerySortBy;
            scrollY?: number;
          };
          if (parsed.cat && categories.some((c) => c.id === parsed.cat)) {
            const matchedCat = categories.find((c) => c.id === parsed.cat);
            nextCat = parsed.cat;
            nextSub =
              parsed.sub && matchedCat?.subcategories?.some((s) => s.id === parsed.sub)
                ? parsed.sub
                : "all";
          }
          if (parsed.price) nextPrice = parsed.price;
          if (parsed.day) nextDay = parsed.day;
          if (parsed.sort) nextSort = parsed.sort;
          if (typeof parsed.scrollY === "number" && parsed.scrollY > 0) {
            savedScrollY = parsed.scrollY;
          }
        }
      } catch {
        // ignore storage errors
      }
    }

    const raf = window.requestAnimationFrame(() => {
      stateRestoredRef.current = true;
      setSelectedCategoryId(nextCat);
      setSelectedSubcategoryId(nextSub);
      setPriceRange(nextPrice);
      setDeliveryDay(nextDay);
      setSortBy(nextSort);
      if (savedScrollY !== null) {
        window.scrollTo({ top: savedScrollY, behavior: "instant" as ScrollBehavior });
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [categories, isPreview, tenant.slug]);

  useEffect(() => {
    if (isPreview || typeof window === "undefined" || !stateRestoredRef.current) return;
    try {
      window.sessionStorage.setItem(
        `bk_catalog_state_${tenant.slug}`,
        JSON.stringify({
          cat: selectedCategoryId,
          sub: selectedSubcategoryId,
          price: priceRange,
          day: deliveryDay,
          sort: sortBy,
          scrollY: window.scrollY,
        })
      );
    } catch {
      // ignore storage errors
    }

    const url = new URL(window.location.href);
    if (selectedCategoryId !== "all") url.searchParams.set("cat", selectedCategoryId);
    else url.searchParams.delete("cat");
    if (selectedSubcategoryId !== "all") url.searchParams.set("sub", selectedSubcategoryId);
    else url.searchParams.delete("sub");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, [
    isPreview,
    tenant.slug,
    selectedCategoryId,
    selectedSubcategoryId,
    priceRange,
    deliveryDay,
    sortBy,
  ]);

  useEffect(() => {
    if (isPreview || typeof window === "undefined") return;
    const saveScroll = () => {
      try {
        const key = `bk_catalog_state_${tenant.slug}`;
        const existing = window.sessionStorage.getItem(key);
        const parsed = existing ? (JSON.parse(existing) as Record<string, unknown>) : {};
        window.sessionStorage.setItem(
          key,
          JSON.stringify({ ...parsed, scrollY: window.scrollY })
        );
      } catch {
        // ignore
      }
    };
    window.addEventListener("pagehide", saveScroll);
    return () => window.removeEventListener("pagehide", saveScroll);
  }, [isPreview, tenant.slug]);

  useEffect(() => {
    if (!filtersOpen) return;
    filterCloseRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFiltersOpen(false);
        filterTriggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [filtersOpen]);

  const nonEmptyCategories = useMemo(
    () => categories.filter((cat) => getCategoryItemCount(cat) > 0),
    [categories]
  );

  const singleRoot = nonEmptyCategories.length === 1 ? nonEmptyCategories[0] : undefined;
  const activeRoot =
    selectedCategoryId !== "all"
      ? nonEmptyCategories.find((c) => c.id === selectedCategoryId)
      : singleRoot;
  const subcategories = (activeRoot?.subcategories ?? []).filter(
    (s) => s.items.length > 0
  );

  const filteredItems = useMemo(() => {
    let base = filterAndSortBakeryItems(orderedItems, {
      categoryId: selectedCategoryId,
      subcategoryId: selectedSubcategoryId,
      searchQuery: "",
      priceRange,
      sortBy,
    });
    if (deliveryDay === "today") {
      base = base.filter(
        (item) =>
          item.isAvailable &&
          config.minLeadHours === 0 &&
          !item.requiresOptionSelection
      );
    } else if (deliveryDay === "scheduled") {
      base = base.filter((item) => item.isAvailable);
    }
    if (!searchItemIds) return base;
    const allowed = new Set(searchItemIds);
    return base.filter((item) => allowed.has(item.id));
  }, [
    orderedItems,
    selectedCategoryId,
    selectedSubcategoryId,
    priceRange,
    deliveryDay,
    config.minLeadHours,
    sortBy,
    searchItemIds,
  ]);

  const hasActiveFilter =
    selectedCategoryId !== "all" ||
    selectedSubcategoryId !== "all" ||
    appliedSearchQuery.trim().length > 0 ||
    priceRange !== "all" ||
    deliveryDay !== "all" ||
    sortBy !== "featured";

  const showMostOrdered = orderedItems.length >= 4 && !hasActiveFilter;
  const mostOrderedItems = useMemo(
    () =>
      (orderedItems.some((i) => i.isHighlighted)
        ? orderedItems.filter((i) => i.isHighlighted)
        : orderedItems
      ).slice(0, 4),
    [orderedItems]
  );

  const clearAllFilters = () => {
    setSelectedCategoryId("all");
    setSelectedSubcategoryId("all");
    setSearchItemIds(null);
    setAppliedSearchQuery("");
    setPriceRange("all");
    setDeliveryDay("all");
    setSortBy("featured");
  };

  const gridClass =
    filteredItems.length === 1
      ? styles.gridSingle
      : filteredItems.length === 2 || filteredItems.length === 3
        ? `${styles.grid} ${styles.gridCentered}`
        : config.desktopColumns === 3
          ? `${styles.grid} ${styles.gridCols3}`
          : `${styles.grid} ${styles.gridCols4}`;

  const searchPlaceholder = config.searchPlaceholder || `Buscar en ${tenant.name}...`;

  const customBandHref = tenant.whatsappUrl
    ? `${tenant.whatsappUrl}?text=${encodeURIComponent(
        `Hola ${tenant.name}, quiero cotizar un pedido personalizado.`
      )}`
    : null;

  return (
    <section className={styles.catalogSection} aria-label={`Catálogo de ${tenant.name}`}>
      {/* Ocasiones en círculos */}
      {nonEmptyCategories.length > 1 && (
        <div className={styles.occasionsRow} role="navigation" aria-label="Ocasiones y categorías">
          {nonEmptyCategories.map((cat) => {
            const active = selectedCategoryId === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                className={`${styles.occasionCircleBtn} ${
                  active ? styles.occasionCircleBtnActive : ""
                }`}
                aria-pressed={active}
                onClick={() => {
                  setSelectedCategoryId(active ? "all" : cat.id);
                  setSelectedSubcategoryId("all");
                }}
              >
                <span className={styles.occasionCircleMedia}>
                  {cat.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={cat.imageUrl} alt={cat.name} className={styles.occasionCircleImg} />
                  ) : (
                    <span className={styles.occasionCircleFallback} aria-hidden="true">
                      {cat.name.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </span>
                <span className={styles.occasionCircleLabel}>{cat.name}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Buscador + Filtros juntos */}
      <div className={styles.controlsBar}>
        <div className={styles.searchWrap}>
          <LumaSearchBar
            tenantSlug={tenant.slug}
            categories={nonEmptyCategories}
            primaryColor={config.palette.accent}
            placeholder={searchPlaceholder}
            selectedCategoryId={selectedCategoryId === "all" ? null : selectedCategoryId}
            selectedSubcategoryId={selectedSubcategoryId === "all" ? null : selectedSubcategoryId}
            isPreview={isPreview}
            debounceMs={180}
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
          ref={filterTriggerRef}
          type="button"
          className={`${styles.filterToggleBtn} ${
            filtersOpen || activeAdvancedCount > 0 ? styles.filterToggleBtnActive : ""
          }`}
          onClick={() => setFiltersOpen((v) => !v)}
          aria-expanded={filtersOpen}
        >
          <SlidersHorizontal size={16} strokeWidth={1.5} aria-hidden="true" />
          <span>Filtros</span>
          {activeAdvancedCount > 0 && (
            <span className={styles.filterBadge}>{activeAdvancedCount}</span>
          )}
        </button>
      </div>

      {/* Hoja inferior en móvil / panel en escritorio */}
      {filtersOpen && (
        <div
          className={styles.filterSheetBackdrop}
          role="dialog"
          aria-modal="true"
          aria-label="Filtros del catálogo"
          onClick={() => setFiltersOpen(false)}
        >
          <div ref={filterPanelRef} className={styles.advancedPanel} onClick={(e) => e.stopPropagation()}>
            <div className={styles.filterSheetHeader}>
              <h2 className={styles.filterSheetTitle}>Filtrar catálogo</h2>
              <button
                ref={filterCloseRef}
                type="button"
                className={styles.filterSheetClose}
                aria-label="Cerrar filtros"
                onClick={() => {
                  setFiltersOpen(false);
                  filterTriggerRef.current?.focus();
                }}
              >
                <X size={18} />
              </button>
            </div>

            {nonEmptyCategories.length > 1 && (
              <div className={styles.advancedGroup}>
                <span className={styles.advancedLabel}>Ocasión / Categoría</span>
                <div className={styles.pillRow}>
                  <button
                    type="button"
                    className={`${styles.filterPill} ${
                      selectedCategoryId === "all" ? styles.filterPillActive : ""
                    }`}
                    onClick={() => {
                      setSelectedCategoryId("all");
                      setSelectedSubcategoryId("all");
                    }}
                  >
                    Todas
                  </button>
                  {nonEmptyCategories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      className={`${styles.filterPill} ${
                        selectedCategoryId === cat.id ? styles.filterPillActive : ""
                      }`}
                      onClick={() => {
                        setSelectedCategoryId(cat.id);
                        setSelectedSubcategoryId("all");
                      }}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className={styles.advancedGroup}>
              <span className={styles.advancedLabel}>Precio</span>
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
              <span className={styles.advancedLabel}>Entrega</span>
              <div className={styles.pillRow}>
                <button
                  type="button"
                  className={`${styles.filterPill} ${
                    deliveryDay === "all" ? styles.filterPillActive : ""
                  }`}
                  onClick={() => setDeliveryDay("all")}
                >
                  Cualquier fecha
                </button>
                {config.minLeadHours === 0 && (
                  <button
                    type="button"
                    className={`${styles.filterPill} ${
                      deliveryDay === "today" ? styles.filterPillActive : ""
                    }`}
                    onClick={() => setDeliveryDay("today")}
                  >
                    Para hoy
                  </button>
                )}
                <button
                  type="button"
                  className={`${styles.filterPill} ${
                    deliveryDay === "scheduled" ? styles.filterPillActive : ""
                  }`}
                  onClick={() => setDeliveryDay("scheduled")}
                >
                  Programado
                </button>
              </div>
            </div>

            <div className={styles.advancedGroup}>
              <label htmlFor="bk-sort-select" className={styles.advancedLabel}>
                Ordenar por
              </label>
              <select
                id="bk-sort-select"
                className={styles.sortSelect}
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as BakerySortBy)}
              >
                <option value="featured">Recomendados</option>
                <option value="price-asc">Menor precio</option>
                <option value="price-desc">Mayor precio</option>
                <option value="discount">Con descuento</option>
              </select>
            </div>

            <div className={styles.filterSheetFooter}>
              {hasActiveFilter && (
                <button
                  type="button"
                  className={styles.filterSheetReset}
                  onClick={clearAllFilters}
                >
                  Limpiar
                </button>
              )}
              <button
                type="button"
                className={styles.filterSheetApply}
                onClick={() => setFiltersOpen(false)}
              >
                Ver {filteredItems.length}{" "}
                {filteredItems.length === 1 ? "producto" : "productos"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Categorías fijas al desplazar */}
      {(nonEmptyCategories.length > 1 || subcategories.length > 0) && (
        <div className={styles.stickyCategoryWrap}>
          {nonEmptyCategories.length > 1 && (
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
                Todas ({orderedItems.length})
              </button>
              {nonEmptyCategories.map((cat) => {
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
        </div>
      )}

      {hasActiveFilter && (
        <div className={styles.resultsMeta}>
          <span>
            {filteredItems.length}{" "}
            {filteredItems.length === 1 ? "opción encontrada" : "opciones encontradas"}
          </span>
          <button type="button" className={styles.clearFiltersBtn} onClick={clearAllFilters}>
            <X size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Limpiar filtros</span>
          </button>
        </div>
      )}

      {/* Más pedidos (solo cuando hay 4+ productos y sin filtros activos) */}
      {showMostOrdered && (
        <div className={styles.mostOrderedBlock}>
          <h2 className={styles.sectionHeading}>Más pedidos</h2>
          <div className={`${styles.grid} ${styles.gridCols4}`}>
            {mostOrderedItems.map((item) => (
              <BakeryProductCard
                key={`top-${item.id}`}
                tenantId={tenant.id}
                tenantSlug={tenant.slug}
                item={item}
                imageRatio={config.imageRatio}
                minLeadHours={config.minLeadHours}
                isPreview={isPreview}
              />
            ))}
          </div>
        </div>
      )}

      {filteredItems.length === 0 ? (
        <div className={styles.emptyBox}>
          <PackageOpen size={28} strokeWidth={1.5} aria-hidden="true" />
          <p className={styles.emptyBoxTitle}>
            {orderedItems.length === 0
              ? `Pronto tendremos novedades en ${tenant.name}`
              : "No encontramos productos con ese filtro"}
          </p>
          <p className={styles.emptyBoxDesc}>
            {orderedItems.length === 0
              ? "Escríbenos por WhatsApp y te asesoramos con tu pedido."
              : "Prueba otra categoría o limpia los filtros para ver todo el catálogo."}
          </p>
          {hasActiveFilter ? (
            <button type="button" className={styles.emptyResetBtn} onClick={clearAllFilters}>
              Ver todo el catálogo
            </button>
          ) : (
            tenant.whatsappUrl &&
            !isPreview && (
              <a
                href={tenant.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.emptyResetBtn}
              >
                Escribir por WhatsApp
              </a>
            )
          )}
        </div>
      ) : (
        <div className={styles.allCatalogBlock}>
          {showMostOrdered && <h2 className={styles.sectionHeading}>Todo el catálogo</h2>}
          <div className={gridClass}>
            {filteredItems.map((item) => (
              <BakeryProductCard
                key={item.id}
                tenantId={tenant.id}
                tenantSlug={tenant.slug}
                item={item}
                imageRatio={config.imageRatio}
                minLeadHours={config.minLeadHours}
                variant={filteredItems.length === 1 ? "featured-single" : "default"}
                isPreview={isPreview}
              />
            ))}
          </div>
        </div>
      )}

      {config.showCustomOrderBand && customBandHref && !isPreview && (
        <div className={styles.customOrderBand}>
          <div className={styles.customOrderTextWrap}>
            <Sparkles size={20} strokeWidth={1.5} aria-hidden="true" />
            <p className={styles.customOrderText}>{config.customOrderText}</p>
          </div>
          <a
            href={customBandHref}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.customOrderBtn}
          >
            <MessageCircle size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Cotizar por WhatsApp</span>
          </a>
        </div>
      )}
    </section>
  );
}
