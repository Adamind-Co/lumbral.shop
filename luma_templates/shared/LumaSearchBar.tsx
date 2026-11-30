"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Loader2, Search, Tag, X } from "lucide-react";
import {
  searchCatalog,
  type CatalogSearchCategoryMatch,
  type CatalogSearchResponse,
} from "@/lib/search/catalog-search";
import type { LumaCatalogCategory } from "../contracts";
import styles from "./LumaSearchBar.module.css";

interface LumaSearchBarProps {
  tenantSlug: string;
  categories: LumaCatalogCategory[];
  primaryColor?: string;
  placeholder?: string;
  selectedCategoryId?: string | null;
  selectedSubcategoryId?: string | null;
  isPreview?: boolean;
  debounceMs?: number;
  searchMode?: "local" | "remote";
  onSelectCategory?: (categoryId: string, subcategoryId?: string | null) => void;
  onApplySearchResults?: (matchingIds: string[] | null, query: string) => void;
}

function formatCOP(n: number): string {
  const rounded = Math.round(n);
  return `$ ${rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
}

/**
 * Buscador inteligente con debounce estricto de 1000ms (1 segundo):
 * nunca dispara peticiones letra por letra y consulta el motor de búsqueda al pausar la escritura.
 */
export function LumaSearchBar({
  tenantSlug,
  categories,
  primaryColor = "#0F3D24",
  placeholder = "Buscar productos, categorías...",
  selectedCategoryId = null,
  selectedSubcategoryId = null,
  isPreview = false,
  debounceMs,
  searchMode = "local",
  onSelectCategory,
  onApplySearchResults,
}: LumaSearchBarProps) {
  const effectiveDebounceMs = debounceMs ?? (searchMode === "local" ? 150 : 1000);
  const [inputValue, setInputValue] = useState("");
  const [isDebouncing, setIsDebouncing] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [results, setResults] = useState<CatalogSearchResponse | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  // Strict 1-second debounce before calling the search engine
  useEffect(() => {
    const trimmed = inputValue.trim();

    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }

    if (trimmed.length < 2) {
      setIsDebouncing(false);
      setIsLoading(false);
      setResults(null);
      setActiveIndex(-1);
      if (trimmed.length === 0) {
        onApplySearchResults?.(null, "");
      }
      return;
    }

    setIsDebouncing(true);
    setIsOpen(true);

    const timer = setTimeout(async () => {
      setIsDebouncing(false);
      setIsLoading(true);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        let data: CatalogSearchResponse;
        if (isPreview || searchMode === "local") {
          data = searchCatalog(categories, trimmed, {
            categoryId: selectedCategoryId,
            subcategoryId: selectedSubcategoryId,
            limit: 6,
          });
        } else {
          const params = new URLSearchParams({ q: trimmed, limit: "6" });
          if (selectedCategoryId && selectedCategoryId !== "all") {
            params.set("categoryId", selectedCategoryId);
          }
          if (selectedSubcategoryId && selectedSubcategoryId !== "all") {
            params.set("subcategoryId", selectedSubcategoryId);
          }

          const res = await fetch(
            `/api/storefront/${encodeURIComponent(tenantSlug)}/search?${params.toString()}`,
            { signal: controller.signal }
          );
          if (!res.ok) {
            throw new Error(`Search HTTP ${res.status}`);
          }
          data = (await res.json()) as CatalogSearchResponse;
        }

        if (!controller.signal.aborted) {
          setResults(data);
          setActiveIndex(-1);
        }
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        // Local fallback guarantees uninterrupted UX if network fails
        const fallback = searchCatalog(categories, trimmed, {
          categoryId: selectedCategoryId,
          subcategoryId: selectedSubcategoryId,
          limit: 6,
        });
        setResults(fallback);
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }, effectiveDebounceMs);

    return () => {
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inputValue, tenantSlug, selectedCategoryId, selectedSubcategoryId, isPreview, effectiveDebounceMs, searchMode]);

  const handleClear = () => {
    setInputValue("");
    setResults(null);
    setIsOpen(false);
    setIsDebouncing(false);
    setIsLoading(false);
    onApplySearchResults?.(null, "");
  };

  const handleSelectCategoryMatch = (cat: CatalogSearchCategoryMatch) => {
    setIsOpen(false);
    setInputValue("");
    setResults(null);
    onApplySearchResults?.(null, "");
    if (cat.parentId) {
      onSelectCategory?.(cat.parentId, cat.id);
    } else {
      onSelectCategory?.(cat.id, "all");
    }
  };

  const handleApplyAll = () => {
    if (!results) return;
    setIsOpen(false);
    onApplySearchResults?.(results.matchingItemIds, results.query);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen && e.key === "ArrowDown" && results) {
      setIsOpen(true);
      return;
    }

    if (e.key === "Escape") {
      setIsOpen(false);
      return;
    }

    if (!results) return;
    const maxIdx = results.suggestions.length - 1;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev < maxIdx ? prev + 1 : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev > 0 ? prev - 1 : maxIdx));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (activeIndex >= 0 && results.suggestions[activeIndex] && !isPreview) {
        const chosen = results.suggestions[activeIndex];
        window.location.href = `/${tenantSlug}/a/${chosen.slug}`;
      } else {
        handleApplyAll();
      }
    }
  };

  return (
    <div
      ref={rootRef}
      className={styles.wrapper}
      style={{ "--luma-search-primary": primaryColor } as React.CSSProperties}
    >
      <div className={styles.inputWrap}>
        <Search size={17} className={styles.searchIcon} aria-hidden="true" />
        <input
          type="search"
          role="combobox"
          aria-expanded={isOpen}
          aria-autocomplete="list"
          aria-label={placeholder}
          className={styles.input}
          placeholder={placeholder}
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onFocus={() => {
            if (inputValue.trim().length >= 2) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
        />
        {isLoading && <Loader2 size={16} className={styles.statusIcon} aria-hidden="true" />}
        {inputValue && (
          <button
            type="button"
            className={styles.clearBtn}
            onClick={handleClear}
            aria-label="Limpiar búsqueda"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {isOpen && inputValue.trim().length >= 2 && (
        <div className={styles.dropdown} role="listbox">
          {isDebouncing || isLoading ? (
            <div className={styles.hintWaiting}>
              <Loader2 size={14} className={styles.statusIcon} />
              <span>
                {isDebouncing ? "Esperando que termines de escribir..." : "Buscando sugerencias..."}
              </span>
            </div>
          ) : results ? (
            <>
              {results.didYouMean && (
                <div className={styles.didYouMean}>
                  <span>¿Quizás quisiste decir</span>
                  <button
                    type="button"
                    className={styles.didYouMeanBtn}
                    onClick={() => setInputValue(results.didYouMean!)}
                  >
                    {results.didYouMean}
                  </button>
                  <span>?</span>
                </div>
              )}

              {results.matchedCategories.length > 0 && (
                <div className={styles.catMatches}>
                  <span className={styles.catMatchesLabel}>Categorías:</span>
                  {results.matchedCategories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      className={styles.catChip}
                      onClick={() => handleSelectCategoryMatch(cat)}
                    >
                      <Tag size={12} />
                      <span>
                        {cat.parentName ? `${cat.parentName} › ${cat.name}` : cat.name}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {results.suggestions.length > 0 ? (
                <div className={styles.suggestionsList}>
                  {results.suggestions.map((s, idx) => {
                    const rowClass = `${styles.suggestionItem} ${
                      idx === activeIndex ? styles.suggestionItemActive : ""
                    }`;
                    const inner = (
                      <>
                        {s.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={s.imageUrl} alt={s.name} className={styles.thumb} />
                        ) : (
                          <span className={styles.thumbPlaceholder}>
                            {s.name.charAt(0).toUpperCase()}
                          </span>
                        )}
                        <div className={styles.suggestionMeta}>
                          <div className={styles.suggestionName}>{s.name}</div>
                          <div className={styles.suggestionCat}>
                            {[s.categoryName, s.subcategoryName].filter(Boolean).join(" › ")}
                          </div>
                        </div>
                        <div className={styles.suggestionPrices}>
                          <span className={styles.priceNow}>
                            {formatCOP(s.pricing.effectivePrice)}
                          </span>
                          {s.pricing.hasDiscount && s.pricing.originalPrice && (
                            <span className={styles.priceOld}>
                              {formatCOP(s.pricing.originalPrice)}
                            </span>
                          )}
                        </div>
                      </>
                    );

                    if (isPreview) {
                      return (
                        <div key={s.id} className={rowClass} role="option" aria-selected={idx === activeIndex}>
                          {inner}
                        </div>
                      );
                    }

                    return (
                      <Link
                        key={s.id}
                        href={`/${tenantSlug}/a/${s.slug}`}
                        className={rowClass}
                        role="option"
                        aria-selected={idx === activeIndex}
                        onClick={() => setIsOpen(false)}
                      >
                        {inner}
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <div className={styles.emptyBox}>
                  No encontramos coincidencias para &ldquo;{results.query}&rdquo;.
                </div>
              )}

              {results.totalMatches > 0 && (
                <button type="button" className={styles.viewAllBtn} onClick={handleApplyAll}>
                  Ver todos los resultados ({results.totalMatches})
                </button>
              )}
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}
