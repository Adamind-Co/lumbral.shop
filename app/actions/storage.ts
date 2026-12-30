"use server";

import { getEnv } from "@/lib/config/env";
import { withTenant } from "@/lib/db/rls";
import { isSuperAdmin } from "@/lib/admin-auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { InvalidImageError, optimizeImageBuffer } from "@/lib/server-image";
import { getSession } from "@/lib/session";
import { getStorageProvider, StorageConfigurationError } from "@/lib/storage";
import { requireActiveTenantSession } from "@/lib/tenant-guard";
import { v4 as uuidv4 } from "uuid";

const ADMIN_UPLOAD_FOLDERS = new Set(["payment-methods", "template-previews"]);
const TENANT_UPLOAD_FOLDERS = new Set([
  "catalogo",
  "category",
  "landing-hero",
  "landing-popup",
  "landing-slides",
  "logos",
  "logo",
  "cover",
  "share",
]);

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

function resolveStorageKeyFromInput(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.includes("\\")) return null;

  let candidate = trimmed;
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    try {
      const parsed = new URL(trimmed);
      const publicBase = getEnv().storage.publicBaseUrl;
      if (publicBase) {
        const baseParsed = new URL(publicBase);
        if (parsed.hostname !== baseParsed.hostname) {
          return null;
        }
        const basePath = baseParsed.pathname.replace(/\/$/, "");
        if (basePath && parsed.pathname.startsWith(`${basePath}/`)) {
          candidate = parsed.pathname.slice(basePath.length + 1);
        } else {
          candidate = parsed.pathname.replace(/^\/+/, "");
        }
      } else {
        const publicMarker = "/storage/v1/object/public/";
        const idx = parsed.pathname.indexOf(publicMarker);
        if (idx !== -1) {
          const rest = parsed.pathname.slice(idx + publicMarker.length);
          const slashIdx = rest.indexOf("/");
          candidate = slashIdx !== -1 ? rest.slice(slashIdx + 1) : "";
        } else {
          candidate = parsed.pathname.replace(/^\/+/, "");
        }
      }
    } catch {
      return null;
    }
  } else {
    candidate = trimmed.replace(/^\/+/, "");
  }

  if (!candidate) return null;
  const segments = candidate.split("/");
  if (segments.some((seg) => !seg || seg === "." || seg === "..")) {
    return null;
  }
  return candidate;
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

  await withTenant(params.tenantId, (tx) =>
    tx.mediaAsset.upsert({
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
    })
  );
}

/**
 * Syncs existing catalog/profile URLs into MediaAsset on first gallery load
 * so previously uploaded cloud images appear without duplicates.
 */
async function syncExistingTenantMedia(tenantId: string) {
  await withTenant(tenantId, async (tx) => {
    const [products, categories, tenant] = await Promise.all([
      tx.product.findMany({
        where: { tenantId, deletedAt: null },
        select: { name: true, imageUrl: true, imagesJson: true },
      }),
      tx.category.findMany({
        where: { catalog: { tenantId }, imageUrl: { not: null } },
        select: { name: true, imageUrl: true },
      }),
      tx.tenant.findUnique({
        where: { id: tenantId },
        select: { logoUrl: true, coverUrl: true, shareImageUrl: true },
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

    const addCandidate = (
      rawUrl: string | null | undefined,
      folder: string,
      fileName: string | null
    ) => {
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
      addCandidate(tenant.shareImageUrl, "perfil", "Imagen para compartir");
    }

    if (toInsert.length > 0) {
      await tx.mediaAsset.createMany({
        data: toInsert,
        skipDuplicates: true,
      });
    }
  });
}

interface StorageErrorDetails {
  name: string;
  code?: string;
  httpStatusCode?: number;
  message: string;
}

function extractStorageErrorDetails(error: unknown): StorageErrorDetails {
  const errObj =
    error && typeof error === "object" ? (error as Record<string, unknown>) : null;
  const metadata =
    errObj?.$metadata && typeof errObj.$metadata === "object"
      ? (errObj.$metadata as Record<string, unknown>)
      : null;

  const name =
    typeof errObj?.name === "string" && errObj.name.trim()
      ? errObj.name.trim()
      : "UnknownError";
  const code =
    typeof errObj?.Code === "string" && errObj.Code.trim()
      ? errObj.Code.trim()
      : typeof errObj?.code === "string" && errObj.code.trim()
        ? errObj.code.trim()
        : undefined;
  const httpStatusCode =
    typeof metadata?.httpStatusCode === "number" ? metadata.httpStatusCode : undefined;
  const message =
    error instanceof Error
      ? error.message
      : typeof errObj?.message === "string"
        ? errObj.message
        : String(error ?? "Unknown error");

  return { name, code, httpStatusCode, message };
}

function formatAdminStorageError(provider: string, error: unknown, details: StorageErrorDetails): string {
  const missingEnvMatch = details.message.match(/^Missing required environment variable:\s*(.+)$/);
  if (missingEnvMatch) {
    return `Configuración de almacenamiento incompleta: falta la variable ${missingEnvMatch[1]}.`;
  }
  if (error instanceof StorageConfigurationError) {
    return `Configuración de almacenamiento inválida: ${details.message}`;
  }
  const tagParts = [
    details.code || (details.name !== "Error" && details.name !== "UnknownError" ? details.name : ""),
    details.httpStatusCode ? `HTTP ${details.httpStatusCode}` : "",
  ].filter(Boolean);
  const tag = tagParts.length > 0 ? ` [${tagParts.join(" · ")}]` : "";
  const shortMsg = details.message.replace(/\s+/g, " ").trim().slice(0, 180);
  return `Error al subir al almacenamiento (${provider}${tag}): ${shortMsg || "fallo de conexión"}`;
}

/**
 * Uploads an image through the configured StorageProvider (Supabase, S3/R2, Cloudinary)
 * under `{tenantId}/{folder}/{filename}` (or `platform/{folder}/{filename}` for SuperAdmin)
 * while enforcing authentication, active subscription, folder allowlist, size, MIME, extension,
 * and magic-byte validation.
 */
export async function uploadImageAction(formData: FormData, folder: string) {
  let isVerifiedAdmin = false;

  try {
    const safeFolder = (folder ?? "").replace(/^\/+|\/+$/g, "").toLowerCase();
    if (
      !safeFolder ||
      safeFolder.includes("..") ||
      safeFolder.includes("\\") ||
      safeFolder.includes("/")
    ) {
      return { error: "Carpeta de destino inválida" };
    }

    const isAdminFolder = ADMIN_UPLOAD_FOLDERS.has(safeFolder);
    const isTenantFolder = TENANT_UPLOAD_FOLDERS.has(safeFolder);
    if (!isAdminFolder && !isTenantFolder) {
      return { error: "Carpeta de carga no permitida" };
    }

    let userId = "";
    let tenantIdForAsset: string | null = null;
    let keyPrefix = "";

    if (isAdminFolder) {
      const session = await getSession();
      if (!session || !isSuperAdmin(session)) {
        return { error: "No autorizado para subir archivos en esta carpeta" };
      }
      isVerifiedAdmin = true;
      userId = session.userId;
      keyPrefix = "platform/";
    } else {
      const guard = await requireActiveTenantSession();
      if (!guard.ok) {
        return { error: guard.error };
      }
      userId = guard.session.userId;
      tenantIdForAsset = guard.session.tenantId;
      keyPrefix = `${guard.session.tenantId}/`;
    }

    const rl = checkRateLimit({
      namespace: "storage-upload",
      key: userId,
      limit: 30,
      windowMs: 5 * 60 * 1000,
    });
    if (!rl.allowed) {
      return {
        error: `Demasiadas subidas en poco tiempo. Espera ${rl.retryAfterSeconds} segundos.`,
      };
    }

    const file = formData.get("file") as File | null;
    if (!file) {
      return { error: "No se proporcionó ningún archivo" };
    }

    const { storage: storageEnv } = getEnv();

    if (file.size <= 0 || file.size > storageEnv.maxFileSizeBytes) {
      const maxMb = (storageEnv.maxFileSizeBytes / (1024 * 1024)).toFixed(1);
      return { error: `El archivo excede el tamaño máximo permitido (${maxMb} MB).` };
    }

    const fileExt = file.name.split(".").pop()?.toLowerCase() || "";
    const mimeType = file.type?.toLowerCase() || "";

    const isValidMime = storageEnv.allowedMimeTypes.includes(mimeType);
    const isValidExt = storageEnv.allowedExtensions.includes(fileExt);

    if (!isValidMime || !isValidExt || mimeType === "image/svg+xml" || fileExt === "svg") {
      return {
        error: "Formato no permitido. Solo se permiten imágenes (PNG, JPG, WEBP, GIF).",
      };
    }

    const arrayBuffer = await file.arrayBuffer();
    const rawBody = Buffer.from(arrayBuffer);

    const processed = await optimizeImageBuffer({
      body: rawBody,
      mimeType,
      ext: fileExt,
      fileName: file.name || "image",
      folder: safeFolder,
    });

    const fileName = `${uuidv4()}.${processed.ext || "webp"}`;
    const key = `${keyPrefix}${safeFolder}/${fileName}`;

    const provider = getStorageProvider();
    const result = await provider.upload({
      key,
      body: processed.body,
      contentType: processed.mimeType,
      cacheControl: "3600",
    });

    if (tenantIdForAsset) {
      try {
        await registerMediaAsset({
          tenantId: tenantIdForAsset,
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
    if (error instanceof InvalidImageError) {
      return { error: error.message };
    }
    const providerName = getEnv().storage.provider;
    const details = extractStorageErrorDetails(error);
    console.error("Unexpected error during upload:", {
      folder,
      provider: providerName,
      name: details.name,
      code: details.code,
      httpStatusCode: details.httpStatusCode,
      message: details.message,
    });
    if (isVerifiedAdmin) {
      return { error: formatAdminStorageError(providerName, error, details) };
    }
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

    const existingCount = await withTenant(session.tenantId, (tx) =>
      tx.mediaAsset.count({
        where: { tenantId: session.tenantId },
      })
    );

    if (existingCount === 0) {
      await syncExistingTenantMedia(session.tenantId);
    }

    const rows = await withTenant(session.tenantId, (tx) =>
      tx.mediaAsset.findMany({
        where: {
          tenantId: session.tenantId,
          ...(folder && folder !== "all" ? { folder } : {}),
        },
        orderBy: { createdAt: "desc" },
        take: 150,
      })
    );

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
 * Deletes an uploaded image through the configured StorageProvider, strictly enforcing
 * authentication and tenant key ownership (unless SuperAdmin).
 */
export async function deleteImageAction(publicUrlOrKey: string) {
  try {
    const session = await getSession();
    if (!session) {
      return { success: false, message: "Sesión no autorizada" };
    }
    if (!publicUrlOrKey) {
      return { success: false, message: "URL no proporcionada" };
    }

    const resolvedKey = resolveStorageKeyFromInput(publicUrlOrKey);
    if (!resolvedKey) {
      return { success: false, message: "Ruta de archivo inválida" };
    }

    if (!isSuperAdmin(session)) {
      const guard = await requireActiveTenantSession();
      if (!guard.ok) {
        return { success: false, message: guard.error };
      }
      if (!resolvedKey.startsWith(`${guard.session.tenantId}/`)) {
        return { success: false, message: "No tienes permisos para eliminar este archivo" };
      }
    }

    const provider = getStorageProvider();
    const success = await provider.delete(resolvedKey);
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
    const guard = await requireActiveTenantSession();
    if (!guard.ok) {
      return { success: false, message: guard.error };
    }
    const tenantId = guard.session.tenantId;

    const { asset, usedInCatalogOrProfile } = await withTenant(tenantId, async (tx) => {
      const foundAsset = await tx.mediaAsset.findFirst({
        where: { id: assetId, tenantId },
      });
      if (!foundAsset) {
        return { asset: null, usedInCatalogOrProfile: false };
      }

      const targetUrl = normalizeAssetUrl(foundAsset.url);

      const [products, categoryCount, tenantMatch, landingConfig] = await Promise.all([
        tx.product.findMany({
          where: { tenantId, deletedAt: null },
          select: { imageUrl: true, imagesJson: true },
        }),
        tx.category.count({
          where: { catalog: { tenantId }, imageUrl: targetUrl },
        }),
        tx.tenant.findFirst({
          where: {
            id: tenantId,
            OR: [{ logoUrl: targetUrl }, { coverUrl: targetUrl }, { shareImageUrl: targetUrl }],
          },
          select: { id: true },
        }),
        tx.landingConfig.findUnique({
          where: { tenantId },
          select: {
            heroConfig: true,
            slidesConfig: true,
            settingsConfig: true,
            draftConfig: true,
          },
        }),
      ]);

      const usedInProducts = products.some((p) => {
        if (p.imageUrl && normalizeAssetUrl(p.imageUrl) === targetUrl) return true;
        if (Array.isArray(p.imagesJson)) {
          return p.imagesJson.some(
            (u) => typeof u === "string" && normalizeAssetUrl(u) === targetUrl
          );
        }
        return false;
      });

      const usedInLanding = landingConfig
        ? JSON.stringify(landingConfig).includes(targetUrl)
        : false;

      return {
        asset: foundAsset,
        usedInCatalogOrProfile:
          usedInProducts || categoryCount > 0 || Boolean(tenantMatch) || usedInLanding,
      };
    });

    if (!asset) {
      return { success: false, message: "Imagen no encontrada en tu galería" };
    }

    if (usedInCatalogOrProfile) {
      return {
        success: false,
        inUse: true,
        message: "Esta imagen está en uso en tu catálogo o perfil. Quítala primero antes de eliminarla.",
      };
    }

    const provider = getStorageProvider();
    await provider.delete(asset.url);
    await withTenant(tenantId, (tx) =>
      tx.mediaAsset.delete({ where: { id: asset.id } })
    );

    return { success: true };
  } catch (error) {
    console.error("Error deleting tenant media:", error);
    return { success: false, message: "No se pudo eliminar la imagen" };
  }
}
