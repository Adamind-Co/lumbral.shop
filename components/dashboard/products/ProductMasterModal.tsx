"use client";

import React, { useEffect, useMemo, useState, useTransition } from "react";
import { Image as ImageIcon, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { MediaPickerModal } from "@/components/dashboard/media/MediaPickerModal";
import { uploadImageAction } from "@/app/actions/storage";
import {
  createMasterProductAction,
  updateMasterProductAction,
} from "@/app/actions/products";
import {
  computeGrossMargin,
  PRODUCT_TYPES,
  UNIT_OF_MEASURE_OPTIONS,
  type MasterProductDTO,
  type ProductType,
  type ProductVariantInput,
  type UnitOfMeasure,
} from "@/lib/modules/products/domain/product.types";
import styles from "./ProductMasterModal.module.css";

interface ProductMasterModalProps {
  open: boolean;
  onClose: () => void;
  suggestedCode: string;
  editingProduct: MasterProductDTO | null;
  onSaved: (product: MasterProductDTO, mode: "create" | "update") => void;
}

interface VariantDraftRow {
  id?: string;
  sku: string;
  title: string;
  barcode: string;
  unitCost: string;
  price: string;
  isDefault: boolean;
}

const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  GOOD: "Producto físico",
  SERVICE: "Servicio",
  KIT: "Combo / Kit",
};

const UOM_LABELS: Record<UnitOfMeasure, string> = {
  UND: "Unidad (UND)",
  KG: "Kilogramo (KG)",
  GR: "Gramo (GR)",
  LT: "Litro (LT)",
  ML: "Mililitro (ML)",
  MT: "Metro (MT)",
  CAJA: "Caja (CAJA)",
  PAQ: "Paquete (PAQ)",
};

function formatCOP(amount: number): string {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

export function ProductMasterModal({
  open,
  onClose,
  suggestedCode,
  editingProduct,
  onSaved,
}: ProductMasterModalProps) {
  const [isPending, startTransition] = useTransition();
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isMediaPickerOpen, setIsMediaPickerOpen] = useState(false);

  const [internalCode, setInternalCode] = useState("");
  const [barcode, setBarcode] = useState("");
  const [name, setName] = useState("");
  const [brand, setBrand] = useState("");
  const [productType, setProductType] = useState<ProductType>("GOOD");
  const [unitOfMeasure, setUnitOfMeasure] = useState<UnitOfMeasure>("UND");
  const [unitCost, setUnitCost] = useState("0");
  const [basePrice, setBasePrice] = useState("0");
  const [taxRate, setTaxRate] = useState("0");
  const [shortDescription, setShortDescription] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState<string>("");

  const [hasMultipleVariants, setHasMultipleVariants] = useState(false);
  const [variantRows, setVariantRows] = useState<VariantDraftRow[]>([]);

  useEffect(() => {
    if (!open) return;

    if (editingProduct) {
      setInternalCode(editingProduct.internalCode);
      setBarcode(editingProduct.barcode ?? "");
      setName(editingProduct.name);
      setBrand(editingProduct.brand ?? "");
      setProductType(editingProduct.productType);
      setUnitOfMeasure(editingProduct.unitOfMeasure);
      setUnitCost(String(editingProduct.unitCost));
      setBasePrice(String(editingProduct.basePrice));
      setTaxRate(String(editingProduct.taxRate));
      setShortDescription(editingProduct.shortDescription ?? "");
      setDescription(editingProduct.description ?? "");
      setImageUrl(editingProduct.imageUrl ?? "");

      const activeVariants = editingProduct.variants.filter((v) => v.isActive);
      const multiple =
        activeVariants.length > 1 ||
        (activeVariants.length === 1 && !activeVariants[0].isDefault);
      setHasMultipleVariants(multiple);
      setVariantRows(
        activeVariants.map((v) => ({
          id: v.id,
          sku: v.sku,
          title: v.title,
          barcode: v.barcode ?? "",
          unitCost: v.unitCost !== null ? String(v.unitCost) : "",
          price: v.price !== null ? String(v.price) : "",
          isDefault: v.isDefault,
        }))
      );
    } else {
      setInternalCode(suggestedCode);
      setBarcode("");
      setName("");
      setBrand("");
      setProductType("GOOD");
      setUnitOfMeasure("UND");
      setUnitCost("0");
      setBasePrice("0");
      setTaxRate("0");
      setShortDescription("");
      setDescription("");
      setImageUrl("");
      setHasMultipleVariants(false);
      setVariantRows([]);
    }
  }, [open, editingProduct, suggestedCode]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isMediaPickerOpen && !isPending && !isUploadingImage) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, isMediaPickerOpen, isPending, isUploadingImage, onClose]);

  const margin = useMemo(() => {
    return computeGrossMargin(Number(unitCost) || 0, Number(basePrice) || 0);
  }, [unitCost, basePrice]);

  if (!open) return null;

  const handleToggleMultiVariants = (enabled: boolean) => {
    setHasMultipleVariants(enabled);
    if (enabled && variantRows.length === 0) {
      const prefix = internalCode.trim() || suggestedCode || "PRD";
      setVariantRows([
        {
          sku: `${prefix}-V1`,
          title: "Estándar",
          barcode: barcode,
          unitCost: "",
          price: "",
          isDefault: true,
        },
      ]);
    }
  };

  const handleAddVariantRow = () => {
    const prefix = internalCode.trim() || suggestedCode || "PRD";
    const nextIdx = variantRows.length + 1;
    setVariantRows((prev) => [
      ...prev,
      {
        sku: `${prefix}-V${nextIdx}`,
        title: `Variante ${nextIdx}`,
        barcode: "",
        unitCost: "",
        price: "",
        isDefault: prev.length === 0,
      },
    ]);
  };

  const handleLocalUpload = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setIsUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await uploadImageAction(formData, "catalogo");
      if ("error" in res && res.error) {
        toast.error(res.error);
        return;
      }
      if ("publicUrl" in res && res.publicUrl) {
        setImageUrl(res.publicUrl);
        toast.success("Imagen subida correctamente.");
      }
    } catch {
      toast.error("No se pudo subir la imagen.");
    } finally {
      setIsUploadingImage(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const variantsPayload: ProductVariantInput[] | undefined = hasMultipleVariants
      ? variantRows.map((row, idx) => ({
          id: row.id,
          sku: row.sku,
          title: row.title,
          barcode: row.barcode || null,
          unitCost: row.unitCost !== "" ? Number(row.unitCost) : null,
          price: row.price !== "" ? Number(row.price) : null,
          isDefault: idx === 0 || row.isDefault,
          isActive: true,
        }))
      : undefined;

    const payload = {
      internalCode: internalCode.trim() || undefined,
      barcode: barcode.trim() || null,
      name: name.trim(),
      brand: brand.trim() || null,
      productType,
      unitOfMeasure,
      unitCost: Number(unitCost) || 0,
      basePrice: Number(basePrice) || 0,
      taxRate: Number(taxRate) || 0,
      shortDescription: shortDescription.trim() || null,
      description: description.trim() || null,
      imageUrl: imageUrl.trim() || null,
      images: imageUrl.trim() ? [imageUrl.trim()] : [],
      variants: variantsPayload,
    };

    startTransition(async () => {
      const result = editingProduct
        ? await updateMasterProductAction(editingProduct.id, payload)
        : await createMasterProductAction(payload);

      if (!result.success || !result.product) {
        toast.error(result.message);
        return;
      }

      toast.success(result.message);
      onSaved(result.product, editingProduct ? "update" : "create");
      onClose();
    });
  };

  return (
    <>
      <div className={styles.backdrop}>
        <div
          className={styles.modal}
          role="dialog"
          aria-modal="true"
          aria-label={editingProduct ? "Editar producto" : "Nuevo producto"}
        >
          <div className={styles.header}>
            <div>
              <h2 className={styles.title}>
                {editingProduct ? "Editar producto" : "Nuevo producto"}
              </h2>
              <p className={styles.subtitle}>
                Crea y administra la ficha de tu producto: código, precios, presentaciones e imagen.
              </p>
            </div>
            <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="Cerrar">
              <X size={18} />
            </button>
          </div>

          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", overflow: "hidden" }}>
            <div className={styles.body}>
              <div className={styles.section}>
                <h3 className={styles.sectionTitle}>Identificación</h3>
                <div className={styles.grid3}>
                  <div className={styles.field}>
                    <label className={styles.label} htmlFor="pm-code">
                      Código interno
                    </label>
                    <input
                      id="pm-code"
                      className={`${styles.input} ${styles.monoInput}`}
                      value={internalCode}
                      onChange={(e) => setInternalCode(e.target.value)}
                      placeholder="PRD-0001"
                      required
                    />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label} htmlFor="pm-barcode">
                      Código de barras <span className={styles.hint}>(Opcional)</span>
                    </label>
                    <input
                      id="pm-barcode"
                      className={`${styles.input} ${styles.monoInput}`}
                      value={barcode}
                      onChange={(e) => setBarcode(e.target.value)}
                      placeholder="7701234567890"
                    />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label} htmlFor="pm-brand">
                      Marca <span className={styles.hint}>(Opcional)</span>
                    </label>
                    <input
                      id="pm-brand"
                      className={styles.input}
                      value={brand}
                      onChange={(e) => setBrand(e.target.value)}
                      placeholder="Ej. Nike, Propia"
                    />
                  </div>
                </div>

                <div className={styles.grid3}>
                  <div className={styles.field} style={{ gridColumn: "span 2" }}>
                    <label className={styles.label} htmlFor="pm-name">
                      Nombre / Descripción principal
                    </label>
                    <input
                      id="pm-name"
                      className={styles.input}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ej. Café Molido Origen Huila 500g"
                      required
                    />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label} htmlFor="pm-uom">
                      Unidad de medida
                    </label>
                    <select
                      id="pm-uom"
                      className={styles.select}
                      value={unitOfMeasure}
                      onChange={(e) => setUnitOfMeasure(e.target.value as UnitOfMeasure)}
                    >
                      {UNIT_OF_MEASURE_OPTIONS.map((u) => (
                        <option key={u} value={u}>
                          {UOM_LABELS[u]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className={styles.grid2}>
                  <div className={styles.field}>
                    <label className={styles.label} htmlFor="pm-type">
                      Tipo de artículo
                    </label>
                    <select
                      id="pm-type"
                      className={styles.select}
                      value={productType}
                      onChange={(e) => setProductType(e.target.value as ProductType)}
                    >
                      {PRODUCT_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {PRODUCT_TYPE_LABELS[t]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label} htmlFor="pm-short-desc">
                      Descripción corta <span className={styles.hint}>(Opcional)</span>
                    </label>
                    <input
                      id="pm-short-desc"
                      className={styles.input}
                      value={shortDescription}
                      onChange={(e) => setShortDescription(e.target.value)}
                      placeholder="Resumen breve para factura o listado"
                    />
                  </div>
                </div>
              </div>

              <div className={styles.section}>
                <h3 className={styles.sectionTitle}>Precios y Costos Unitarios</h3>
                <div className={styles.grid3}>
                  <div className={styles.field}>
                    <label className={styles.label} htmlFor="pm-cost">
                      Costo unitario (COP)
                    </label>
                    <input
                      id="pm-cost"
                      type="number"
                      min="0"
                      step="0.01"
                      className={styles.input}
                      value={unitCost}
                      onChange={(e) => setUnitCost(e.target.value)}
                    />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label} htmlFor="pm-price">
                      Precio unitario base (COP)
                    </label>
                    <input
                      id="pm-price"
                      type="number"
                      min="0"
                      step="0.01"
                      className={styles.input}
                      value={basePrice}
                      onChange={(e) => setBasePrice(e.target.value)}
                      required
                    />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label} htmlFor="pm-tax">
                      IVA / Impuesto (%)
                    </label>
                    <input
                      id="pm-tax"
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      className={styles.input}
                      value={taxRate}
                      onChange={(e) => setTaxRate(e.target.value)}
                    />
                  </div>
                </div>

                <div className={styles.marginBox}>
                  <span>Utilidad bruta estimada por {unitOfMeasure}:</span>
                  <span
                    className={
                      margin.profit >= 0 ? styles.marginValuePositive : styles.marginValueNegative
                    }
                  >
                    {formatCOP(margin.profit)} ({margin.marginPercent}%)
                  </span>
                </div>
              </div>

              <div className={styles.section}>
                <h3 className={styles.sectionTitle}>Presentaciones / Variantes</h3>
                <label className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>Tiene varias tallas, colores o tamaños</div>
                    <div className={styles.toggleDesc}>
                      Actívalo si vendes este producto en diferentes presentaciones.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={hasMultipleVariants}
                    onChange={(e) => handleToggleMultiVariants(e.target.checked)}
                  />
                </label>

                {hasMultipleVariants && (
                  <div className={styles.variantList}>
                    {variantRows.map((row, idx) => (
                      <div key={row.id ?? `v-${idx}`} className={styles.variantRow}>
                        <input
                          className={`${styles.input} ${styles.monoInput}`}
                          placeholder="SKU"
                          value={row.sku}
                          onChange={(e) =>
                            setVariantRows((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, sku: e.target.value } : item
                              )
                            )
                          }
                          required
                        />
                        <input
                          className={styles.input}
                          placeholder="Título (ej. Rojo / M)"
                          value={row.title}
                          onChange={(e) =>
                            setVariantRows((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, title: e.target.value } : item
                              )
                            )
                          }
                          required
                        />
                        <input
                          className={`${styles.input} ${styles.monoInput}`}
                          placeholder="Cod. barras"
                          value={row.barcode}
                          onChange={(e) =>
                            setVariantRows((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, barcode: e.target.value } : item
                              )
                            )
                          }
                        />
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          className={styles.input}
                          placeholder="Costo"
                          value={row.unitCost}
                          onChange={(e) =>
                            setVariantRows((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, unitCost: e.target.value } : item
                              )
                            )
                          }
                        />
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          className={styles.input}
                          placeholder="Precio"
                          value={row.price}
                          onChange={(e) =>
                            setVariantRows((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, price: e.target.value } : item
                              )
                            )
                          }
                        />
                        <button
                          type="button"
                          className={styles.iconDangerBtn}
                          disabled={variantRows.length <= 1}
                          onClick={() =>
                            setVariantRows((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label="Eliminar variante"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    ))}
                    <div>
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        onClick={handleAddVariantRow}
                      >
                        <Plus size={15} />
                        Agregar variante
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className={styles.section}>
                <h3 className={styles.sectionTitle}>Imagen y Descripción Detallada</h3>
                <div className={styles.imageRow}>
                  {imageUrl ? (
                    <img src={imageUrl} alt={name || "Producto"} className={styles.imagePreview} />
                  ) : (
                    <div className={styles.imagePlaceholder}>
                      <ImageIcon size={22} />
                    </div>
                  )}
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      disabled={isUploadingImage}
                      onClick={() => setIsMediaPickerOpen(true)}
                    >
                      <ImageIcon size={15} />
                      {isUploadingImage ? "Subiendo imagen..." : "Elegir o subir imagen"}
                    </button>
                    {imageUrl && (
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        onClick={() => setImageUrl("")}
                      >
                        Quitar imagen
                      </button>
                    )}
                  </div>
                </div>

                <div className={styles.field}>
                  <label className={styles.label} htmlFor="pm-desc">
                    Descripción completa <span className={styles.hint}>(Opcional)</span>
                  </label>
                  <textarea
                    id="pm-desc"
                    className={styles.textarea}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Especificaciones, ficha técnica o notas del producto..."
                  />
                </div>
              </div>
            </div>

            <div className={styles.footer}>
              <button type="button" className={styles.secondaryBtn} onClick={onClose}>
                Cancelar
              </button>
              <button
                type="submit"
                className={styles.primaryBtn}
                disabled={isPending || isUploadingImage}
              >
                {isPending
                  ? "Guardando..."
                  : editingProduct
                  ? "Guardar cambios"
                  : "Crear producto"}
              </button>
            </div>
          </form>
        </div>
      </div>

      <MediaPickerModal
        open={isMediaPickerOpen}
        onClose={() => setIsMediaPickerOpen(false)}
        existingUrls={imageUrl ? [imageUrl] : []}
        maxSelectable={1}
        folder="catalogo"
        onSelectLocalFiles={handleLocalUpload}
        onSelectCloudUrls={(urls) => {
          if (urls[0]) setImageUrl(urls[0]);
        }}
      />
    </>
  );
}
