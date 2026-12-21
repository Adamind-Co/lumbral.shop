import sharp, { type OutputInfo } from "sharp";

export class InvalidImageError extends Error {
  constructor(message = "El archivo no es una imagen válida o está dañado.") {
    super(message);
    this.name = "InvalidImageError";
  }
}

export interface OptimizeImageInput {
  body: Buffer;
  mimeType: string;
  ext: string;
  fileName: string;
  folder: string;
}

export interface OptimizeImageResult {
  body: Buffer;
  mimeType: string;
  ext: string;
  fileName: string;
  sizeBytes: number;
  optimized: boolean;
}

const SUPPORTED_RASTER_FORMATS = new Set(["jpeg", "png", "webp", "gif"]);

const FOLDER_MAX_WIDTH: Record<string, number> = {
  "payment-methods": 800,
  "template-previews": 1400,
  "landing-popup": 1400,
  "landing-hero": 1920,
  "landing-slides": 1920,
  category: 1400,
  catalogo: 1600,
  logos: 800,
  logo: 800,
  cover: 1920,
};

const DEFAULT_MAX_WIDTH = 1600;

/**
 * Size-budgeted AVIF: pick the highest quality whose file fits AVIF_TARGET_MAX_BYTES,
 * never going below AVIF_MIN_QUALITY (image quality wins over the budget).
 *
 * Measured on detailed 1200px product photos: q70 = 213-242 KB, q55 = 125-137 KB,
 * q50 = 104-113 KB at ~33 dB PSNR, which matches WebP q75 at ~180-200 KB.
 * Simple images (flat backgrounds, logos) stay at AVIF_MAX_QUALITY well under the budget.
 * sharp encodes AVIF with 4:4:4 chroma by default, so saturated colors and text edges stay crisp.
 */
const AVIF_TARGET_MAX_BYTES = 120 * 1024;
const AVIF_MAX_QUALITY = 64;
const AVIF_MIN_QUALITY = 55;
/** Cheap encoder speed used only to measure size while searching the quality */
const AVIF_PROBE_EFFORT = 2;
/** Final encode: slower but smaller and sharper than the probe at the same quality */
const AVIF_EFFORT = 4;

/** Folders whose images are cropped to an exact frame instead of only capped in width */
const FOLDER_EXACT_FRAME: Record<string, { width: number; height: number }> = {
  // Open Graph / WhatsApp link preview (1.91:1)
  share: { width: 1200, height: 630 },
};

function normalizeFolder(folder: string): string {
  return folder.replace(/^\/+|\/+$/g, "").toLowerCase();
}

function resolveMaxWidth(folder: string): number {
  return FOLDER_MAX_WIDTH[normalizeFolder(folder)] ?? DEFAULT_MAX_WIDTH;
}

function replaceExtension(fileName: string, newExt: string): string {
  const trimmed = fileName.trim();
  if (!trimmed) return `image.${newExt}`;
  return /\.[^/.]+$/.test(trimmed)
    ? trimmed.replace(/\.[^/.]+$/, `.${newExt}`)
    : `${trimmed}.${newExt}`;
}

interface RawImage {
  data: Buffer;
  info: OutputInfo;
}

function encodeAvif(raw: RawImage, quality: number, effort: number): Promise<Buffer> {
  return sharp(raw.data, {
    raw: { width: raw.info.width, height: raw.info.height, channels: raw.info.channels },
  })
    .avif({ quality, effort })
    .toBuffer();
}

/**
 * Binary-searches the highest quality in [AVIF_MIN_QUALITY, AVIF_MAX_QUALITY] that fits the
 * byte budget using fast probe encodes, then does one final high-effort encode at that quality
 * (which comes out the same size or smaller than its probe).
 */
async function encodeAvifWithinBudget(raw: RawImage): Promise<Buffer> {
  const fitsBudget = async (quality: number) =>
    (await encodeAvif(raw, quality, AVIF_PROBE_EFFORT)).length <= AVIF_TARGET_MAX_BYTES;

  let quality = AVIF_MIN_QUALITY;
  if (await fitsBudget(AVIF_MAX_QUALITY)) {
    quality = AVIF_MAX_QUALITY;
  } else {
    let lo = AVIF_MIN_QUALITY;
    let hi = AVIF_MAX_QUALITY - 1;
    while (lo <= hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (await fitsBudget(mid)) {
        quality = mid;
        lo = mid + 2; // 2-step granularity keeps the search to ~3 probes
      } else {
        hi = mid - 2;
      }
    }
  }

  return encodeAvif(raw, quality, AVIF_EFFORT);
}

/**
 * Validates image magic bytes with sharp (fail-closed) and optimizes raster images
 * (EXIF auto-rotate, Lanczos3 resize, AVIF encoding). Rejects SVGs and corrupted/non-image payloads.
 */
export async function optimizeImageBuffer(
  input: OptimizeImageInput
): Promise<OptimizeImageResult> {
  const mime = input.mimeType.toLowerCase().trim();
  const ext = input.ext.toLowerCase().trim();

  if (mime === "image/svg+xml" || ext === "svg") {
    throw new InvalidImageError("Por seguridad, los archivos SVG no están permitidos.");
  }

  let detectedFormat: string | undefined;
  try {
    const metadata = await sharp(input.body, { failOn: "error" }).metadata();
    detectedFormat = metadata.format;
  } catch {
    throw new InvalidImageError("El archivo no es una imagen válida o está dañado.");
  }

  if (!detectedFormat || !SUPPORTED_RASTER_FORMATS.has(detectedFormat)) {
    throw new InvalidImageError("Formato de imagen no soportado.");
  }

  // Preserve verified GIFs without converting to static WebP (animación)
  if (detectedFormat === "gif") {
    return {
      body: input.body,
      mimeType: "image/gif",
      ext: "gif",
      fileName: replaceExtension(input.fileName, "gif"),
      sizeBytes: input.body.length,
      optimized: false,
    };
  }

  try {
    const exactFrame = FOLDER_EXACT_FRAME[normalizeFolder(input.folder)];
    // Decode, rotate and resize once; every quality probe re-encodes these same pixels
    const raw = await sharp(input.body, { failOn: "error" })
      .rotate()
      .resize(
        exactFrame
          ? // Fill the frame, keeping the most salient region (faces, products) when cropping
            { ...exactFrame, fit: "cover", position: sharp.strategy.attention }
          : { width: resolveMaxWidth(input.folder), withoutEnlargement: true }
      )
      .toColourspace("srgb")
      .raw()
      .toBuffer({ resolveWithObject: true });

    const optimizedBuffer = await encodeAvifWithinBudget(raw);

    // Avoid bloating (or re-degrading) an already-WebP image that did not need downscaling
    // (never for exact-frame folders: the original would skip the crop)
    if (
      !exactFrame &&
      detectedFormat === "webp" &&
      optimizedBuffer.length >= input.body.length
    ) {
      return {
        body: input.body,
        mimeType: "image/webp",
        ext: "webp",
        fileName: replaceExtension(input.fileName, "webp"),
        sizeBytes: input.body.length,
        optimized: false,
      };
    }

    return {
      body: optimizedBuffer,
      mimeType: "image/avif",
      ext: "avif",
      fileName: replaceExtension(input.fileName, "avif"),
      sizeBytes: optimizedBuffer.length,
      optimized: true,
    };
  } catch {
    throw new InvalidImageError("No se pudo procesar la imagen subida.");
  }
}
