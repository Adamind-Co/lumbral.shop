"use server";

import { getEnv } from "@/lib/config/env";
import { prisma } from "@/lib/prisma";
import { optimizeImageBuffer } from "@/lib/server-image";
import { getSession } from "@/lib/session";
import { getStorageProvider } from "@/lib/storage";
import { v4 as uuidv4 } from "uuid";

export interface MediaAssetItem {
  id: string;
  url: string;
  key: string;
  folder: string;
  fileName: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  createdAt: string;
}

/**
 * Normalizes a URL for deduplication comparisons.
 */
function normalizeAssetUrl(url: string): string {
  return url.trim();
}

/**
 * Registers an uploaded image in MediaAsset, matching by (tenantId, url) to prevent duplicates.
 */
async function registerMediaAsset(params: {
  tenantId: string;
  url: string;
  key: string;
  folder: string;
  fileName?: string | null;
  mimeType?: string | null;
  sizeBytes?: number | null;
}) {
  const normalizedUrl = normalizeAssetUrl(params.url);
  if (!normalizedUrl) return;

  await prisma.mediaAsset.upsert({
    where: {
      tenantId_url: {
        tenantId: params.tenantId,
        url: normalizedUrl,
      },
    },
    update: {
      key: params.key,
      folder: params.folder,
      ...(params.fileName ? { fileName: params.fileName } : {}),
      ...(params.mimeType ? { mimeType: params.mimeType } : {}),
      ...(typeof params.sizeBytes === "number" ? { sizeBytes: params.sizeBytes } : {}),
    },
    create: {
      tenantId: params.tenantId,
      url: normalizedUrl,
      key: params.key,
      folder: params.folder,
      fileName: params.fileName ?? null,
      mimeType: params.mimeType ?? null,
      sizeBytes: params.sizeBytes ?? null,
    },
  });
}

/**
 * Syncs existing catalog/profile URLs into MediaAsset on first gallery load
 * so previously uploaded cloud images appear without duplicates.
 */
async function syncExistingTenantMedia(tenantId: string) {
  const [products, categories, tenant] = await Promise.all([
    prisma.product.findMany({
      where: { category: { catalog: { tenantId } } },
      select: { name: true, imageUrl: true, imagesJson: true },
    }),
    prisma.category.findMany({
      where: { catalog: { tenantId }, imageUrl: { not: null } },
      select: { name: true, imageUrl: true },
    }),
    prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { logoUrl: true, coverUrl: true },
    }),
  ]);

  const seenUrls = new Set<string>();
  const toInsert: {
    tenantId: string;
    url: string;
    key: string;
    folder: string;
    fileName: string | null;
  }[] = [];

  const addCandidate = (rawUrl: string | null | undefined, folder: string, fileName: string | null) => {
    if (!rawUrl || typeof rawUrl !== "string") return;
    const url = normalizeAssetUrl(rawUrl);
    if (!url || !url.startsWith("http") || seenUrls.has(url)) return;
    seenUrls.add(url);
    toInsert.push({
      tenantId,
      url,
      key: url,
      folder,
      fileName,
    });
  };

  for (const product of products) {
    addCandidate(product.imageUrl, "catalogo", product.name);
    if (Array.isArray(product.imagesJson)) {
      for (const img of product.imagesJson) {
        if (typeof img === "string") {
          addCandidate(img, "catalogo", product.name);
        }
      }
    }
  }

  for (const category of categories) {
    addCandidate(category.imageUrl, "categorias", category.name);
  }

  if (tenant) {
    addCandidate(tenant.logoUrl, "perfil", "Logo");
    addCandidate(tenant.coverUrl, "perfil", "Portada");
  }

  if (toInsert.length > 0) {
    await prisma.mediaAsset.createMany({
      data: toInsert,
      skipDuplicates: true,
    });
  }
}

/**
 * Uploads an image through the configured StorageProvider (Supabase, S3/R2, Cloudinary)
 * under `{tenantId}/{folder}/{filename}` while enforcing size, MIME and extension rules from env,
 * and registers it in MediaAsset without duplicating existing URLs.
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
    const safeFolder = folder.replace(/^\/+|\/+$/g, "") || "catalogo";

    const arrayBuffer = await file.arrayBuffer();
    const rawBody = Buffer.from(arrayBuffer);

    const processed = await optimizeImageBuffer({
      body: rawBody,
      mimeType: mimeType || "image/jpeg",
      ext: fileExt || "png",
      fileName: file.name || "image",
      folder: safeFolder,
    });

    const fileName = `${uuidv4()}.${processed.ext || "webp"}`;
    const key = `${tenantPrefix}${safeFolder}/${fileName}`;

    const provider = getStorageProvider();
    const result = await provider.upload({
      key,
      body: processed.body,
      contentType: processed.mimeType,
      cacheControl: "3600",
    });

    if (session?.tenantId) {
      try {
        await registerMediaAsset({
          tenantId: session.tenantId,
          url: result.publicUrl,
          key: result.key,
          folder: safeFolder,
          fileName: processed.fileName || fileName,
          mimeType: processed.mimeType,
          sizeBytes: processed.sizeBytes,
        });
      } catch (dbErr) {
        console.error("Failed to register MediaAsset:", dbErr);
      }
    }

    return { publicUrl: result.publicUrl, key: result.key, provider: result.provider };
  } catch (error) {
    console.error("Unexpected error during upload:", error);
    return { error: "Error inesperado al subir la imagen" };
  }
}

/**
 * Lists the tenant's cloud gallery assets, deduplicated by URL.
 */
export async function listTenantMediaAction(folder?: string): Promise<{
  assets: MediaAssetItem[];
  error?: string;
}> {
  try {
    const session = await getSession();
    if (!session?.tenantId) {
      return { assets: [], error: "Sesión no autorizada" };
    }

    const existingCount = await prisma.mediaAsset.count({
      where: { tenantId: session.tenantId },
    });

    if (existingCount === 0) {
      await syncExistingTenantMedia(session.tenantId);
    }

    const rows = await prisma.mediaAsset.findMany({
      where: {
        tenantId: session.tenantId,
        ...(folder && folder !== "all" ? { folder } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 150,
    });

    const uniqueByUrl = new Map<string, MediaAssetItem>();
    for (const row of rows) {
      const normalized = normalizeAssetUrl(row.url);
      if (uniqueByUrl.has(normalized)) continue;
      uniqueByUrl.set(normalized, {
        id: row.id,
        url: normalized,
        key: row.key,
        folder: row.folder,
        fileName: row.fileName,
        mimeType: row.mimeType,
        sizeBytes: row.sizeBytes,
        createdAt: row.createdAt.toISOString(),
      });
    }

    return { assets: Array.from(uniqueByUrl.values()) };
  } catch (error) {
    console.error("Error listing tenant media:", error);
    return { assets: [], error: "No se pudo cargar tu galería en la nube" };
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

/**
 * Deletes a gallery asset from cloud storage and MediaAsset only if it is not currently in use.
 */
export async function deleteTenantMediaAction(assetId: string): Promise<{
  success: boolean;
  inUse?: boolean;
  message?: string;
}> {
  try {
    const session = await getSession();
    if (!session?.tenantId) {
      return { success: false, message: "Sesión no autorizada" };
    }

    const asset = await prisma.mediaAsset.findFirst({
      where: { id: assetId, tenantId: session.tenantId },
    });

    if (!asset) {
      return { success: false, message: "Imagen no encontrada en tu galería" };
    }

    const targetUrl = normalizeAssetUrl(asset.url);

    const [products, categoryCount, tenantMatch] = await Promise.all([
      prisma.product.findMany({
        where: { category: { catalog: { tenantId: session.tenantId } } },
        select: { imageUrl: true, imagesJson: true },
      }),
      prisma.category.count({
        where: { catalog: { tenantId: session.tenantId }, imageUrl: targetUrl },
      }),
      prisma.tenant.findFirst({
        where: {
          id: session.tenantId,
          OR: [{ logoUrl: targetUrl }, { coverUrl: targetUrl }],
        },
        select: { id: true },
      }),
    ]);

    const usedInProducts = products.some((p) => {
      if (p.imageUrl && normalizeAssetUrl(p.imageUrl) === targetUrl) return true;
      if (Array.isArray(p.imagesJson)) {
        return p.imagesJson.some((u) => typeof u === "string" && normalizeAssetUrl(u) === targetUrl);
      }
      return false;
    });

    if (usedInProducts || categoryCount > 0 || tenantMatch) {
      return {
        success: false,
        inUse: true,
        message: "Esta imagen está en uso en tu catálogo o perfil. Quítala primero antes de eliminarla.",
      };
    }

    const provider = getStorageProvider();
    await provider.delete(asset.url);
    await prisma.mediaAsset.delete({ where: { id: asset.id } });

    return { success: true };
  } catch (error) {
    console.error("Error deleting tenant media:", error);
    return { success: false, message: "No se pudo eliminar la imagen" };
  }
}
