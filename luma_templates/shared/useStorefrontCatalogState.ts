"use client";

import { useEffect, useMemo, useState } from "react";
import { computeProductPricing } from "@/lib/pricing/discount-engine";
import { getCategoryAndSubcategoryItems } from "@/lib/storefront/catalog-serializer";
import type { StorefrontCartItem } from "@/lib/storefront/core/types";
import type { LumaCatalogCategory, LumaCatalogItem } from "../contracts";

export function formatCOP(n: number): string {
  const rounded = Math.round(n);
  return `$ ${rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
}

export function itemRequiresOptionSelection(item: LumaCatalogItem): boolean {
  if (item.requiresOptionSelection) return true;
  return Boolean(item.modifierGroups?.some((g) => g.isRequired || g.minSelections > 0));
}

export function buildQuickCartItem(item: LumaCatalogItem): StorefrontCartItem {
  const pricing = computeProductPricing({
    price: item.price,
    compareAtPrice: item.compareAtPrice,
    discount: item.discount,
  });
  return {
    id: `${item.id}-${Date.now()}`,
    menuItem: {
      id: item.id,
      name: item.name,
      description: item.description,
      price: pricing.effectivePrice,
      imageUrl: item.images?.[0] || item.imageUrl,
      modifierGroups: item.modifierGroups,
    },
    quantity: 1,
    selections: {},
    subtotal: pricing.effectivePrice,
  };
}

/**
 * Shared catalog filtering, URL ?cat=&sub= sync, and quick-add logic for all Luma templates.
 */
export function useStorefrontCatalogState(
  categories: LumaCatalogCategory[],
  isPreview = false
) {
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");
  const [selectedSubcategoryId, setSelectedSubcategoryId] = useState<string>("all");
  const [searchItemIds, setSearchItemIds] = useState<string[] | null>(null);
  const [appliedSearchQuery, setAppliedSearchQuery] = useState<string>("");

  useEffect(() => {
    if (isPreview || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const cat = params.get("cat");
    const sub = params.get("sub");
    if (cat && categories.some((c) => c.id === cat)) {
      setSelectedCategoryId(cat);
      const matchedCat = categories.find((c) => c.id === cat);
      if (sub && matchedCat?.subcategories?.some((s) => s.id === sub)) {
        setSelectedSubcategoryId(sub);
      }
    }
  }, [categories, isPreview]);

  const visibleItems = useMemo(() => {
    const base = getCategoryAndSubcategoryItems(
      categories,
      selectedCategoryId,
      selectedSubcategoryId
    );
    if (!searchItemIds) return base;
    const allowed = new Set(searchItemIds);
    return base.filter((item) => allowed.has(item.id));
  }, [categories, selectedCategoryId, selectedSubcategoryId, searchItemIds]);

  const handleSelectCategoryAndSub = (categoryId: string, subcategoryId?: string | null) => {
    setSelectedCategoryId(categoryId || "all");
    setSelectedSubcategoryId(subcategoryId || "all");
  };

  const handleApplySearchResults = (matchingIds: string[] | null, query: string) => {
    setSearchItemIds(matchingIds);
    setAppliedSearchQuery(query);
  };

  const getEffectivePrice = (item: LumaCatalogItem) =>
    computeProductPricing({
      price: item.price,
      compareAtPrice: item.compareAtPrice,
      discount: item.discount,
    });

  return {
    selectedCategoryId,
    setSelectedCategoryId,
    selectedSubcategoryId,
    setSelectedSubcategoryId,
    searchItemIds,
    appliedSearchQuery,
    visibleItems,
    handleSelectCategoryAndSub,
    handleApplySearchResults,
    getEffectivePrice,
  };
}
