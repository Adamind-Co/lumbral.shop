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
  DEFAULT_PRODUCT_IMAGE_FRAME,
  productImageExportSize,
  type ProductImageFrame,
} from "@/lib/catalog/crop-geometry";
import { toCanvasSafeImageUrl } from "@/lib/client-image";
import styles from "./ProductEditorPage.module.css";

interface ProductImageCropperModalProps {
  srcUrl: string;
  fileName: string;
  onClose: () => void;
  onConfirmUpload: (file: File) => Promise<void>;
  /** Card ratio of the active storefront template: the photo is cropped to exactly this */
  frame?: ProductImageFrame;
}

/** How empty space around a "fit" photo is filled: its own background color, or a blurred copy */
type FrameFill = { kind: "solid"; color: string } | { kind: "blur" };

/**
 * Samples the photo's outer border. Product shots on a plain studio background (white, gray,
 * pastel) get a seamless solid fill in that same color; busy photos get a soft blurred fill.
 */
function detectFrameFill(img: HTMLImageElement): FrameFill {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return { kind: "blur" };
  ctx.drawImage(img, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);

  const border = 3;
  const samples: Array<[number, number, number]> = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (x >= border && x < size - border && y >= border && y < size - border) continue;
      const i = (y * size + x) * 4;
      // Transparent pixels (PNG cut-outs) read as white, the usual product backdrop
      const a = data[i + 3] / 255;
      samples.push([
        data[i] * a + 255 * (1 - a),
        data[i + 1] * a + 255 * (1 - a),
        data[i + 2] * a + 255 * (1 - a),
      ]);
    }
  }

  const mean = [0, 1, 2].map((c) => samples.reduce((sum, px) => sum + px[c], 0) / samples.length);
  const deviation = Math.max(
    ...[0, 1, 2].map((c) =>
      Math.sqrt(samples.reduce((sum, px) => sum + (px[c] - mean[c]) ** 2, 0) / samples.length)
    )
  );

  if (deviation > 14) return { kind: "blur" };
  const [r, g, b] = mean.map((v) => Math.round(v));
  return { kind: "solid", color: `rgb(${r}, ${g}, ${b})` };
}

export function ProductImageCropperModal({
  srcUrl,
  fileName,
  onClose,
  onConfirmUpload,
  frame = DEFAULT_PRODUCT_IMAGE_FRAME,
}: ProductImageCropperModalProps) {
  const targetAspect = frame.width / frame.height;
  const exportSize = productImageExportSize(frame);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  // Same-origin copy of srcUrl, safe to draw on the export canvas
  const [canvasSrc, setCanvasSrc] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [fill, setFill] = useState<FrameFill>({ kind: "blur" });
  const [hasDragged, setHasDragged] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef<{
    clientX: number;
    clientY: number;
    startPanX: number;
    startPanY: number;
  } | null>(null);

  // Parent passes an inline onClose; keep it in a ref so the image is not re-fetched on every render
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    let revoke = () => {};

    const fail = (err?: unknown) => {
      if (cancelled) return;
      console.error("Crop source failed to load:", err);
      toast.error("No se pudo cargar la imagen para ajustar el encuadre.");
      onCloseRef.current();
    };

    toCanvasSafeImageUrl(srcUrl)
      .then((safe) => {
        revoke = safe.revoke;
        if (cancelled) {
          safe.revoke();
          return;
        }
        const img = new window.Image();
        img.onload = () => {
          if (cancelled) return;
          const w = img.naturalWidth || 800;
          const h = img.naturalHeight || 600;
          setCanvasSrc(safe.url);
          setFill(detectFrameFill(img));
          setNaturalSize({ w, h });
          // Open with the whole product visible: nothing is cut unless the merchant zooms in
          setZoom(computeCropGeometry(w, h, 1, 0, 0, targetAspect).fitZoom);
          setPan({ x: 0, y: 0 });
        };
        img.onerror = fail;
        img.src = safe.url;
      })
      .catch(fail);

    return () => {
      cancelled = true;
      revoke();
    };
  }, [srcUrl, targetAspect]);

  const geo = naturalSize
    ? computeCropGeometry(naturalSize.w, naturalSize.h, zoom, pan.x, pan.y, targetAspect)
    : null;
  const showsFill = !!geo && (geo.wRel < 0.999 || geo.hRel < 0.999);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!geo) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    setHasDragged(true);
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
      dragStartRef.current.startPanY + deltaY,
      targetAspect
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
      pan.y,
      targetAspect
    );
    setZoom(Math.max(nextGeo.fitZoom, Math.min(3, nextZoom)));
    setPan({ x: nextGeo.clampedPanX, y: nextGeo.clampedPanY });
  };

  const handleApply = async () => {
    if (!naturalSize || !geo || !canvasSrc) return;
    setIsSaving(true);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new window.Image();
        el.onload = () => resolve(el);
        el.onerror = (err) => reject(err);
        el.src = canvasSrc;
      });

      const { width: outW, height: outH } = exportSize;
      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("No se pudo inicializar el lienzo");

      if (showsFill && fill.kind === "blur") {
        const coverGeo = computeCropGeometry(naturalSize.w, naturalSize.h, 1, 0, 0, targetAspect);
        ctx.save();
        ctx.filter = "blur(22px) brightness(0.9)";
        const bgW = coverGeo.wRel * outW * 1.08;
        const bgH = coverGeo.hRel * outH * 1.08;
        ctx.drawImage(img, (outW - bgW) / 2, (outH - bgH) / 2, bgW, bgH);
        ctx.restore();
      } else {
        ctx.fillStyle = fill.kind === "solid" ? fill.color : "#FFFFFF";
        ctx.fillRect(0, 0, outW, outH);
      }

      const drawW = geo.wRel * outW;
      const drawH = geo.hRel * outH;
      const drawX = (geo.leftPct / 100) * outW;
      const drawY = (geo.topPct / 100) * outH;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, drawX, drawY, drawW, drawH);

      const blob = await new Promise<Blob | null>((resolve) =>
        // Lossless hand-off: the server does the single lossy encode (avoids JPEG→AVIF generation loss)
        canvas.toBlob((b) => resolve(b), "image/png")
      );
      if (!blob) throw new Error("No se pudo generar la imagen");

      const baseName = fileName.replace(/\.[^/.]+$/, "") || "producto";
      const croppedFile = new File([blob], `${baseName}-${frame.label.replace(":", "x")}.png`, {
        type: "image/png",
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
              Así se verá en la tarjeta de tu tienda ({frame.label}). Acerca con el zoom solo si
              quieres recortar.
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
            style={{
              aspectRatio: `${frame.width} / ${frame.height}`,
              background: showsFill && fill.kind === "solid" ? fill.color : undefined,
            }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            {geo && canvasSrc && showsFill && fill.kind === "blur" && (
              // Same blurred backdrop the export draws, so the preview matches the result
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={canvasSrc}
                alt=""
                aria-hidden="true"
                draggable={false}
                style={{
                  position: "absolute",
                  inset: "-6%",
                  width: "112%",
                  height: "112%",
                  objectFit: "cover",
                  filter: "blur(14px) brightness(0.9)",
                  pointerEvents: "none",
                }}
              />
            )}
            {geo && canvasSrc && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={canvasSrc}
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
            {!hasDragged && (
              <div className={styles.cropDragBadge}>
                <Move size={13} />
                <span>Arrastra para mover</span>
              </div>
            )}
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
              <span>Llenar marco</span>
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
