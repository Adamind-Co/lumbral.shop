export const PRODUCT_IMAGE_ASPECT_RATIO = 4 / 3;
export const PRODUCT_IMAGE_EXPORT_WIDTH = 1200;
export const PRODUCT_IMAGE_EXPORT_HEIGHT = 900;

/** Long side of the exported product photo, in pixels */
export const PRODUCT_IMAGE_EXPORT_LONG_SIDE = 1200;

/** Card aspect ratio of the active storefront template (e.g. 1:1 for pet-market) */
export interface ProductImageFrame {
  width: number;
  height: number;
  label: string;
}

export const DEFAULT_PRODUCT_IMAGE_FRAME: ProductImageFrame = { width: 4, height: 3, label: "4:3" };

/** Export canvas size for a frame, keeping the long side at PRODUCT_IMAGE_EXPORT_LONG_SIDE */
export function productImageExportSize(frame: ProductImageFrame): { width: number; height: number } {
  const ratio = frame.width / frame.height;
  return ratio >= 1
    ? { width: PRODUCT_IMAGE_EXPORT_LONG_SIDE, height: Math.round(PRODUCT_IMAGE_EXPORT_LONG_SIDE / ratio) }
    : { width: Math.round(PRODUCT_IMAGE_EXPORT_LONG_SIDE * ratio), height: PRODUCT_IMAGE_EXPORT_LONG_SIDE };
}

export interface CropGeometry {
  wRel: number;
  hRel: number;
  leftPct: number;
  topPct: number;
  clampedPanX: number;
  clampedPanY: number;
  fitZoom: number;
}

/**
 * Computes normalized 4:3 crop geometry shared between CSS live preview and HTML5 <canvas> export.
 */
export function computeCropGeometry(
  naturalWidth: number,
  naturalHeight: number,
  zoom: number,
  panX: number,
  panY: number,
  targetAspect = PRODUCT_IMAGE_ASPECT_RATIO
): CropGeometry {
  const safeW = Math.max(1, naturalWidth);
  const safeH = Math.max(1, naturalHeight);
  const imgAspect = safeW / safeH;

  const coverRatioW = Math.max(1, imgAspect / targetAspect);
  const coverRatioH = Math.max(1, targetAspect / imgAspect);
  const fitZoom = Number((1 / Math.max(coverRatioW, coverRatioH)).toFixed(4));

  const safeZoom = Math.max(fitZoom, Math.min(3, zoom));
  const wRel = coverRatioW * safeZoom;
  const hRel = coverRatioH * safeZoom;

  const maxPanX = wRel > 1 ? (wRel - 1) / 2 : 0;
  const maxPanY = hRel > 1 ? (hRel - 1) / 2 : 0;

  const clampedPanX = Math.max(-maxPanX, Math.min(maxPanX, panX));
  const clampedPanY = Math.max(-maxPanY, Math.min(maxPanY, panY));

  const leftPct = (0.5 - wRel / 2 + clampedPanX) * 100;
  const topPct = (0.5 - hRel / 2 + clampedPanY) * 100;

  return {
    wRel,
    hRel,
    leftPct,
    topPct,
    clampedPanX,
    clampedPanY,
    fitZoom,
  };
}
