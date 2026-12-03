"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  deleteTenantMediaAction,
  listTenantMediaAction,
  type MediaAssetItem,
} from "@/app/actions/storage";
import styles from "./MediaPickerModal.module.css";

interface MediaPickerModalProps {
  open: boolean;
  onClose: () => void;
  /** URLs already attached to the current product so duplicates are prevented. */
  existingUrls: string[];
  /** Remaining image slots available on the current product. */
  maxSelectable: number;
  /** Folder filter hint for cloud gallery (e.g. "catalogo", or "all"). */
  folder?: string;
  /** Called when the user picks local files from their device (deferred upload). */
  onSelectLocalFiles: (files: File[]) => void;
  /** Called when the user confirms existing cloud URLs from their gallery. */
  onSelectCloudUrls: (urls: string[]) => void;
}

export function MediaPickerModal({
  open,
  onClose,
  existingUrls,
  maxSelectable,
  folder = "all",
  onSelectLocalFiles,
  onSelectCloudUrls,
}: MediaPickerModalProps) {
  const [activeTab, setActiveTab] = useState<"local" | "cloud">("local");
  const [assets, setAssets] = useState<MediaAssetItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedUrls, setSelectedUrls] = useState<string[]>([]);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const normalizedExistingSet = useMemo(
    () => new Set(existingUrls.map((u) => u.trim()).filter(Boolean)),
    [existingUrls]
  );

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  async function loadCloudAssets() {
    setIsLoading(true);
    try {
      const res = await listTenantMediaAction(folder);
      if (res.error) {
        toast.error(res.error);
        setAssets([]);
      } else {
        setAssets(res.assets);
      }
    } finally {
      setIsLoading(false);
    }
  }

  function handleTabChange(nextTab: "local" | "cloud") {
    setActiveTab(nextTab);
    if (nextTab === "cloud") {
      void loadCloudAssets();
    }
  }

  function handleCloseModal() {
    setSelectedUrls([]);
    setSearchQuery("");
    setActiveTab("local");
    onClose();
  }

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return assets;
    return assets.filter(
      (item) =>
        item.fileName?.toLowerCase().includes(q) ||
        item.folder.toLowerCase().includes(q) ||
        item.url.toLowerCase().includes(q)
    );
  }, [assets, searchQuery]);

  if (!open) return null;

  function handleLocalFilesChosen(fileList: FileList | File[]) {
    const files = Array.from(fileList).filter((f) => f.type.startsWith("image/"));
    if (files.length === 0) {
      toast.error("Selecciona al menos un archivo de imagen válido (PNG, JPG o WEBP)");
      return;
    }
    onSelectLocalFiles(files.slice(0, maxSelectable));
    handleCloseModal();
  }

  function toggleCloudUrl(url: string) {
    const normalized = url.trim();
    if (normalizedExistingSet.has(normalized)) {
      toast.info("Esta imagen ya está agregada en este producto");
      return;
    }

    setSelectedUrls((prev) => {
      if (prev.includes(normalized)) {
        return prev.filter((item) => item !== normalized);
      }
      if (prev.length >= maxSelectable) {
        toast.error(
          maxSelectable === 1
            ? "Solo queda 1 espacio disponible"
            : `Puedes elegir máximo ${maxSelectable} imágenes más`
        );
        return prev;
      }
      return [...prev, normalized];
    });
  }

  async function handleDeleteAsset(e: React.MouseEvent, asset: MediaAssetItem) {
    e.stopPropagation();
    setDeletingId(asset.id);
    try {
      const res = await deleteTenantMediaAction(asset.id);
      if (!res.success) {
        toast.error(res.message || "No se pudo eliminar la imagen");
        return;
      }
      setAssets((prev) => prev.filter((item) => item.id !== asset.id));
      setSelectedUrls((prev) => prev.filter((url) => url !== asset.url));
      toast.success("Imagen eliminada de tu galería");
    } finally {
      setDeletingId(null);
    }
  }

  function handleConfirmCloud() {
    if (selectedUrls.length === 0) return;
    onSelectCloudUrls(selectedUrls);
    handleCloseModal();
  }

  return (
    <div
      className={styles.backdrop}
      onClick={handleCloseModal}
      role="dialog"
      aria-modal="true"
      aria-labelledby="media-picker-title"
    >
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <div className={styles.headerText}>
            <h2 id="media-picker-title" className={styles.title}>
              Agregar imágenes
            </h2>
            <p className={styles.subtitle}>
              Sube desde tu dispositivo o reutiliza fotos de tu galería en la nube.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCloseModal}
            className={styles.closeBtn}
            aria-label="Cerrar selector de imágenes"
          >
            <X size={20} />
          </button>
        </div>

        <div className={styles.tabsBar} role="tablist" aria-label="Origen de la imagen">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "local"}
            onClick={() => handleTabChange("local")}
            className={`${styles.tabBtn} ${activeTab === "local" ? styles.tabBtnActive : ""}`}
          >
            <Upload size={17} />
            <span>Mi dispositivo</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "cloud"}
            onClick={() => handleTabChange("cloud")}
            className={`${styles.tabBtn} ${activeTab === "cloud" ? styles.tabBtnActive : ""}`}
          >
            <FolderOpen size={17} />
            <span>Mi galería</span>
            {assets.length > 0 && <span className={styles.tabCount}>{assets.length}</span>}
          </button>
        </div>

        <div className={styles.body}>
          {activeTab === "local" ? (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple={maxSelectable > 1}
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    handleLocalFilesChosen(e.target.files);
                  }
                  e.target.value = "";
                }}
                style={{ display: "none" }}
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingOver(true);
                }}
                onDragLeave={() => setIsDraggingOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingOver(false);
                  if (e.dataTransfer.files.length > 0) {
                    handleLocalFilesChosen(e.dataTransfer.files);
                  }
                }}
                className={`${styles.dropZone} ${isDraggingOver ? styles.dropZoneActive : ""}`}
              >
                <div className={styles.dropIconCircle}>
                  <Upload size={24} />
                </div>
                <span className={styles.dropTitle}>
                  {maxSelectable === 1
                    ? "Selecciona una foto de tu dispositivo"
                    : `Selecciona hasta ${maxSelectable} fotos de tu dispositivo`}
                </span>
                <span className={styles.dropHint}>
                  PNG, JPG o WEBP. Si eliges 1 foto podrás ajustar el encuadre al instante.
                </span>
              </button>

              <div className={styles.safeNote}>
                <ShieldCheck size={18} className={styles.safeNoteIcon} />
                <span>
                  Tus fotos se previsualizan localmente y solo se suben a la nube cuando guardes el producto.
                </span>
              </div>
            </>
          ) : (
            <>
              <div className={styles.toolbar}>
                <div className={styles.searchWrap}>
                  <Search size={17} className={styles.searchIcon} />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar por nombre o carpeta..."
                    className={styles.searchInput}
                    aria-label="Buscar en tu galería"
                  />
                </div>
              </div>

              {isLoading ? (
                <div className={styles.grid}>
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div key={idx} className={styles.skeletonCard} />
                  ))}
                </div>
              ) : filteredAssets.length === 0 ? (
                <div className={styles.emptyState}>
                  <ImageIcon size={28} />
                  <p className={styles.emptyTitle}>
                    {searchQuery.trim()
                      ? "No encontramos imágenes con ese nombre"
                      : "Tu galería en la nube aún está vacía"}
                  </p>
                  <p className={styles.emptyDesc}>
                    {searchQuery.trim()
                      ? "Prueba con otro término o sube una foto nueva desde tu dispositivo."
                      : "Las imágenes que subas y guardes en tus productos aparecerán aquí para reutilizarlas."}
                  </p>
                </div>
              ) : (
                <div className={styles.grid}>
                  {filteredAssets.map((asset) => {
                    const isAlreadyAdded = normalizedExistingSet.has(asset.url);
                    const isSelected = selectedUrls.includes(asset.url);

                    return (
                      <div
                        key={asset.id}
                        className={`${styles.assetCard} ${
                          isAlreadyAdded
                            ? styles.assetCardDuplicate
                            : styles.assetCardSelectable
                        } ${isSelected ? styles.assetCardSelected : ""}`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleCloudUrl(asset.url)}
                          disabled={isAlreadyAdded}
                          className={styles.assetThumbBtn}
                          aria-label={
                            isAlreadyAdded
                              ? `${asset.fileName || "Imagen"} ya agregada`
                              : `Seleccionar ${asset.fileName || "imagen"}`
                          }
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={asset.url}
                            alt={asset.fileName || "Imagen de galería"}
                            loading="lazy"
                            className={styles.assetImg}
                          />

                          {isAlreadyAdded ? (
                            <span className={styles.duplicateBadge}>Ya agregada</span>
                          ) : (
                            <span
                              className={`${styles.checkBadge} ${
                                isSelected ? styles.checkBadgeSelected : ""
                              }`}
                            >
                              {isSelected && <Check size={14} strokeWidth={3} />}
                            </span>
                          )}
                        </button>

                        <div className={styles.assetMeta}>
                          <span className={styles.assetName} title={asset.fileName || asset.folder}>
                            {asset.fileName || asset.folder}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteAsset(e, asset)}
                            disabled={deletingId === asset.id}
                            className={styles.deleteAssetBtn}
                            title="Eliminar de la galería en la nube"
                            aria-label={`Eliminar ${asset.fileName || "imagen"} de la galería`}
                          >
                            {deletingId === asset.id ? (
                              <Loader2 size={14} className={styles.spin} />
                            ) : (
                              <Trash2 size={14} />
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        {activeTab === "cloud" && (
          <div className={styles.footer}>
            <span className={styles.footerInfo}>
              {selectedUrls.length === 0
                ? `Puedes elegir hasta ${maxSelectable} ${
                    maxSelectable === 1 ? "imagen" : "imágenes"
                  }`
                : `${selectedUrls.length} ${
                    selectedUrls.length === 1 ? "imagen seleccionada" : "imágenes seleccionadas"
                  }`}
            </span>

            <div className={styles.footerActions}>
              <button type="button" onClick={handleCloseModal} className={styles.cancelBtn}>
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmCloud}
                disabled={selectedUrls.length === 0}
                className={styles.confirmBtn}
              >
                <Check size={16} />
                <span>Usar {selectedUrls.length > 0 ? `(${selectedUrls.length})` : ""}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
