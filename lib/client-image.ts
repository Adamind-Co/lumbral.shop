/**
 * Applies a lightweight browser-side safety resize only for large images (>1.5MB)
 * before upload, leaving final Lanczos3 resizing and WebP encoding to the server.
 */
export async function compressImageForUpload(
  file: File,
  options: { maxWidth?: number; quality?: number } = {}
): Promise<File> {
  const { maxWidth = 2400, quality = 0.92 } = options;

  // Skip SVGs or GIFs to preserve vector/animation integrity
  if (file.type === "image/svg+xml" || file.type === "image/gif") {
    return file;
  }

  // Let the server-side sharp pipeline handle files already within a fast upload size
  if (file.size <= 1.5 * 1024 * 1024) {
    return file;
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);

      let { width, height } = img;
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
