"use server";

import { getEnv } from "@/lib/config/env";
import { getSession } from "@/lib/session";
import { getStorageProvider } from "@/lib/storage";
import { v4 as uuidv4 } from "uuid";

/**
 * Uploads an image through the configured StorageProvider (Supabase, S3/R2, Cloudinary)
 * under `{tenantId}/{folder}/{filename}` while enforcing size, MIME and extension rules from env.
 */
export async function uploadImageAction(formData: FormData, folder: string) {
  try {
    const file = formData.get("file") as File | null;
    if (!file) {
      return { error: "No se proporcionó ningún archivo" };
    }

    const { storage: storageEnv } = getEnv();

    if (file.size > storageEnv.maxFileSizeBytes) {
      const maxMb = (storageEnv.maxFileSizeBytes / (1024 * 1024)).toFixed(1);
      return { error: `El archivo excede el tamaño máximo permitido (${maxMb} MB).` };
    }

    const fileExt = file.name.split(".").pop()?.toLowerCase() || "";
    const mimeType = file.type?.toLowerCase() || "";

    const isValidMime = storageEnv.allowedMimeTypes.includes(mimeType);
    const isValidExt = storageEnv.allowedExtensions.includes(fileExt);

    if (!isValidMime && !isValidExt) {
      return {
        error: "Formato no permitido. Solo se permiten imágenes (PNG, JPG, WEBP, GIF, SVG).",
      };
    }

    const session = await getSession();
    const tenantPrefix = session?.tenantId ? `${session.tenantId}/` : "";
    const safeFolder = folder.replace(/^\/+|\/+$/g, "");
    const fileName = `${uuidv4()}.${fileExt || "png"}`;
    const key = `${tenantPrefix}${safeFolder}/${fileName}`;

    const arrayBuffer = await file.arrayBuffer();
    const body = Buffer.from(arrayBuffer);

    const provider = getStorageProvider();
    const result = await provider.upload({
      key,
      body,
      contentType: mimeType || "image/jpeg",
      cacheControl: "3600",
    });

    return { publicUrl: result.publicUrl, key: result.key, provider: result.provider };
  } catch (error) {
    console.error("Unexpected error during upload:", error);
    return { error: "Error inesperado al subir la imagen" };
  }
}

/**
 * Deletes an uploaded image through the configured StorageProvider by its public URL or key.
 */
export async function deleteImageAction(publicUrlOrKey: string) {
  try {
    if (!publicUrlOrKey) return { success: false, message: "URL no proporcionada" };

    const provider = getStorageProvider();
    const success = await provider.delete(publicUrlOrKey);
    return { success };
  } catch (error) {
    console.error("Error deleting storage file:", error);
    return { success: false };
  }
}
