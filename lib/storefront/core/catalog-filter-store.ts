"use client";

import { useCallback, useSyncExternalStore } from "react";

export interface CatalogFilterState {
  selectedCategoryId: string;
  selectedSubcategoryId: string;
  searchMatchingIds: string[] | null;
  appliedSearchQuery: string;
}

const DEFAULT_STATE: CatalogFilterState = {
  selectedCategoryId: "all",
  selectedSubcategoryId: "all",
  searchMatchingIds: null,
  appliedSearchQuery: "",
};

const storeMap = new Map<string, CatalogFilterState>();
const listenersMap = new Map<string, Set<() => void>>();

function getState(tenantKey: string): CatalogFilterState {
  return storeMap.get(tenantKey) ?? DEFAULT_STATE;
}

function setState(tenantKey: string, next: CatalogFilterState) {
  storeMap.set(tenantKey, next);
  const subs = listenersMap.get(tenantKey);
  if (!subs) return;
  for (const listener of subs) {
    listener();
  }
}

export function setCatalogCategory(
  tenantKey: string,
  categoryId: string,
  subcategoryId = "all"
) {
  const prev = getState(tenantKey);
  setState(tenantKey, {
    ...prev,
    selectedCategoryId: categoryId || "all",
    selectedSubcategoryId: subcategoryId || "all",
  });
}

export function setCatalogSubcategory(tenantKey: string, subcategoryId: string) {
  const prev = getState(tenantKey);
  setState(tenantKey, {
    ...prev,
    selectedSubcategoryId: subcategoryId || "all",
  });
}

export function setCatalogSearchResults(
  tenantKey: string,
  matchingIds: string[] | null,
  query: string
) {
  const prev = getState(tenantKey);
  setState(tenantKey, {
    ...prev,
    searchMatchingIds: matchingIds,
    appliedSearchQuery: query,
  });
}

function subscribe(tenantKey: string, listener: () => void): () => void {
  let subs = listenersMap.get(tenantKey);
  if (!subs) {
    subs = new Set();
    listenersMap.set(tenantKey, subs);
  }
  subs.add(listener);
  return () => {
    subs?.delete(listener);
  };
}

export function useCatalogFilterStore(tenantKey: string) {
  const subscribeFn = useCallback(
    (listener: () => void) => subscribe(tenantKey, listener),
    [tenantKey]
  );
  const getSnapshotFn = useCallback(() => getState(tenantKey), [tenantKey]);
  const getServerSnapshotFn = useCallback(() => DEFAULT_STATE, []);

  return useSyncExternalStore(subscribeFn, getSnapshotFn, getServerSnapshotFn);
}
