"use client";

import React, { useRef, useState } from "react";
import { Image as ImageIcon, Loader2, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { compressImageForUpload } from "@/lib/client-image";
import { uploadImageAction } from "@/app/actions/storage";
import { updateCategoryCoverAction } from "@/app/actions/menu";
import styles from "./MobileLandingEditor.module.css";

export interface LandingCategoryItem {
  id: string;
  name: string;
  imageUrl: string | null;
}

interface CategoryCoversPanelProps {
  categories: LandingCategoryItem[];
  onUpdated: (categoryId: string, imageUrl: string | null) => void;
}

/**
 * Panel para editar la imagen cover de cada categoría raíz directamente desde /landing.
 */
export function CategoryCoversPanel({
  categories,
  onUpdated,
}: CategoryCoversPanelProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const targetCatIdRef = useRef<string | null>(null);

  const handlePickFile = (catId: string) => {
    targetCatIdRef.current = catId;
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    const catId = targetCatIdRef.current;
    e.target.value = "";
    if (!rawFile || !catId) return;

    setBusyId(catId);
    try {
      const file = await compressImageForUpload(rawFile, { maxWidth: 1200, quality: 0.84 });
      const fd = new FormData();
      fd.append("file", file);

      const uploadRes = await uploadImageAction(fd, "category");
      if (uploadRes.error || !uploadRes.publicUrl) {
        toast.error(uploadRes.error || "No se pudo subir la imagen");
        return;
      }

      const saveRes = await updateCategoryCoverAction(catId, uploadRes.publicUrl);
      if (!saveRes.success) {
        toast.error(saveRes.message);
        return;
      }

      onUpdated(catId, uploadRes.publicUrl);
      toast.success("Portada de categoría guardada");
    } catch {
      toast.error("Error al actualizar portada de categoría");
    } finally {
      setBusyId(null);
      targetCatIdRef.current = null;
    }
  };

  const handleRemove = async (catId: string) => {
    setBusyId(catId);
    try {
      const res = await updateCategoryCoverAction(catId, null);
      if (!res.success) {
        toast.error(res.message);
        return;
      }
      onUpdated(catId, null);
      toast.success("Portada eliminada");
    } catch {
      toast.error("Error al eliminar la portada");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className={styles.panel}>
      <div>
        <h2 className={styles.panelTitle}>Portadas de categorías</h2>
        <p className={styles.panelHint}>
          Personaliza la imagen que aparece en las tarjetas de categoría de tu tienda. Los cambios se guardan al instante.
        </p>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className={styles.hiddenInput}
        onChange={handleFileChange}
      />

      {categories.length === 0 ? (
        <div
          style={{
            padding: "24px 16px",
            borderRadius: 12,
            border: "1px dashed #D6CFC2",
            textAlign: "center",
            color: "#5F6B64",
            fontSize: "0.85rem",
          }}
        >
          Aún no tienes categorías creadas en tu catálogo.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {categories.map((cat) => {
            const isBusy = busyId === cat.id;
            return (
              <div
                key={cat.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  padding: "10px 12px",
                  borderRadius: 12,
                  border: "1px solid #E5DDD0",
                  background: "#FFFFFF",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                  <div
                    style={{
                      width: 56,
                      height: 44,
                      borderRadius: 8,
                      background: "#ECEFF1",
                      overflow: "hidden",
                      flexShrink: 0,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "#64748B",
                    }}
                  >
                    {cat.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={cat.imageUrl}
                        alt={cat.name}
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                      />
                    ) : (
                      <ImageIcon size={18} />
                    )}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: "0.88rem",
                        fontWeight: 700,
                        color: "#111512",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {cat.name}
                    </div>
                    <div style={{ fontSize: "0.75rem", color: "#5F6B64" }}>
                      {cat.imageUrl ? "Imagen personalizada" : "Usa foto de artículo o iniciales"}
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                  <button
                    type="button"
                    className={styles.uploadBtn}
                    style={{ minHeight: 36, padding: "6px 10px", fontSize: "0.78rem" }}
                    disabled={isBusy}
                    onClick={() => handlePickFile(cat.id)}
                  >
                    {isBusy ? <Loader2 size={15} className={styles.spin} /> : <Upload size={15} />}
                    <span>{cat.imageUrl ? "Cambiar" : "Subir"}</span>
                  </button>

                  {cat.imageUrl && (
                    <button
                      type="button"
                      className={styles.dangerIconBtn}
                      style={{ width: 36, height: 36 }}
                      aria-label={`Quitar portada de ${cat.name}`}
                      disabled={isBusy}
                      onClick={() => handleRemove(cat.id)}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
