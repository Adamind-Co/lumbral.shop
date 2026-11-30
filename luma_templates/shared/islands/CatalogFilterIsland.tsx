"use client";

import React, { useEffect } from "react";
import {
  setCatalogCategory,
  setCatalogSearchResults,
  setCatalogSubcategory,
  useCatalogFilterStore,
} from "@/lib/storefront/core/catalog-filter-store";
import { LumaCategoryFilter } from "../LumaCategoryFilter";
import { LumaSearchBar } from "../LumaSearchBar";
import type { LumaCatalogCategory } from "../../contracts";

interface CategoryFilterIslandProps {
  tenantKey: string;
  categories: LumaCatalogCategory[];
  primaryColor?: string;
  isPreview?: boolean;
}

export function CategoryFilterIsland({
  tenantKey,
  categories,
  primaryColor,
  isPreview = false,
}: CategoryFilterIslandProps) {
  const { selectedCategoryId, selectedSubcategoryId } = useCatalogFilterStore(tenantKey);

  useEffect(() => {
    if (isPreview || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const cat = params.get("cat");
    const sub = params.get("sub");
    if (cat && categories.some((c) => c.id === cat)) {
      const matchedCat = categories.find((c) => c.id === cat);
      const validSub =
        sub && matchedCat?.subcategories?.some((s) => s.id === sub) ? sub : "all";
      setCatalogCategory(tenantKey, cat, validSub);
    }
  }, [categories, isPreview, tenantKey]);

  const singleRootId = categories.length === 1 ? categories[0].id : null;

  return (
    <LumaCategoryFilter
      categories={categories}
      selectedCategoryId={selectedCategoryId}
      selectedSubcategoryId={selectedSubcategoryId}
      onSelect={(catId) => setCatalogCategory(tenantKey, catId, "all")}
      onSelectSubcategory={(subId) => {
        if (selectedCategoryId === "all" && singleRootId) {
          setCatalogCategory(tenantKey, singleRootId, subId);
        } else {
          setCatalogSubcategory(tenantKey, subId);
        }
      }}
      primaryColor={primaryColor}
    />
  );
}

interface SearchBarIslandProps {
  tenantKey: string;
  tenantSlug: string;
  categories: LumaCatalogCategory[];
  primaryColor?: string;
  placeholder?: string;
  isPreview?: boolean;
}

export function SearchBarIsland({
  tenantKey,
  tenantSlug,
  categories,
  primaryColor,
  placeholder,
  isPreview = false,
}: SearchBarIslandProps) {
  const { selectedCategoryId, selectedSubcategoryId } = useCatalogFilterStore(tenantKey);

  return (
    <LumaSearchBar
      tenantSlug={tenantSlug}
      categories={categories}
      primaryColor={primaryColor}
      placeholder={placeholder}
      selectedCategoryId={selectedCategoryId}
      selectedSubcategoryId={selectedSubcategoryId}
      isPreview={isPreview}
      debounceMs={150}
      searchMode="local"
      onSelectCategory={(catId, subId) =>
        setCatalogCategory(tenantKey, catId, subId ?? "all")
      }
      onApplySearchResults={(matchingIds, query) =>
        setCatalogSearchResults(tenantKey, matchingIds, query)
      }
    />
  );
}

interface CatalogFilterControllerProps {
  tenantKey: string;
  containerId: string;
  noticeClassName?: string;
  clearChipClassName?: string;
}

/**
 * Applies active category, subcategory, and search filters directly to server-rendered
 * product cards (`[data-luma-card]`) and groups (`[data-luma-group]`) without re-rendering cards in JS.
 */
export function CatalogFilterController({
  tenantKey,
  containerId,
  noticeClassName,
  clearChipClassName,
}: CatalogFilterControllerProps) {
  const {
    selectedCategoryId,
    selectedSubcategoryId,
    searchMatchingIds,
    appliedSearchQuery,
  } = useCatalogFilterStore(tenantKey);
  const [emptyMatch, setEmptyMatch] = React.useState(false);

  useEffect(() => {
    const container = document.getElementById(containerId);
    if (!container) return;

    const allowedIds = searchMatchingIds ? new Set(searchMatchingIds) : null;
    const cards = container.querySelectorAll<HTMLElement>("[data-luma-card]");
    let visibleCount = 0;

    cards.forEach((card) => {
      const cardCat = card.dataset.catId || "";
      const cardSub = card.dataset.subId || "";
      const cardItemId = card.dataset.itemId || "";

      const matchCat = selectedCategoryId === "all" || cardCat === selectedCategoryId;
      const matchSub =
        selectedCategoryId === "all" ||
        selectedSubcategoryId === "all" ||
        cardSub === selectedSubcategoryId;
      const matchSearch = !allowedIds || allowedIds.has(cardItemId);

      const show = matchCat && matchSub && matchSearch;
      if (show) {
        card.removeAttribute("data-luma-hidden");
        visibleCount += 1;
      } else {
        card.setAttribute("data-luma-hidden", "true");
      }
    });

    const groups = container.querySelectorAll<HTMLElement>("[data-luma-group]");
    groups.forEach((group) => {
      const visibleInGroup = group.querySelectorAll<HTMLElement>(
        '[data-luma-card]:not([data-luma-hidden="true"])'
      ).length;
      if (visibleInGroup > 0) {
        group.removeAttribute("data-luma-hidden");
      } else {
        group.setAttribute("data-luma-hidden", "true");
      }
    });

    setEmptyMatch(cards.length > 0 && visibleCount === 0);
  }, [containerId, selectedCategoryId, selectedSubcategoryId, searchMatchingIds]);

  return (
    <>
      {appliedSearchQuery && (
        <div className={noticeClassName}>
          <span>
            Mostrando resultados para <strong>&ldquo;{appliedSearchQuery}&rdquo;</strong>
          </span>
          <button
            type="button"
            className={clearChipClassName}
            onClick={() => setCatalogSearchResults(tenantKey, null, "")}
          >
            Limpiar filtro
          </button>
        </div>
      )}

      {emptyMatch && (
        <div style={{ textAlign: "center", padding: "32px 12px", color: "#64748B", fontSize: 14 }}>
          No hay artículos que coincidan con tu búsqueda o filtro actual.
        </div>
      )}
    </>
  );
}
