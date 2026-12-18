"use client";

import React, { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Package, Search, Store, X } from "lucide-react";
import { toast } from "sonner";
import { publishBatchToCatalogAction } from "@/app/actions/products";
import type {
  MasterProductDTO,
  StockPolicy,
} from "@/lib/modules/products/domain/product.types";
import modalStyles from "@/components/dashboard/products/ProductMasterModal.module.css";

interface CategoryOption {
  id: string;
  name: string;
  parentId?: string | null;
}

interface MountFromMasterModalProps {
  open: boolean;
  onClose: () => void;
  unmountedProducts: MasterProductDTO[];
  categories: CategoryOption[];
}

const STOCK_POLICIES: Array<{ value: StockPolicy; label: string }> = [
  { value: "IGNORE", label: "No restringir por stock" },
  { value: "SHOW_OOS_BADGE", label: "Mostrar Agotado si stock es 0" },
  { value: "HIDE_WHEN_OOS", label: "Ocultar automáticamente si stock es 0" },
  { value: "ALLOW_BACKORDER", label: "Permitir bajo pedido si stock es 0" },
];

function formatCOP(amount: number): string {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

export function MountFromMasterModal({
  open,
  onClose,
  unmountedProducts,
  categories,
}: MountFromMasterModalProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [query, setQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [stockPolicy, setStockPolicy] = useState<StockPolicy>("IGNORE");

  const categoryLabels = useMemo(() => {
    const byId = new Map(categories.map((c) => [c.id, c]));
    return categories.map((c) => {
      const parent = c.parentId ? byId.get(c.parentId) : undefined;
      return {
        id: c.id,
        label: parent ? `${parent.name} › ${c.name}` : c.name,
      };
    });
  }, [categories]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return unmountedProducts;
    return unmountedProducts.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.internalCode.toLowerCase().includes(q) ||
        (p.barcode && p.barcode.toLowerCase().includes(q))
    );
  }, [unmountedProducts, query]);

  if (!open) return null;

  const targetCategoryId = categoryId || categories[0]?.id || "";

  const toggleProduct = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleMount = () => {
    if (!targetCategoryId) {
      toast.error("Crea primero al menos una categoría en tu catálogo.");
      return;
    }
    if (selectedIds.size === 0) {
      toast.error("Selecciona al menos un producto del maestro.");
      return;
    }

    const payload = Array.from(selectedIds).map((productId) => ({
      productId,
      input: {
        categoryId: targetCategoryId,
        stockPolicy,
        isAvailable: true,
      },
    }));

    startTransition(async () => {
      const res = await publishBatchToCatalogAction(payload);
      if (!res.success) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      setSelectedIds(new Set());
      onClose();
      router.refresh();
    });
  };

  return (
    <div className={modalStyles.backdrop} onClick={onClose}>
      <div
        className={modalStyles.modal}
        role="dialog"
        aria-modal="true"
        aria-label="Montar productos desde el maestro"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={modalStyles.header}>
          <div>
            <h2 className={modalStyles.title}>Montar productos desde tu Maestro</h2>
            <p className={modalStyles.subtitle}>
              Selecciona productos ya creados en tu maestro ERP para publicarlos en este catálogo.
            </p>
          </div>
          <button type="button" className={modalStyles.closeBtn} onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        <div className={modalStyles.body}>
          {unmountedProducts.length === 0 ? (
            <div style={{ textAlign: "center", padding: "28px 12px", color: "#64748b" }}>
              <Package size={32} style={{ marginBottom: 8, opacity: 0.6 }} />
              <div style={{ fontWeight: 600, color: "#0f172a" }}>
                Todos tus productos activos ya están montados en el catálogo
              </div>
              <p style={{ fontSize: "0.85rem", margin: "6px 0 0" }}>
                Crea nuevos artículos en <strong>Productos</strong> para verlos aquí disponibles.
              </p>
            </div>
          ) : (
            <>
              <div className={modalStyles.grid2}>
                <div className={modalStyles.field}>
                  <label className={modalStyles.label} htmlFor="mount-cat">
                    Categoría destino
                  </label>
                  <select
                    id="mount-cat"
                    className={modalStyles.select}
                    value={targetCategoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                  >
                    {categoryLabels.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className={modalStyles.field}>
                  <label className={modalStyles.label} htmlFor="mount-policy">
                    Política frente al stock
                  </label>
                  <select
                    id="mount-policy"
                    className={modalStyles.select}
                    value={stockPolicy}
                    onChange={(e) => setStockPolicy(e.target.value as StockPolicy)}
                  >
                    {STOCK_POLICIES.map((sp) => (
                      <option key={sp.value} value={sp.value}>
                        {sp.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  border: "1px solid #cbd5e1",
                  borderRadius: 9,
                  padding: "0 12px",
                  background: "#f8fafc",
                }}
              >
                <Search size={16} color="#64748b" />
                <input
                  type="search"
                  placeholder="Buscar por código interno o nombre..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  style={{
                    border: "none",
                    background: "transparent",
                    padding: "9px 0",
                    width: "100%",
                    outline: "none",
                    fontSize: "0.875rem",
                  }}
                />
              </div>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                  maxHeight: 300,
                  overflowY: "auto",
                }}
              >
                {filtered.map((p) => {
                  const isSelected = selectedIds.has(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => toggleProduct(p.id)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 12,
                        padding: "10px 12px",
                        borderRadius: 10,
                        border: isSelected ? "1.5px solid #4f46e5" : "1px solid #e2e8f0",
                        background: isSelected ? "#eef2ff" : "#ffffff",
                        cursor: "pointer",
                        textAlign: "left",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <div
                          style={{
                            width: 20,
                            height: 20,
                            borderRadius: 6,
                            border: isSelected ? "none" : "1.5px solid #cbd5e1",
                            background: isSelected ? "#4f46e5" : "#ffffff",
                            color: "#ffffff",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            flexShrink: 0,
                          }}
                        >
                          {isSelected && <Check size={13} strokeWidth={3} />}
                        </div>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: "0.875rem", color: "#0f172a" }}>
                            {p.name}
                          </div>
                          <div
                            style={{
                              fontSize: "0.75rem",
                              color: "#64748b",
                              fontFamily: "monospace",
                            }}
                          >
                            {p.internalCode} · Stock: {p.stockAvailable} {p.unitOfMeasure}
                          </div>
                        </div>
                      </div>
                      <div style={{ fontWeight: 700, fontSize: "0.85rem", color: "#0f172a" }}>
                        {formatCOP(p.basePrice)}
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        <div className={modalStyles.footer}>
          <button type="button" className={modalStyles.secondaryBtn} onClick={onClose}>
            Cancelar
          </button>
          <button
            type="button"
            className={modalStyles.primaryBtn}
            disabled={isPending || selectedIds.size === 0 || categories.length === 0}
            onClick={handleMount}
          >
            <Store size={16} />
            {isPending
              ? "Montando..."
              : `Montar ${selectedIds.size > 0 ? `(${selectedIds.size})` : "seleccionados"}`}
          </button>
        </div>
      </div>
    </div>
  );
}
