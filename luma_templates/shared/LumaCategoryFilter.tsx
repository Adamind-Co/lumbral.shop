"use client";

import React from "react";
import type { LumaCatalogCategory } from "../contracts";

interface LumaCategoryFilterProps {
  categories: LumaCatalogCategory[];
  selectedCategoryId: string;
  selectedSubcategoryId?: string;
  onSelect: (categoryId: string) => void;
  onSelectSubcategory?: (subcategoryId: string) => void;
  primaryColor?: string;
}

/**
 * Barra horizontal mobile-first elegante para filtrar artículos por categoría y subcategoría en 1 toque.
 */
export function LumaCategoryFilter({
  categories,
  selectedCategoryId,
  selectedSubcategoryId = "all",
  onSelect,
  onSelectSubcategory,
  primaryColor = "#4F46E5",
}: LumaCategoryFilterProps) {
  const singleRoot = categories.length === 1 ? categories[0] : undefined;
  const activeRoot =
    selectedCategoryId !== "all"
      ? categories.find((c) => c.id === selectedCategoryId)
      : singleRoot;
  const subcategories = activeRoot?.subcategories ?? [];

  const hasMultipleRoot = categories.length > 1;
  const hasSubcategories = subcategories.length > 0;

  if (!hasMultipleRoot && !hasSubcategories) return null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 8 }}>
      {hasMultipleRoot && (
        <div
          role="tablist"
          aria-label="Filtrar por categoría"
          style={{
            display: "flex",
            gap: 8,
            overflowX: "auto",
            paddingBottom: 4,
            scrollbarWidth: "none",
            WebkitOverflowScrolling: "touch",
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategoryId === "all"}
            onClick={() => {
              onSelect("all");
              onSelectSubcategory?.("all");
            }}
            style={{
              padding: "7px 14px",
              borderRadius: 9999,
              border:
                selectedCategoryId === "all"
                  ? `1px solid ${primaryColor}`
                  : "1px solid rgba(148, 163, 184, 0.35)",
              background: selectedCategoryId === "all" ? primaryColor : "#FFFFFF",
              color: selectedCategoryId === "all" ? "#FFFFFF" : "#334155",
              fontSize: 13,
              fontWeight: 600,
              whiteSpace: "nowrap",
              cursor: "pointer",
              flexShrink: 0,
            }}
          >
            Todas
          </button>
          {categories.map((cat) => {
            const active = selectedCategoryId === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  onSelect(cat.id);
                  onSelectSubcategory?.("all");
                }}
                style={{
                  padding: "7px 14px",
                  borderRadius: 9999,
                  border: active
                    ? `1px solid ${primaryColor}`
                    : "1px solid rgba(148, 163, 184, 0.35)",
                  background: active ? primaryColor : "#FFFFFF",
                  color: active ? "#FFFFFF" : "#334155",
                  fontSize: 13,
                  fontWeight: 600,
                  whiteSpace: "nowrap",
                  cursor: "pointer",
                  flexShrink: 0,
                }}
              >
                {cat.name}
              </button>
            );
          })}
        </div>
      )}

      {hasSubcategories && onSelectSubcategory && (
        <div
          role="tablist"
          aria-label="Filtrar por subcategoría"
          style={{
            display: "flex",
            gap: 6,
            overflowX: "auto",
            paddingBottom: 6,
            scrollbarWidth: "none",
            WebkitOverflowScrolling: "touch",
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedSubcategoryId === "all"}
            onClick={() => onSelectSubcategory("all")}
            style={{
              padding: "5px 12px",
              borderRadius: 9999,
              border:
                selectedSubcategoryId === "all"
                  ? `1px solid ${primaryColor}`
                  : "1px solid rgba(148, 163, 184, 0.35)",
              background:
                selectedSubcategoryId === "all" ? "rgba(15, 23, 42, 0.08)" : "#F8FAFC",
              color: selectedSubcategoryId === "all" ? "#0F172A" : "#475569",
              fontSize: 12,
              fontWeight: 600,
              whiteSpace: "nowrap",
              cursor: "pointer",
              flexShrink: 0,
            }}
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
                onClick={() => onSelectSubcategory(sub.id)}
                style={{
                  padding: "5px 12px",
                  borderRadius: 9999,
                  border: active
                    ? `1px solid ${primaryColor}`
                    : "1px solid rgba(148, 163, 184, 0.35)",
                  background: active ? primaryColor : "#F8FAFC",
                  color: active ? "#FFFFFF" : "#475569",
                  fontSize: 12,
                  fontWeight: 600,
                  whiteSpace: "nowrap",
                  cursor: "pointer",
                  flexShrink: 0,
                }}
              >
                {sub.name}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
