import sharp from "sharp";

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

const PASSTHROUGH_MIME_TYPES = new Set(["image/svg+xml", "image/gif"]);
const PASSTHROUGH_EXTENSIONS = new Set(["svg", "gif"]);

const FOLDER_MAX_WIDTH: Record<string, number> = {
  "payment-methods": 800,
  "template-previews": 1400,
  "landing-popup": 1400,
  "landing-hero": 1920,
  "landing-slides": 1920,
  category: 1400,
  catalogo: 1600,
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
 * Optimizes raster images on the server using sharp (EXIF auto-rotate, Lanczos3 resize,
 * and high-quality WebP encoding). Preserves SVGs, GIFs, and falls back safely on error.
 */
export async function optimizeImageBuffer(
  input: OptimizeImageInput
): Promise<OptimizeImageResult> {
  const mime = input.mimeType.toLowerCase().trim();
  const ext = input.ext.toLowerCase().trim();

  if (PASSTHROUGH_MIME_TYPES.has(mime) || PASSTHROUGH_EXTENSIONS.has(ext)) {
    return {
      body: input.body,
      mimeType: mime || `image/${ext || "svg+xml"}`,
      ext: ext || "svg",
      fileName: input.fileName,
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
    if (mime === "image/webp" && optimizedBuffer.length >= input.body.length) {
      return {
        body: input.body,
        mimeType: mime,
        ext: "webp",
        fileName: input.fileName,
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
  } catch (error) {
    console.warn("sharp optimization failed, uploading original image:", error);
    return {
      body: input.body,
      mimeType: mime || "image/jpeg",
      ext: ext || "jpg",
      fileName: input.fileName,
      sizeBytes: input.body.length,
      optimized: false,
    };
  }
}
