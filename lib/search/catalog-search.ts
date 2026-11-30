import { computeProductPricing, type ComputedProductPricing } from "@/lib/pricing/discount-engine";
import { buildProductSlug } from "@/lib/slug";
import { flattenCatalogItems } from "@/lib/storefront/catalog-serializer";
import type { LumaCatalogCategory, LumaCatalogItem } from "@/luma_templates/contracts";

export interface CatalogSearchSuggestion {
  id: string;
  slug: string;
  name: string;
  price: number;
  pricing: ComputedProductPricing;
  imageUrl: string | null;
  categoryId: string;
  categoryName: string;
  subcategoryId: string | null;
  subcategoryName: string | null;
  matchedByFuzzy: boolean;
}

export interface CatalogSearchCategoryMatch {
  id: string;
  name: string;
  parentId: string | null;
  parentName: string | null;
  itemCount: number;
}

export interface CatalogSearchResponse {
  query: string;
  suggestions: CatalogSearchSuggestion[];
  matchedCategories: CatalogSearchCategoryMatch[];
  didYouMean: string | null;
  totalMatches: number;
  matchingItemIds: string[];
}

export function normalizeSearchText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Computes Levenshtein edit distance bounded by `maxDist`.
 * Returns `maxDist + 1` early if the strings cannot match within `maxDist`.
 */
export function boundedLevenshtein(a: string, b: string, maxDist: number): number {
  const lenA = a.length;
  const lenB = b.length;
  if (Math.abs(lenA - lenB) > maxDist) return maxDist + 1;
  if (a === b) return 0;
  if (lenA === 0) return lenB <= maxDist ? lenB : maxDist + 1;
  if (lenB === 0) return lenA <= maxDist ? lenA : maxDist + 1;

  let prev = new Array<number>(lenB + 1);
  let curr = new Array<number>(lenB + 1);
  for (let j = 0; j <= lenB; j += 1) prev[j] = j;

  for (let i = 1; i <= lenA; i += 1) {
    curr[0] = i;
    let minRow = curr[0];
    for (let j = 1; j <= lenB; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < minRow) minRow = curr[j];
    }
    if (minRow > maxDist) return maxDist + 1;
    [prev, curr] = [curr, prev];
  }

  return prev[lenB];
}

function getFuzzyAllowance(tokenLength: number): number {
  if (tokenLength >= 7) return 2;
  if (tokenLength >= 4) return 1;
  return 0;
}

function buildSearchableTextForItem(item: LumaCatalogItem): {
  nameNorm: string;
  nameTokens: string[];
  categoryNorm: string;
  descNorm: string;
} {
  const nameNorm = normalizeSearchText(item.name);
  const nameTokens = nameNorm ? nameNorm.split(" ") : [];
  const categoryNorm = normalizeSearchText(
    [item.categoryName, item.subcategoryName].filter(Boolean).join(" ")
  );
  const recText = (item.details?.recommendations ?? [])
    .map((r) => `${r.title} ${r.content}`)
    .join(" ");
  const descNorm = normalizeSearchText(`${item.description ?? ""} ${recText}`);

  return { nameNorm, nameTokens, categoryNorm, descNorm };
}

/**
 * Scores and ranks catalog products + categories/subcategories for a search query.
 */
export function searchCatalog(
  categories: LumaCatalogCategory[],
  query: string,
  options?: {
    categoryId?: string | null;
    subcategoryId?: string | null;
    limit?: number;
  }
): CatalogSearchResponse {
  const cleanQuery = query.trim();
  const qNorm = normalizeSearchText(cleanQuery);
  const limit = Math.max(1, Math.min(20, options?.limit ?? 6));

  if (!qNorm) {
    return {
      query: cleanQuery,
      suggestions: [],
      matchedCategories: [],
      didYouMean: null,
      totalMatches: 0,
      matchingItemIds: [],
    };
  }

  const qTokens = qNorm.split(" ").filter(Boolean);

  // 1. Category and Subcategory matches
  const matchedCategories: Array<CatalogSearchCategoryMatch & { score: number }> = [];
  for (const cat of categories) {
    const subItemsCount = (cat.subcategories ?? []).reduce((s, sub) => s + sub.items.length, 0);
    const rootCount = cat.items.length + subItemsCount;
    const catNorm = normalizeSearchText(cat.name);
    if (catNorm.includes(qNorm) || qTokens.every((t) => catNorm.includes(t))) {
      matchedCategories.push({
        id: cat.id,
        name: cat.name,
        parentId: null,
        parentName: null,
        itemCount: rootCount,
        score: catNorm === qNorm ? 100 : catNorm.startsWith(qNorm) ? 80 : 50,
      });
    }
    for (const sub of cat.subcategories ?? []) {
      const subNorm = normalizeSearchText(sub.name);
      if (subNorm.includes(qNorm) || qTokens.every((t) => subNorm.includes(t))) {
        matchedCategories.push({
          id: sub.id,
          name: sub.name,
          parentId: cat.id,
          parentName: cat.name,
          itemCount: sub.items.length,
          score: subNorm === qNorm ? 105 : subNorm.startsWith(qNorm) ? 85 : 55,
        });
      }
    }
  }
  matchedCategories.sort((a, b) => b.score - a.score);

  // 2. Product matches
  let allItems = flattenCatalogItems(categories);
  if (options?.categoryId && options.categoryId !== "all") {
    allItems = allItems.filter((item) => item.categoryId === options.categoryId);
  }
  if (options?.subcategoryId && options.subcategoryId !== "all") {
    allItems = allItems.filter((item) => item.subcategoryId === options.subcategoryId);
  }

  const scored: Array<{
    item: LumaCatalogItem;
    score: number;
    matchedByFuzzy: boolean;
  }> = [];

  for (const item of allItems) {
    const { nameNorm, nameTokens, categoryNorm, descNorm } = buildSearchableTextForItem(item);
    let score = 0;
    let matchedByFuzzy = false;

    if (nameNorm === qNorm) {
      score += 120;
    } else if (nameNorm.startsWith(qNorm)) {
      score += 80;
    } else if (nameNorm.includes(qNorm)) {
      score += 45;
    }

    let tokenHits = 0;
    let fuzzyHits = 0;

    for (const qt of qTokens) {
      const exactPrefix = nameTokens.some((nt) => nt.startsWith(qt));
      const substringInName = nameTokens.some((nt) => nt.includes(qt));

      if (exactPrefix) {
        score += 45;
        tokenHits += 1;
      } else if (substringInName) {
        score += 30;
        tokenHits += 1;
      } else {
        const allowance = getFuzzyAllowance(qt.length);
        let bestDist = allowance + 1;
        if (allowance > 0) {
          for (const nt of nameTokens) {
            const dist = boundedLevenshtein(qt, nt, allowance);
            if (dist < bestDist) bestDist = dist;
          }
        }
        if (bestDist <= allowance) {
          score += 18 - bestDist * 4;
          tokenHits += 1;
          fuzzyHits += 1;
          matchedByFuzzy = true;
        } else if (categoryNorm.includes(qt)) {
          score += 25;
          tokenHits += 1;
        } else if (descNorm.includes(qt)) {
          score += 15;
          tokenHits += 1;
        }
      }
    }

    // Require all query tokens to match in some form (or a full phrase match)
    if (tokenHits === qTokens.length && score > 0) {
      if (item.isHighlighted) score += 4;
      // Only mark as fuzzy if at least one token relied on fuzzy matching and no exact full match occurred
      const pureFuzzy = fuzzyHits > 0 && !nameNorm.includes(qNorm);
      scored.push({ item, score, matchedByFuzzy: pureFuzzy });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.item.name.localeCompare(b.item.name, "es");
  });

  const suggestions: CatalogSearchSuggestion[] = scored.slice(0, limit).map(({ item, matchedByFuzzy }) => ({
    id: item.id,
    slug: item.slug || buildProductSlug(item.name, item.id),
    name: item.name,
    price: item.price,
    pricing: computeProductPricing({
      price: item.price,
      compareAtPrice: item.compareAtPrice,
      discount: item.discount,
    }),
    imageUrl: item.imageUrl,
    categoryId: item.categoryId ?? "",
    categoryName: item.categoryName ?? "",
    subcategoryId: item.subcategoryId ?? null,
    subcategoryName: item.subcategoryName ?? null,
    matchedByFuzzy,
  }));

  const didYouMean =
    suggestions.length > 0 && suggestions[0].matchedByFuzzy
      ? suggestions[0].name
      : null;

  return {
    query: cleanQuery,
    suggestions,
    matchedCategories: matchedCategories.slice(0, 4).map(({ score: _s, ...rest }) => rest),
    didYouMean,
    totalMatches: scored.length,
    matchingItemIds: scored.map((entry) => entry.item.id),
  };
}
