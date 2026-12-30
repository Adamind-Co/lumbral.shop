"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Settings,
  Bookmark,
  ChevronRight,
  Loader2,
  ImageOff,
  PackagePlus,
} from "lucide-react";
import {
  createDefaultMenuAction,
  setAvailabilityBatchAction,
  addCategoryAction,
  updateCategoryAction,
  deleteCategoryAction,
  deleteItemsBatchAction,
  saveReusableModifierGroupAction,
  deleteReusableModifierGroupAction,
} from "@/app/actions/menu";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import type { PlanKey } from "@/lib/types";
import { computeProductPricing } from "@/lib/pricing/discount-engine";
import type { ProductDetailsConfig, ProductDiscountConfig } from "@/lib/types/product";
import styles from "@/app/(dashboard)/catalogo/page.module.css";

import stack from "@/components/dashboard/stackedTable.module.css";
import { ManageCategoriesModal } from "./ManageCategoriesModal";
import { ManageReusableGroupsModal } from "./ManageReusableGroupsModal";
import { MountFromMasterModal } from "./MountFromMasterModal";
import { ConfirmationModal } from "@/components/ui/ConfirmationModal";
import { SyncStatusPill } from "@/components/dashboard/SyncStatusPill";
import { BatchQueueTray } from "@/components/dashboard/BatchQueueTray";
import { useOptimisticBatchQueue } from "@/lib/client/use-optimistic-queue";
import type { MasterProductDTO } from "@/lib/modules/products/domain/product.types";

export interface ModifierOptionData {
  id: string;
  name: string;
  priceExtra: number;
  isAvailable: boolean;
}

export interface ModifierGroupData {
  id: string;
  name: string;
  previousName?: string;
  isRequired: boolean;
  minSelections: number;
  maxSelections: number;
  saveAsReusable?: boolean;
  options: ModifierOptionData[];
}

interface MenuItemData {
  id: string;
  internalCode?: string;
  slug?: string | null;
  name: string;
  description: string | null;
  price: number;
  compareAtPrice?: number | null;
  imageUrl: string | null;
  images?: string[];
  discount?: ProductDiscountConfig | null;
  details?: ProductDetailsConfig | null;
  isAvailable: boolean;
  trackInventory?: boolean;
  stockAvailable?: number;
  modifierGroups?: ModifierGroupData[];
}

interface CategoryData {
  id: string;
  name: string;
  description?: string | null;
  parentId?: string | null;
  items: MenuItemData[];
}

interface Props {
  initialMenu: {
    id: string;
    tenantId: string;
    reusableModifierGroups?: ModifierGroupData[];
    categories: CategoryData[];
  } | null;
  unmountedMasterProducts?: MasterProductDTO[];
  plan?: PlanKey;
  planLabel?: string;
  maxMenuItems?: number | null;
}

export function MenuPageClient({
  initialMenu,
  unmountedMasterProducts = [],
  plan = "EMPRENDEDOR",
  planLabel = "Emprendedor",
  maxMenuItems = null,
}: Props) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>("All");
  const [selectedSubcategoryFilter, setSelectedSubcategoryFilter] = useState<string>("All");
  
  // Modals state
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [isReusableModalOpen, setIsReusableModalOpen] = useState(false);
  const [isMountModalOpen, setIsMountModalOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<{ id: string; name: string } | null>(null);

  const [optimisticAvailability, setOptimisticAvailability] = useState<Record<string, boolean>>({});
  const [committedAvailability, setCommittedAvailability] = useState<Record<string, boolean>>({});
  const [optimisticDeletedIds, setOptimisticDeletedIds] = useState<string[]>([]);

  const availabilityBatch = useOptimisticBatchQueue<{ itemId: string; isAvailable: boolean }>({
    debounceMs: 1200,
    maxWaitMs: 4000,
    commitBatch: async (updates) => {
      const res = await setAvailabilityBatchAction(updates);
      return { ok: res.success, error: res.message };
    },
    onBatchSuccess: (updates) => {
      setCommittedAvailability((prev) => {
        const next = { ...prev };
        for (const u of updates) next[u.itemId] = u.isAvailable;
        return next;
      });
    },
    onBatchError: (msg) => {
      toast.error(`No se pudo actualizar disponibilidad: ${msg}`);
    },
  });

  const deleteBatch = useOptimisticBatchQueue<string>({
    debounceMs: 1200,
    maxWaitMs: 4000,
    commitBatch: async (itemIds) => {
      const res = await deleteItemsBatchAction(itemIds);
      return { ok: res.success, error: res.message };
    },
    onBatchError: (msg) => {
      toast.error(`No se pudieron quitar algunos productos: ${msg}`);
    },
  });

  const pendingCount = availabilityBatch.pendingCount + deleteBatch.pendingCount;
  const mergedActivities = useMemo(
    () =>
      [...availabilityBatch.activities, ...deleteBatch.activities].sort(
        (a, b) => b.updatedAt - a.updatedAt
      ),
    [availabilityBatch.activities, deleteBatch.activities]
  );

  const baseAvailabilityMap = useMemo(() => {
    const map = new Map<string, boolean>();
    initialMenu?.categories.forEach((cat) => {
      cat.items.forEach((item) => {
        map.set(item.id, item.id in committedAvailability ? committedAvailability[item.id] : item.isAvailable);
      });
    });
    return map;
  }, [initialMenu, committedAvailability]);

  const categories = initialMenu?.categories || [];
  const rootCategories = useMemo(
    () => categories.filter((c) => !c.parentId),
    [categories]
  );
  const categoryNameById = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );
  const activeSubcategories = useMemo(
    () =>
      selectedCategoryFilter === "All"
        ? []
        : categories.filter((c) => c.parentId === selectedCategoryFilter),
    [categories, selectedCategoryFilter]
  );

  // Extract a flat list of all items, attaching root category & subcategory details + optimistic overlays
  const allItems = useMemo(() => {
    if (!initialMenu) return [];
    const deletedSet = new Set(optimisticDeletedIds);
    const flatItems: (MenuItemData & {
      categoryId: string;
      rootCategoryId: string;
      categoryName: string;
      subcategoryName: string | null;
    })[] = [];
    initialMenu.categories.forEach((cat) => {
      const parent = cat.parentId ? categoryNameById.get(cat.parentId) : null;
      cat.items.forEach((item) => {
        if (deletedSet.has(item.id)) return;
        const nextAvail =
          item.id in optimisticAvailability ? optimisticAvailability[item.id] : item.isAvailable;
        flatItems.push({
          ...item,
          isAvailable: nextAvail,
          categoryId: cat.id,
          rootCategoryId: parent ? parent.id : cat.id,
          categoryName: parent ? parent.name : cat.name,
          subcategoryName: parent ? cat.name : null,
        });
      });
    });
    return flatItems;
  }, [initialMenu, categoryNameById, optimisticAvailability, optimisticDeletedIds]);

  const countsByRootCategory = useMemo(() => {
    const counts: Record<string, number> = {};
    allItems.forEach((item) => {
      counts[item.rootCategoryId] = (counts[item.rootCategoryId] || 0) + 1;
    });
    return counts;
  }, [allItems]);

  const countsByCategoryId = useMemo(() => {
    const counts: Record<string, number> = {};
    allItems.forEach((item) => {
      counts[item.categoryId] = (counts[item.categoryId] || 0) + 1;
    });
    return counts;
  }, [allItems]);

  const selectedRootCategory = useMemo(
    () =>
      selectedCategoryFilter === "All"
        ? null
        : rootCategories.find((c) => c.id === selectedCategoryFilter) ?? null,
    [rootCategories, selectedCategoryFilter]
  );

  // Combine saved reusable modifier groups with any unique modifier groups already created on dishes
  const reusableGroups = useMemo(() => {
    const map = new Map<string, ModifierGroupData>();
    (initialMenu?.reusableModifierGroups ?? []).forEach((g) => {
      const key = g.name.trim().toLowerCase();
      if (key) map.set(key, g);
    });
    allItems.forEach((item) => {
      (item.modifierGroups ?? []).forEach((g) => {
        const key = g.name.trim().toLowerCase();
        if (key && !map.has(key) && g.options.length > 0) {
          map.set(key, {
            ...g,
            id: `derived-${g.id}`,
          });
        }
      });
    });
    return Array.from(map.values());
  }, [initialMenu, allItems]);

  const usageCountByGroupName = useMemo(() => {
    const counts: Record<string, number> = {};
    allItems.forEach((item) => {
      (item.modifierGroups ?? []).forEach((g) => {
        const key = g.name.trim().toLowerCase();
        if (key) {
          counts[key] = (counts[key] || 0) + 1;
        }
      });
    });
    return counts;
  }, [allItems]);

  const hasItemLimit = typeof maxMenuItems === "number" && maxMenuItems > 0;
  const currentItemsCount = allItems.length;
  const isAtItemLimit = hasItemLimit && currentItemsCount >= maxMenuItems;
  const isNearItemLimit = hasItemLimit && !isAtItemLimit && currentItemsCount >= maxMenuItems - 1;
  const remainingItems = hasItemLimit ? Math.max(0, maxMenuItems - currentItemsCount) : null;
  const quotaPercentage = hasItemLimit ? Math.min(100, Math.round((currentItemsCount / maxMenuItems) * 100)) : 0;

  // Filter items
  const filteredItems = useMemo(() => {
    return allItems.filter((item) => {
      const matchesSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesRoot =
        selectedCategoryFilter === "All" || item.rootCategoryId === selectedCategoryFilter;
      const matchesSub =
        selectedSubcategoryFilter === "All" || item.categoryId === selectedSubcategoryFilter;
      return matchesSearch && matchesRoot && matchesSub;
    });
  }, [allItems, searchQuery, selectedCategoryFilter, selectedSubcategoryFilter]);

  const formatCOP = (price: number) =>
    new Intl.NumberFormat("es-CO", {
      style: "currency",
      currency: "COP",
      maximumFractionDigits: 0,
    }).format(price);

  // --- Actions ---

  const handleToggleAvailability = (itemId: string) => {
    const target = allItems.find((i) => i.id === itemId);
    if (!target) return;
    const nextValue = !target.isAvailable;
    const baselineValue = baseAvailabilityMap.get(itemId) ?? target.isAvailable;

    availabilityBatch.enqueue({
      key: itemId,
      label: `${nextValue ? "Activar" : "Agotar"} · ${target.name}`,
      payload: { itemId, isAvailable: nextValue },
      isNoop: () => nextValue === baselineValue,
      applyOptimistic: () => {
        setOptimisticAvailability((prev) => ({ ...prev, [itemId]: nextValue }));
        return () => {
          setOptimisticAvailability((prev) => ({ ...prev, [itemId]: baselineValue }));
        };
      },
    });
  };

  const confirmDeleteItem = () => {
    if (!itemToDelete) return;
    const target = itemToDelete;
    setItemToDelete(null);

    deleteBatch.enqueue({
      key: target.id,
      label: `Quitar de la tienda · ${target.name}`,
      payload: target.id,
      applyOptimistic: () => {
        setOptimisticDeletedIds((prev) =>
          prev.includes(target.id) ? prev : [...prev, target.id]
        );
        return () => {
          setOptimisticDeletedIds((prev) => prev.filter((id) => id !== target.id));
        };
      },
    });
  };

  const handleAddCategory = async (name: string, parentId?: string | null) => {
    if (!initialMenu) return { success: false, message: "Catálogo no encontrado" };
    return addCategoryAction(name, parentId);
  };

  const handleUpdateCategory = async (id: string, name: string) => {
    return updateCategoryAction(id, name);
  };

  const handleDeleteCategory = async (id: string) => {
    return deleteCategoryAction(id);
  };

  const router = useRouter();
  const [isCreatingCatalog, setIsCreatingCatalog] = useState(false);

  const handleCreateDefaultCatalog = async () => {
    setIsCreatingCatalog(true);
    try {
      const res = await createDefaultMenuAction();
      if (res.success) {
        toast.success("Catálogo listo para agregar productos");
        router.refresh();
      } else {
        toast.error(res.message);
      }
    } finally {
      setIsCreatingCatalog(false);
    }
  };

  if (!initialMenu) {
    return (
      <div className={styles.emptyState}>
        <p>Aún no has activado el catálogo para tu tienda.</p>
        <Button
          onClick={handleCreateDefaultCatalog}
          disabled={isCreatingCatalog}
        >
          {isCreatingCatalog ? "Activando..." : "Crear mi catálogo"}
        </Button>
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Catálogo</h1>
          <p className={styles.subtitle}>
            {allItems.length === 0
              ? "Agrega productos, fotos y precios para tu tienda."
              : `${allItems.length} ${allItems.length === 1 ? "producto" : "productos"} en ${rootCategories.length} ${rootCategories.length === 1 ? "categoría" : "categorías"}.`}
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <SyncStatusPill pendingCount={pendingCount} />
          <button
            type="button"
            className={styles.manageCatsBtn}
            onClick={() => setIsMountModalOpen(true)}
            title="Publica productos que ya creaste en la sección Productos"
            style={{ minHeight: 44, padding: "0 14px", fontWeight: 600 }}
          >
            <PackagePlus size={16} />
            <span>
              Agregar existentes
              {unmountedMasterProducts.length > 0 ? ` (${unmountedMasterProducts.length})` : ""}
            </span>
          </button>

          <Link
            href="/dashboard/catalogo/nuevo"
            className={styles.primaryCreateBtn}
            title="Agrega un nuevo producto a tu catálogo"
          >
            <Plus size={17} />
            <span>Nuevo producto</span>
          </Link>
        </div>
      </div>

      <div className={styles.filtersCard}>
        <div className={styles.filtersTopRow}>
          <div className={styles.searchWrapper}>
            <Search size={17} color="#94a3b8" />
            <Input
              aria-label="Buscar productos por nombre"
              placeholder="Buscar por nombre"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={styles.searchInput}
            />
          </div>

          <div className={styles.filterTools}>
            <button
              type="button"
              className={styles.manageCatsBtn}
              onClick={() => setIsCategoryModalOpen(true)}
              title="Gestionar categorías y subcategorías"
            >
              <Settings size={14} /> Categorías
            </button>
            <button
              type="button"
              className={styles.manageCatsBtn}
              onClick={() => setIsReusableModalOpen(true)}
              title="Gestionar opciones reutilizables"
            >
              <Bookmark size={14} /> Opciones ({reusableGroups.length})
            </button>
          </div>
        </div>

        {/* Nivel 1: Categorías principales */}
        <div className={styles.categoryChips} role="group" aria-label="Filtrar por categoría">
          <button
            type="button"
            className={`${styles.chip} ${selectedCategoryFilter === "All" ? styles.chipActive : ""}`}
            onClick={() => {
              setSelectedCategoryFilter("All");
              setSelectedSubcategoryFilter("All");
            }}
          >
            <span>Todos</span>
            <span className={styles.chipCount}>{allItems.length}</span>
          </button>
          {rootCategories.map((cat) => (
            <button
              type="button"
              key={cat.id}
              className={`${styles.chip} ${selectedCategoryFilter === cat.id ? styles.chipActive : ""}`}
              onClick={() => {
                setSelectedCategoryFilter(cat.id);
                setSelectedSubcategoryFilter("All");
              }}
            >
              <span>{cat.name}</span>
              <span className={styles.chipCount}>{countsByRootCategory[cat.id] ?? 0}</span>
            </button>
          ))}
        </div>

        {/* Nivel 2: Subcategorías contextuales (solo si la categoría seleccionada tiene hijas) */}
        {activeSubcategories.length > 0 && selectedRootCategory && (
          <div
            className={styles.subcategoryBar}
            role="group"
            aria-label={`Subcategorías de ${selectedRootCategory.name}`}
          >
            <span className={styles.subcategoryLabel}>
              Subcategorías de {selectedRootCategory.name}:
            </span>
            <button
              type="button"
              className={`${styles.subChip} ${
                selectedSubcategoryFilter === "All" ? styles.subChipActive : ""
              }`}
              onClick={() => setSelectedSubcategoryFilter("All")}
            >
              <span>Todas</span>
              <span className={styles.chipCount}>
                {countsByRootCategory[selectedRootCategory.id] ?? 0}
              </span>
            </button>
            {activeSubcategories.map((sub) => (
              <button
                type="button"
                key={sub.id}
                className={`${styles.subChip} ${
                  selectedSubcategoryFilter === sub.id ? styles.subChipActive : ""
                }`}
                onClick={() =>
                  setSelectedSubcategoryFilter((prev) => (prev === sub.id ? "All" : sub.id))
                }
              >
                <span>{sub.name}</span>
                <span className={styles.chipCount}>{countsByCategoryId[sub.id] ?? 0}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className={styles.tableContainer}>
        <table className={`${styles.table} ${stack.table}`}>
          <thead>
            <tr>
              <th>Producto</th>
              <th>Categoría</th>
              <th>Precio</th>
              <th>Estado</th>
              <th style={{ textAlign: "right" }}>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {filteredItems.length === 0 ? (
              <tr>
                <td colSpan={5} data-wide className={styles.emptyTable}>{allItems.length === 0 ? "Tu catálogo está vacío. Agrega tu primer producto con «Nuevo producto»." : "Ningún producto coincide con tu búsqueda."}</td>
              </tr>
            ) : (
              filteredItems.map(item => (
                <tr key={item.id}>
                  <td data-wide>
                    <div className={styles.itemInfo}>
                      {item.imageUrl ? (
                        <>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={item.imageUrl} alt={item.name} className={styles.itemImage} />
                        </>
                      ) : (
                        <div className={styles.itemImagePlaceholder} aria-hidden="true">
                          <ImageOff size={18} strokeWidth={1.8} />
                        </div>
                      )}
                      <div className={styles.itemTexts}>
                        <span className={styles.itemName}>{item.name}</span>
                        <span className={styles.itemModsCount}>
                          {[
                            item.internalCode ? item.internalCode : null,
                            item.trackInventory
                              ? `Stock: ${item.stockAvailable ?? 0}`
                              : null,
                            (item.images?.length ?? (item.imageUrl ? 1 : 0)) > 1
                              ? `${item.images?.length} fotos`
                              : null,
                            item.details?.recommendations?.length
                              ? `${item.details.recommendations.length} guías`
                              : null,
                            item.modifierGroups && item.modifierGroups.length > 0
                              ? `${item.modifierGroups.length} opciones`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td data-label="Categoría">
                    <div className={styles.catCell}>
                      <span className={styles.catBadge}>{item.categoryName}</span>
                      {item.subcategoryName && (
                        <>
                          <ChevronRight size={13} color="#94a3b8" aria-hidden="true" />
                          <span className={styles.subCatBadge}>{item.subcategoryName}</span>
                        </>
                      )}
                    </div>
                  </td>
                  <td data-label="Precio" className={styles.itemPrice}>
                    {(() => {
                      const pricing = computeProductPricing({
                        price: item.price,
                        compareAtPrice: item.compareAtPrice,
                        discount: item.discount,
                      });
                      return (
                        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                          <span>{formatCOP(pricing.effectivePrice)}</span>
                          {pricing.hasDiscount && pricing.originalPrice && (
                            <span style={{ fontSize: 12, color: "#94A3B8", textDecoration: "line-through" }}>
                              {formatCOP(pricing.originalPrice)} ({pricing.badgeText})
                            </span>
                          )}
                        </div>
                      );
                    })()}
                  </td>
                  <td data-label="Estado">
                    <label className={styles.toggleSwitch}>
                      <input 
                        type="checkbox" 
                        checked={item.isAvailable} 
                        onChange={() => handleToggleAvailability(item.id)}
                      />
                      <span className={styles.slider}></span>
                      <span className={styles.statusLabel}>{item.isAvailable ? "Activo" : "Agotado"}</span>
                      {availabilityBatch.isKeyPending(item.id) && (
                        <Loader2
                          size={13}
                          aria-label="Guardando cambio"
                          style={{ color: "#475569", animation: "spin 0.9s linear infinite" }}
                        />
                      )}
                    </label>
                  </td>
                  <td data-wide>
                    <div className={styles.actionsBox}>
                      <Link
                        href={`/dashboard/catalogo/${item.id}`}
                        className={styles.actionBtn}
                        title="Editar producto"
                        style={{ textDecoration: "none" }}
                      >
                        <Pencil size={16} /> Editar
                      </Link>
                      <button
                        type="button"
                        className={styles.actionBtnDanger}
                        onClick={() => setItemToDelete({ id: item.id, name: item.name })}
                        title="Quitar de la tienda (el producto no se borra)"
                      >
                        <Trash2 size={16} /> Quitar
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {isCategoryModalOpen && (
        <ManageCategoriesModal
          isOpen={true}
          onClose={() => setIsCategoryModalOpen(false)}
          categories={categories}
          onAddCategory={handleAddCategory}
          onUpdateCategory={handleUpdateCategory}
          onDeleteCategory={handleDeleteCategory}
        />
      )}

      {isReusableModalOpen && (
        <ManageReusableGroupsModal
          isOpen={true}
          onClose={() => setIsReusableModalOpen(false)}
          reusableGroups={reusableGroups}
          usageCountByGroupName={usageCountByGroupName}
          onSaveReusableGroup={(group) => saveReusableModifierGroupAction(group)}
          onDeleteReusableGroup={(groupId) => deleteReusableModifierGroupAction(groupId)}
        />
      )}

      <MountFromMasterModal
        open={isMountModalOpen}
        onClose={() => setIsMountModalOpen(false)}
        unmountedProducts={unmountedMasterProducts}
        categories={categories}
      />

      <ConfirmationModal
        isOpen={Boolean(itemToDelete)}
        onClose={() => setItemToDelete(null)}
        onConfirm={confirmDeleteItem}
        title="¿Quitar de tu tienda?"
        message={
          itemToDelete
            ? `«${itemToDelete.name}» dejará de verse en tu tienda. No se borra: sigue en Productos con su inventario y puedes publicarlo otra vez.`
            : ""
        }
        confirmText="Quitar de la tienda"
        cancelText="Cancelar"
        variant="danger"
      />

      <BatchQueueTray
        activities={mergedActivities}
        onFlushNow={() => {
          availabilityBatch.flushNow();
          deleteBatch.flushNow();
        }}
        onDismiss={() => {
          availabilityBatch.clearCompleted();
          deleteBatch.clearCompleted();
        }}
      />
    </div>
  );
}
