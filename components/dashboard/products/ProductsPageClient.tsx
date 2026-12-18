"use client";

import React, { useMemo, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  Edit3,
  Loader2,
  Package,
  Plus,
  Search,
  Store,
  Unlink,
} from "lucide-react";
import { toast } from "sonner";
import {
  setStatusBatchProductsAction,
  unpublishBatchFromCatalogAction,
} from "@/app/actions/products";
import { useOptimisticBatchQueue } from "@/lib/client/use-optimistic-queue";
import { SyncStatusPill } from "@/components/dashboard/SyncStatusPill";
import { BatchQueueTray } from "@/components/dashboard/BatchQueueTray";
import {
  computeGrossMargin,
  type MasterProductDTO,
  type ProductListSummary,
  type ProductStatus,
} from "@/lib/modules/products/domain/product.types";
import type { CatalogOptionCategory } from "@/lib/modules/products/ports/product.repository.port";
import { ProductMasterModal } from "./ProductMasterModal";
import { PublishToCatalogModal } from "./PublishToCatalogModal";
import styles from "./ProductsPageClient.module.css";

interface ProductsPageClientProps {
  initialProducts: MasterProductDTO[];
  initialSummary: ProductListSummary;
  suggestedCode: string;
  catalogCategories: CatalogOptionCategory[];
}

type FilterMode = "ALL" | "PUBLISHED" | "UNPUBLISHED" | "ARCHIVED";

function formatCOP(amount: number): string {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

function recomputeSummary(products: MasterProductDTO[]): ProductListSummary {
  const active = products.filter((p) => p.status === "ACTIVE");
  return {
    total: active.length,
    publishedCount: active.filter((p) => p.catalogPublications.length > 0).length,
    masterOnlyCount: active.filter((p) => p.catalogPublications.length === 0).length,
    trackedCount: active.filter((p) => p.trackInventory).length,
    archivedCount: products.filter((p) => p.status === "ARCHIVED").length,
  };
}

export function ProductsPageClient({
  initialProducts,
  initialSummary,
  suggestedCode,
  catalogCategories,
}: ProductsPageClientProps) {
  const [products, setProducts] = useState<MasterProductDTO[]>(initialProducts);
  const [committedStatusMap, setCommittedStatusMap] = useState<Record<string, ProductStatus>>(
    () => Object.fromEntries(initialProducts.map((p) => [p.id, p.status]))
  );
  const [nextCode, setNextCode] = useState(suggestedCode);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterMode, setFilterMode] = useState<FilterMode>("ALL");

  const unpublishBatch = useOptimisticBatchQueue<{ productId: string; catalogId: string }>({
    debounceMs: 1200,
    maxWaitMs: 4000,
    commitBatch: async (links) => {
      const res = await unpublishBatchFromCatalogAction(links);
      return { ok: res.success, error: res.message };
    },
    onBatchError: (message) => {
      toast.error(`No se pudieron desmontar algunos productos: ${message}`);
    },
  });

  const archiveBatch = useOptimisticBatchQueue<{ productId: string; status: ProductStatus }>({
    debounceMs: 1200,
    maxWaitMs: 4000,
    commitBatch: async (updates) => {
      const res = await setStatusBatchProductsAction(updates);
      return { ok: res.success, error: res.message };
    },
    onBatchSuccess: (updates) => {
      setCommittedStatusMap((prev) => {
        const next = { ...prev };
        for (const u of updates) next[u.productId] = u.status;
        return next;
      });
    },
    onBatchError: (message) => {
      toast.error(`No se pudo actualizar el estado de algunos productos: ${message}`);
    },
  });

  const pendingCount = unpublishBatch.pendingCount + archiveBatch.pendingCount;
  const mergedActivities = useMemo(
    () =>
      [...unpublishBatch.activities, ...archiveBatch.activities].sort(
        (a, b) => b.updatedAt - a.updatedAt
      ),
    [unpublishBatch.activities, archiveBatch.activities]
  );

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<MasterProductDTO | null>(null);
  const [publishingProduct, setPublishingProduct] = useState<MasterProductDTO | null>(null);

  const summary = useMemo(
    () => (products === initialProducts ? initialSummary : recomputeSummary(products)),
    [products, initialProducts, initialSummary]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (filterMode === "ARCHIVED") {
        if (p.status !== "ARCHIVED") return false;
      } else {
        if (p.status !== "ACTIVE") return false;
        if (filterMode === "PUBLISHED" && p.catalogPublications.length === 0) return false;
        if (filterMode === "UNPUBLISHED" && p.catalogPublications.length > 0) return false;
      }

      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.internalCode.toLowerCase().includes(q) ||
        (p.barcode && p.barcode.toLowerCase().includes(q)) ||
        (p.brand && p.brand.toLowerCase().includes(q)) ||
        p.variants.some((v) => v.sku.toLowerCase().includes(q))
      );
    });
  }, [products, searchQuery, filterMode]);

  const handleProductSaved = (saved: MasterProductDTO, mode: "create" | "update") => {
    setProducts((prev) => {
      if (mode === "create") {
        return [saved, ...prev];
      }
      return prev.map((p) => (p.id === saved.id ? saved : p));
    });
    setCommittedStatusMap((prev) => ({ ...prev, [saved.id]: saved.status }));
    if (mode === "create") {
      const match = /^PRD-(\d+)$/.exec(saved.internalCode);
      if (match) {
        const nextNum = Number(match[1]) + 1;
        setNextCode(`PRD-${String(nextNum).padStart(4, "0")}`);
      }
    }
  };

  const handleUnpublish = (product: MasterProductDTO) => {
    const pub = product.catalogPublications[0];
    if (!pub) return;

    const previousPublications = product.catalogPublications;
    unpublishBatch.enqueue({
      key: product.id,
      label: `Desmontar · ${product.name}`,
      payload: { productId: product.id, catalogId: pub.catalogId },
      applyOptimistic: () => {
        setProducts((prev) =>
          prev.map((p) => (p.id === product.id ? { ...p, catalogPublications: [] } : p))
        );
        return () => {
          setProducts((prev) =>
            prev.map((p) =>
              p.id === product.id ? { ...p, catalogPublications: previousPublications } : p
            )
          );
        };
      },
    });
  };

  const handleToggleArchive = (product: MasterProductDTO) => {
    const previousStatus = product.status;
    const targetStatus: ProductStatus = previousStatus === "ARCHIVED" ? "ACTIVE" : "ARCHIVED";
    const baselineStatus = committedStatusMap[product.id] ?? previousStatus;

    archiveBatch.enqueue({
      key: product.id,
      label: `${targetStatus === "ARCHIVED" ? "Archivar" : "Restaurar"} · ${product.name}`,
      payload: { productId: product.id, status: targetStatus },
      isNoop: () => targetStatus === baselineStatus,
      applyOptimistic: () => {
        setProducts((prev) =>
          prev.map((p) => (p.id === product.id ? { ...p, status: targetStatus } : p))
        );
        return () => {
          setProducts((prev) =>
            prev.map((p) => (p.id === product.id ? { ...p, status: baselineStatus } : p))
          );
        };
      },
    });
  };

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Productos</h1>
          <p className={styles.subtitle}>
            Administra tus productos con su código, costo y precio, y decide cuáles publicar en tu tienda.
          </p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <SyncStatusPill pendingCount={pendingCount} />
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={() => {
              setEditingProduct(null);
              setIsFormOpen(true);
            }}
          >
            <Plus size={18} />
            Nuevo producto
          </button>
        </div>
      </div>

      <div className={styles.kpiGrid}>
        <button
          type="button"
          className={`${styles.kpiCard} ${styles.kpiCardButton} ${
            filterMode === "ALL" ? styles.kpiCardActive : ""
          }`}
          onClick={() => setFilterMode("ALL")}
        >
          <span className={styles.kpiLabel}>Productos activos</span>
          <span className={styles.kpiValue}>{summary.total}</span>
        </button>
        <button
          type="button"
          className={`${styles.kpiCard} ${styles.kpiCardButton} ${
            filterMode === "PUBLISHED" ? styles.kpiCardActive : ""
          }`}
          onClick={() => setFilterMode("PUBLISHED")}
        >
          <span className={styles.kpiLabel}>Publicados en tienda</span>
          <span className={styles.kpiValue}>{summary.publishedCount}</span>
        </button>
        <button
          type="button"
          className={`${styles.kpiCard} ${styles.kpiCardButton} ${
            filterMode === "UNPUBLISHED" ? styles.kpiCardActive : ""
          }`}
          onClick={() => setFilterMode("UNPUBLISHED")}
        >
          <span className={styles.kpiLabel}>Solo en lista (sin publicar)</span>
          <span className={styles.kpiValue}>{summary.masterOnlyCount}</span>
        </button>
        <button
          type="button"
          className={`${styles.kpiCard} ${styles.kpiCardButton} ${
            filterMode === "ARCHIVED" ? styles.kpiCardActive : ""
          }`}
          onClick={() => setFilterMode("ARCHIVED")}
        >
          <span className={styles.kpiLabel}>Archivados</span>
          <span className={styles.kpiValue}>{summary.archivedCount}</span>
        </button>
      </div>

      <div className={styles.filtersCard}>
        <div className={styles.filtersTopRow}>
          <div className={styles.searchWrapper}>
            <Search size={16} color="#64748b" />
            <input
              type="search"
              className={styles.searchInput}
              placeholder="Buscar por código, código de barras, nombre o marca..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className={styles.chipRow}>
            <button
              type="button"
              className={`${styles.chip} ${filterMode === "ALL" ? styles.chipActive : ""}`}
              onClick={() => setFilterMode("ALL")}
            >
              Activos ({summary.total})
            </button>
            <button
              type="button"
              className={`${styles.chip} ${filterMode === "PUBLISHED" ? styles.chipActive : ""}`}
              onClick={() => setFilterMode("PUBLISHED")}
            >
              En tienda ({summary.publishedCount})
            </button>
            <button
              type="button"
              className={`${styles.chip} ${filterMode === "UNPUBLISHED" ? styles.chipActive : ""}`}
              onClick={() => setFilterMode("UNPUBLISHED")}
            >
              Sin publicar ({summary.masterOnlyCount})
            </button>
            <button
              type="button"
              className={`${styles.chip} ${filterMode === "ARCHIVED" ? styles.chipActive : ""}`}
              onClick={() => setFilterMode("ARCHIVED")}
            >
              Archivados ({summary.archivedCount})
            </button>
          </div>
        </div>
      </div>

      {filteredProducts.length === 0 ? (
        <div className={styles.emptyState}>
          <Package size={34} color="#94a3b8" />
          <div style={{ fontWeight: 700, color: "#0f172a" }}>
            {products.length === 0
              ? "Aún no tienes productos registrados"
              : "Ningún producto coincide con este filtro"}
          </div>
          <p style={{ margin: 0, fontSize: "0.875rem", color: "#64748b", maxWidth: 440 }}>
            Registra tus productos con su código interno, costo y precio. Después decides cuáles publicar en tu catálogo o controlar en inventario.
          </p>
          {products.length === 0 && (
            <button
              type="button"
              className={styles.primaryBtn}
              style={{ marginTop: 6 }}
              onClick={() => {
                setEditingProduct(null);
                setIsFormOpen(true);
              }}
            >
              <Plus size={17} />
              Crear primer producto
            </button>
          )}
        </div>
      ) : (
        <div className={styles.tableCard}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Producto / Código</th>
                <th>Unidad</th>
                <th>Costo unit.</th>
                <th>Precio venta</th>
                <th>Margen</th>
                <th>Estado en tienda</th>
                <th style={{ textAlign: "right" }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filteredProducts.map((product) => {
                const margin = computeGrossMargin(product.unitCost, product.basePrice);
                const activeVariants = product.variants.filter((v) => v.isActive);
                const pub = product.catalogPublications[0];

                return (
                  <tr key={product.id}>
                    <td>
                      <div className={styles.productCell}>
                        {product.imageUrl ? (
                          <>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={product.imageUrl}
                              alt={product.name}
                              className={styles.thumb}
                            />
                          </>
                        ) : (
                          <div className={styles.thumbPlaceholder}>
                            <Package size={18} />
                          </div>
                        )}
                        <div>
                          <div className={styles.productName}>{product.name}</div>
                          <div className={styles.codeMeta}>
                            {product.internalCode}
                            {product.barcode ? ` · EAN ${product.barcode}` : ""}
                            {activeVariants.length > 1 ? ` · ${activeVariants.length} presentaciones` : ""}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>{product.unitOfMeasure}</td>
                    <td style={{ fontVariantNumeric: "tabular-nums" }}>
                      {formatCOP(product.unitCost)}
                    </td>
                    <td style={{ fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
                      {formatCOP(product.basePrice)}
                    </td>
                    <td
                      style={{
                        fontWeight: 600,
                        fontVariantNumeric: "tabular-nums",
                        color: margin.profit >= 0 ? "#047857" : "#b91c1c",
                      }}
                    >
                      {margin.marginPercent}%
                    </td>
                    <td>
                      <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                        {product.status === "ARCHIVED" ? (
                          <span className={`${styles.badge} ${styles.badgeArchived}`}>Archivado</span>
                        ) : pub ? (
                          <span className={`${styles.badge} ${styles.badgeCatalog}`}>
                            En tienda · {pub.categoryName}
                          </span>
                        ) : (
                          <span className={`${styles.badge} ${styles.badgeMasterOnly}`}>
                            Sin publicar
                          </span>
                        )}
                        {(unpublishBatch.isKeyPending(product.id) ||
                          archiveBatch.isKeyPending(product.id)) && (
                          <Loader2
                            size={13}
                            aria-label="Cambio en cola"
                            style={{ color: "#475569", animation: "spin 0.9s linear infinite" }}
                          />
                        )}
                      </div>
                    </td>
                    <td>
                      <div className={styles.actionsCell}>
                        <button
                          type="button"
                          className={styles.actionBtn}
                          onClick={() => {
                            setEditingProduct(product);
                            setIsFormOpen(true);
                          }}
                        >
                          <Edit3 size={14} />
                          Editar
                        </button>

                        {product.status === "ACTIVE" &&
                          (pub ? (
                            <button
                              type="button"
                              className={styles.actionBtn}
                              onClick={() => handleUnpublish(product)}
                              title="Desmontar del catálogo sin borrar el producto"
                            >
                              <Unlink size={14} />
                              Desmontar
                            </button>
                          ) : (
                            <button
                              type="button"
                              className={styles.actionBtn}
                              onClick={() => setPublishingProduct(product)}
                            >
                              <Store size={14} />
                              Montar
                            </button>
                          ))}

                        <button
                          type="button"
                          className={styles.actionBtn}
                          onClick={() => handleToggleArchive(product)}
                          title={
                            product.status === "ARCHIVED"
                              ? "Restaurar producto"
                              : "Archivar producto"
                          }
                        >
                          {product.status === "ARCHIVED" ? (
                            <ArchiveRestore size={14} />
                          ) : (
                            <Archive size={14} />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ProductMasterModal
        open={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        suggestedCode={nextCode}
        editingProduct={editingProduct}
        onSaved={handleProductSaved}
      />

      <PublishToCatalogModal
        open={Boolean(publishingProduct)}
        onClose={() => setPublishingProduct(null)}
        product={publishingProduct}
        categories={catalogCategories}
        onPublished={(updated) =>
          setProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
        }
      />

      <BatchQueueTray
        activities={mergedActivities}
        onFlushNow={() => {
          unpublishBatch.flushNow();
          archiveBatch.flushNow();
        }}
        onDismiss={() => {
          unpublishBatch.clearCompleted();
          archiveBatch.clearCompleted();
        }}
      />
    </div>
  );
}
