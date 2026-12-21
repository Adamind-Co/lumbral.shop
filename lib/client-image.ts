/**
 * Browser-side safety net before upload. The server (sharp: Lanczos3 + AVIF) does the
 * single lossy encode, so this only re-encodes when the file is too big to upload
 * comfortably (wider than maxWidth, or heavier than the safe upload size).
 */
const FAST_UPLOAD_BYTES = 1.5 * 1024 * 1024;
// Stays under the server's default STORAGE_MAX_FILE_SIZE_BYTES (5 MB)
const SAFE_UPLOAD_BYTES = 4 * 1024 * 1024;

export async function compressImageForUpload(
  file: File,
  options: { maxWidth?: number; quality?: number } = {}
): Promise<File> {
  const { maxWidth = 2400, quality = 0.95 } = options;

  // Skip SVGs or GIFs to preserve vector/animation integrity
  if (file.type === "image/svg+xml" || file.type === "image/gif") {
    return file;
  }

  // Let the server-side sharp pipeline handle files already within a fast upload size
  if (file.size <= FAST_UPLOAD_BYTES) {
    return file;
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);

      let { width, height } = img;

      // Already small enough in pixels and bytes: send untouched (no extra generation loss)
      if (width <= maxWidth && file.size <= SAFE_UPLOAD_BYTES) {
        resolve(file);
        return;
      }

      if (width > maxWidth) {
        height = Math.round((height * maxWidth) / width);
        width = maxWidth;
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(file);
        return;
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size >= file.size) {
            resolve(file);
            return;
          }
          const baseName = file.name.replace(/\.[^/.]+$/, "");
          resolve(new File([blob], `${baseName}.webp`, { type: "image/webp" }));
        },
        "image/webp",
        quality
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}

/**
 * Returns a same-origin (blob:) URL for an image so it can be drawn on a canvas and exported.
 *
 * Remote images are fetched in CORS mode with `cache: "no-store"`: the storefront thumbnails load
 * the same URL as a plain <img> (no CORS), and the browser would otherwise reuse that cached
 * response, which lacks Access-Control-Allow-Origin, and reject the CORS load.
 */
export async function toCanvasSafeImageUrl(
  src: string
): Promise<{ url: string; revoke: () => void }> {
  if (src.startsWith("blob:") || src.startsWith("data:")) {
    return { url: src, revoke: () => {} };
  }

  const response = await fetch(src, { mode: "cors", cache: "no-store", credentials: "omit" });
  if (!response.ok) {
    throw new Error(`Image request failed with status ${response.status}`);
  }

  const url = URL.createObjectURL(await response.blob());
  return { url, revoke: () => URL.revokeObjectURL(url) };
}
