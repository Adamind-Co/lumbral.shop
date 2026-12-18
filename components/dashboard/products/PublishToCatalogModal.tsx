"use client";

import React, { useEffect, useState, useTransition } from "react";
import { X } from "lucide-react";
import { toast } from "sonner";
import { publishProductToCatalogAction } from "@/app/actions/products";
import type {
  MasterProductDTO,
  StockPolicy,
} from "@/lib/modules/products/domain/product.types";
import type { CatalogOptionCategory } from "@/lib/modules/products/ports/product.repository.port";
import styles from "./ProductMasterModal.module.css";

interface PublishToCatalogModalProps {
  open: boolean;
  onClose: () => void;
  product: MasterProductDTO | null;
  categories: CatalogOptionCategory[];
  onPublished: (product: MasterProductDTO) => void;
}

const STOCK_POLICY_LABELS: Record<StockPolicy, string> = {
  IGNORE: "No restringir por stock (siempre disponible)",
  SHOW_OOS_BADGE: "Mostrar etiqueta Agotado cuando stock sea 0",
  HIDE_WHEN_OOS: "Ocultar automáticamente si stock llega a 0",
  ALLOW_BACKORDER: "Permitir pedido sin stock (bajo pedido)",
};

export function PublishToCatalogModal({
  open,
  onClose,
  product,
  categories,
  onPublished,
}: PublishToCatalogModalProps) {
  const [isPending, startTransition] = useTransition();
  const [categoryId, setCategoryId] = useState("");
  const [displayPrice, setDisplayPrice] = useState("");
  const [stockPolicy, setStockPolicy] = useState<StockPolicy>("IGNORE");

  useEffect(() => {
    if (!open || !product) return;
    const currentPub = product.catalogPublications[0];
    setCategoryId(currentPub?.categoryId ?? categories[0]?.id ?? "");
    setDisplayPrice(
      currentPub?.displayPrice !== null && currentPub?.displayPrice !== undefined
        ? String(currentPub.displayPrice)
        : String(product.basePrice)
    );
    setStockPolicy(currentPub?.stockPolicy ?? "IGNORE");
  }, [open, product, categories]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isPending) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, isPending, onClose]);

  if (!open || !product) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryId) {
      toast.error("Primero crea al menos una categoría en tu catálogo.");
      return;
    }

    startTransition(async () => {
      const res = await publishProductToCatalogAction(product.id, {
        categoryId,
        displayPrice: displayPrice !== "" ? Number(displayPrice) : product.basePrice,
        stockPolicy,
        isAvailable: true,
      });

      if (!res.success || !res.product) {
        toast.error(res.message);
        return;
      }

      toast.success(res.message);
      onPublished(res.product);
      onClose();
    });
  };

  return (
    <div className={styles.backdrop}>
      <div
        className={`${styles.modal} ${styles.modalCompact}`}
        role="dialog"
        aria-modal="true"
        aria-label="Montar producto en catálogo"
      >
        <div className={styles.header}>
          <div>
            <h2 className={styles.title}>Montar en catálogo</h2>
            <p className={styles.subtitle}>
              {product.internalCode} · {product.name}
            </p>
          </div>
          <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className={styles.body}>
            {categories.length === 0 ? (
              <p style={{ fontSize: "0.875rem", color: "#b91c1c", margin: 0 }}>
                Tu catálogo aún no tiene categorías. Ve a la sección <strong>Catálogo</strong> y crea una categoría para poder montar este producto.
              </p>
            ) : (
              <>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="pub-cat">
                    Categoría del catálogo
                  </label>
                  <select
                    id="pub-cat"
                    className={styles.select}
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    required
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.parentName ? `${cat.parentName} › ${cat.name}` : cat.name} ({cat.catalogName})
                      </option>
                    ))}
                  </select>
                </div>

                <div className={styles.field}>
                  <label className={styles.label} htmlFor="pub-price">
                    Precio en catálogo (COP)
                    <span className={styles.hint}>Base maestro: ${product.basePrice}</span>
                  </label>
                  <input
                    id="pub-price"
                    type="number"
                    min="0"
                    step="0.01"
                    className={styles.input}
                    value={displayPrice}
                    onChange={(e) => setDisplayPrice(e.target.value)}
                  />
                </div>

                <div className={styles.field}>
                  <label className={styles.label} htmlFor="pub-policy">
                    Política frente al inventario
                  </label>
                  <select
                    id="pub-policy"
                    className={styles.select}
                    value={stockPolicy}
                    onChange={(e) => setStockPolicy(e.target.value as StockPolicy)}
                  >
                    {(Object.keys(STOCK_POLICY_LABELS) as StockPolicy[]).map((key) => (
                      <option key={key} value={key}>
                        {STOCK_POLICY_LABELS[key]}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}
          </div>

          <div className={styles.footer}>
            <button type="button" className={styles.secondaryBtn} onClick={onClose}>
              Cancelar
            </button>
            <button
              type="submit"
              className={styles.primaryBtn}
              disabled={isPending || categories.length === 0}
            >
              {isPending ? "Montando..." : "Confirmar en catálogo"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
