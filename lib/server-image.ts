import sharp from "sharp";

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
const DEFAULT_WEBP_QUALITY = 86;

function resolveMaxWidth(folder: string): number {
  const normalized = folder.replace(/^\/+|\/+$/g, "").toLowerCase();
  return FOLDER_MAX_WIDTH[normalized] ?? DEFAULT_MAX_WIDTH;
}

function replaceExtension(fileName: string, newExt: string): string {
  const trimmed = fileName.trim();
  if (!trimmed) return `image.${newExt}`;
  return /\.[^/.]+$/.test(trimmed)
    ? trimmed.replace(/\.[^/.]+$/, `.${newExt}`)
    : `${trimmed}.${newExt}`;
}

/**
 * Validates image magic bytes with sharp (fail-closed) and optimizes raster images
 * (EXIF auto-rotate, resize, WebP encoding). Rejects SVGs and corrupted/non-image payloads.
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
    const maxWidth = resolveMaxWidth(input.folder);
    const pipeline = sharp(input.body, { failOn: "error" })
      .rotate()
      .resize({
        width: maxWidth,
        withoutEnlargement: true,
      })
      .webp({
        quality: DEFAULT_WEBP_QUALITY,
        effort: 4,
        smartSubsample: true,
      });

    const optimizedBuffer = await pipeline.toBuffer();

    // Avoid bloating an already-WebP image that did not need downscaling
    if (detectedFormat === "webp" && optimizedBuffer.length >= input.body.length) {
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
      mimeType: "image/webp",
      ext: "webp",
      fileName: replaceExtension(input.fileName, "webp"),
      sizeBytes: optimizedBuffer.length,
      optimized: true,
    };
  } catch {
    throw new InvalidImageError("No se pudo procesar la imagen subida.");
  }
}
