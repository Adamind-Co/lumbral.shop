"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Maximize2,
  Move,
  Check,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import {
  computeCropGeometry,
  PRODUCT_IMAGE_EXPORT_WIDTH,
  PRODUCT_IMAGE_EXPORT_HEIGHT,
} from "@/lib/catalog/crop-geometry";
import styles from "./ProductEditorPage.module.css";

interface ProductImageCropperModalProps {
  srcUrl: string;
  fileName: string;
  onClose: () => void;
  onConfirmUpload: (file: File) => Promise<void>;
}

export function ProductImageCropperModal({
  srcUrl,
  fileName,
  onClose,
  onConfirmUpload,
}: ProductImageCropperModalProps) {
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef<{
    clientX: number;
    clientY: number;
    startPanX: number;
    startPanY: number;
  } | null>(null);

  useEffect(() => {
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      setNaturalSize({
        w: img.naturalWidth || 800,
        h: img.naturalHeight || 600,
      });
    };
    img.onerror = () => {
      toast.error("No se pudo cargar la imagen para ajustar el encuadre.");
      onClose();
    };
    img.src = srcUrl;
  }, [srcUrl, onClose]);

  const geo = naturalSize
    ? computeCropGeometry(naturalSize.w, naturalSize.h, zoom, pan.x, pan.y)
    : null;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!geo) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      startPanX: geo.clampedPanX,
      startPanY: geo.clampedPanY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current || !stageRef.current || !naturalSize) return;
    const rect = stageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const deltaX = (e.clientX - dragStartRef.current.clientX) / rect.width;
    const deltaY = (e.clientY - dragStartRef.current.clientY) / rect.height;

    const nextGeo = computeCropGeometry(
      naturalSize.w,
      naturalSize.h,
      zoom,
      dragStartRef.current.startPanX + deltaX,
      dragStartRef.current.startPanY + deltaY
    );
    setPan({ x: nextGeo.clampedPanX, y: nextGeo.clampedPanY });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDragging) {
      setIsDragging(false);
      dragStartRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const handleZoomChange = (nextZoom: number) => {
    if (!naturalSize) return;
    const nextGeo = computeCropGeometry(
      naturalSize.w,
      naturalSize.h,
      nextZoom,
      pan.x,
      pan.y
    );
    setZoom(Math.max(nextGeo.fitZoom, Math.min(3, nextZoom)));
    setPan({ x: nextGeo.clampedPanX, y: nextGeo.clampedPanY });
  };

  const handleApply = async () => {
    if (!naturalSize || !geo) return;
    setIsSaving(true);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new window.Image();
        el.crossOrigin = "anonymous";
        el.onload = () => resolve(el);
        el.onerror = (err) => reject(err);
        el.src = srcUrl;
      });

      const canvas = document.createElement("canvas");
      canvas.width = PRODUCT_IMAGE_EXPORT_WIDTH;
      canvas.height = PRODUCT_IMAGE_EXPORT_HEIGHT;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("No se pudo inicializar el lienzo");

      if (geo.wRel < 0.999 || geo.hRel < 0.999) {
        const coverGeo = computeCropGeometry(naturalSize.w, naturalSize.h, 1, 0, 0);
        ctx.save();
        ctx.filter = "blur(22px) brightness(0.9)";
        const bgW = coverGeo.wRel * PRODUCT_IMAGE_EXPORT_WIDTH * 1.08;
        const bgH = coverGeo.hRel * PRODUCT_IMAGE_EXPORT_HEIGHT * 1.08;
        const bgX = (PRODUCT_IMAGE_EXPORT_WIDTH - bgW) / 2;
        const bgY = (PRODUCT_IMAGE_EXPORT_HEIGHT - bgH) / 2;
        ctx.drawImage(img, bgX, bgY, bgW, bgH);
        ctx.restore();
      } else {
        ctx.fillStyle = "#F8FAFC";
        ctx.fillRect(0, 0, PRODUCT_IMAGE_EXPORT_WIDTH, PRODUCT_IMAGE_EXPORT_HEIGHT);
      }

      const drawW = geo.wRel * PRODUCT_IMAGE_EXPORT_WIDTH;
      const drawH = geo.hRel * PRODUCT_IMAGE_EXPORT_HEIGHT;
      const drawX = (geo.leftPct / 100) * PRODUCT_IMAGE_EXPORT_WIDTH;
      const drawY = (geo.topPct / 100) * PRODUCT_IMAGE_EXPORT_HEIGHT;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, drawX, drawY, drawW, drawH);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/jpeg", 0.92)
      );
      if (!blob) throw new Error("No se pudo generar la imagen");

      const baseName = fileName.replace(/\.[^/.]+$/, "") || "producto";
      const croppedFile = new File([blob], `${baseName}-4x3.jpg`, {
        type: "image/jpeg",
      });

      await onConfirmUpload(croppedFile);
      onClose();
    } catch (err) {
      console.error(err);
      toast.error("No se pudo guardar el encuadre de la imagen");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className={styles.cropBackdrop} role="dialog" aria-modal="true" aria-label="Ajustar encuadre de foto">
      <div className={styles.cropDialog}>
        <div className={styles.cropHeader}>
          <div>
            <h3 className={styles.cropTitle}>Ajustar encuadre de la foto</h3>
            <p className={styles.cropHint}>
              Arrastra la imagen o usa el zoom para centrar tu producto.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar editor de imagen"
            className={styles.iconCircleBtn}
          >
            <X size={18} />
          </button>
        </div>

        <div className={styles.cropStageWrap}>
          <div
            ref={stageRef}
            className={styles.cropStage}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            {geo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={srcUrl}
                alt="Vista previa de recorte"
                draggable={false}
                style={{
                  position: "absolute",
                  width: `${geo.wRel * 100}%`,
                  height: `${geo.hRel * 100}%`,
                  left: `${geo.leftPct}%`,
                  top: `${geo.topPct}%`,
                  maxWidth: "none",
                  userSelect: "none",
                  pointerEvents: "none",
                }}
              />
            )}
            <div className={styles.cropDragBadge}>
              <Move size={13} />
              <span>Arrastra para mover</span>
            </div>
          </div>
        </div>

        <div className={styles.cropControls}>
          <div className={styles.zoomRow}>
            <button
              type="button"
              onClick={() => handleZoomChange(zoom - 0.15)}
              aria-label="Alejar"
              className={styles.secondaryBtnSmall}
            >
              <ZoomOut size={16} />
            </button>
            <input
              type="range"
              min={geo?.fitZoom ?? 0.5}
              max={3}
              step={0.02}
              value={zoom}
              onChange={(e) => handleZoomChange(Number(e.target.value))}
              aria-label="Nivel de zoom"
              className={styles.zoomSlider}
            />
            <button
              type="button"
              onClick={() => handleZoomChange(zoom + 0.15)}
              aria-label="Acercar"
              className={styles.secondaryBtnSmall}
            >
              <ZoomIn size={16} />
            </button>
          </div>

          <div className={styles.cropQuickBtns}>
            <button
              type="button"
              onClick={() => {
                if (!geo) return;
                setZoom(geo.fitZoom);
                setPan({ x: 0, y: 0 });
              }}
              className={styles.secondaryBtnSmall}
            >
              <Maximize2 size={14} />
              <span>Ver completa</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              className={styles.secondaryBtnSmall}
            >
              <RotateCcw size={14} />
              <span>Centrar</span>
            </button>
          </div>
        </div>

        <div className={styles.cropFooter}>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className={styles.secondaryBtn}
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleApply}
            disabled={isSaving || !geo}
            className={styles.primaryBtn}
          >
            {isSaving ? <Loader2 size={16} className={styles.spin} /> : <Check size={16} />}
            <span>{isSaving ? "Guardando foto..." : "Aplicar encuadre"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
