"use server";

import { revalidatePath } from "next/cache";
import { revalidateMenuCache } from "@/lib/cache";
import { requireTenantPermission } from "@/lib/access/server";
import { sanitizeSafeUrl } from "@/lib/storefront/core/landing-schema";
import { productService } from "@/lib/modules/products/application/product.service";
import {
  ProductDomainError,
  type CreateMasterProductInput,
  type MasterProductDTO,
  type ProductStatus,
  type PublishToCatalogInput,
  type UpdateMasterProductInput,
} from "@/lib/modules/products/domain/product.types";

export interface ProductActionResult {
  success: boolean;
  message: string;
  product?: MasterProductDTO;
}

function sanitizeImageUrls(urls?: string[]): string[] | undefined {
  if (!Array.isArray(urls)) return undefined;
  return urls
    .map((u) => sanitizeSafeUrl(u))
    .filter((u): u is string => Boolean(u))
    .slice(0, 6);
}

function revalidateProductViews(
  tenantId: string,
  slug?: string,
  options?: { skipProductsPage?: boolean }
) {
  revalidateMenuCache(tenantId, slug);
  if (!options?.skipProductsPage) {
    revalidatePath("/dashboard/productos");
  }
  revalidatePath("/dashboard/catalogo");
  revalidatePath("/dashboard/inicio");
  revalidatePath("/dashboard/analitica");
}

function formatActionError(error: unknown, fallback: string): string {
  if (error instanceof ProductDomainError) {
    return error.message;
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

export async function createMasterProductAction(
  input: CreateMasterProductInput
): Promise<ProductActionResult> {
  const guard = await requireTenantPermission("products.manage");
  if (!guard.ok) return { success: false, message: guard.error };

  try {
    const cleanImages = sanitizeImageUrls(input.images);
    const cleanImageUrl = input.imageUrl ? sanitizeSafeUrl(input.imageUrl) : null;

    const product = await productService.create(guard.session.tenantId, {
      ...input,
      imageUrl: cleanImageUrl,
      images: cleanImages,
    });

    revalidateProductViews(guard.session.tenantId, guard.tenant.slug, { skipProductsPage: true });
    return {
      success: true,
      message: `Producto "${product.name}" creado en tu maestro (${product.internalCode}).`,
      product,
    };
  } catch (error) {
    console.error("createMasterProductAction error:", error);
    return {
      success: false,
      message: formatActionError(error, "No se pudo crear el producto."),
    };
  }
}

export async function updateMasterProductAction(
  productId: string,
  input: UpdateMasterProductInput
): Promise<ProductActionResult> {
  const guard = await requireTenantPermission("products.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  if (!productId?.trim()) return { success: false, message: "Producto inválido." };

  try {
    const cleanImages = sanitizeImageUrls(input.images);
    const cleanImageUrl =
      input.imageUrl !== undefined
        ? input.imageUrl
          ? sanitizeSafeUrl(input.imageUrl)
          : null
        : undefined;

    const product = await productService.update(guard.session.tenantId, productId.trim(), {
      ...input,
      imageUrl: cleanImageUrl,
      images: cleanImages,
    });

    revalidateProductViews(guard.session.tenantId, guard.tenant.slug, { skipProductsPage: true });
    return {
      success: true,
      message: `Producto "${product.name}" actualizado.`,
      product,
    };
  } catch (error) {
    console.error("updateMasterProductAction error:", error);
    return {
      success: false,
      message: formatActionError(error, "No se pudo actualizar el producto."),
    };
  }
}

export async function toggleArchiveProductAction(
  productId: string,
  nextStatus: ProductStatus
): Promise<ProductActionResult> {
  const guard = await requireTenantPermission("products.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  if (!productId?.trim()) return { success: false, message: "Producto inválido." };

  try {
    const product = await productService.setStatus(
      guard.session.tenantId,
      productId.trim(),
      nextStatus
    );
    revalidateProductViews(guard.session.tenantId, guard.tenant.slug, { skipProductsPage: true });
    return {
      success: true,
      message:
        nextStatus === "ARCHIVED"
          ? `"${product.name}" archivado.`
          : `"${product.name}" restaurado a activo.`,
      product,
    };
  } catch (error) {
    console.error("toggleArchiveProductAction error:", error);
    return {
      success: false,
      message: formatActionError(error, "No se pudo cambiar el estado del producto."),
    };
  }
}

export async function publishProductToCatalogAction(
  productId: string,
  input: PublishToCatalogInput
): Promise<ProductActionResult> {
  const guard = await requireTenantPermission("catalog.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  if (!productId?.trim() || !input.categoryId?.trim()) {
    return { success: false, message: "Selecciona un producto y una categoría válida." };
  }

  try {
    const product = await productService.publishToCatalog(
      guard.session.tenantId,
      productId.trim(),
      input
    );
    revalidateProductViews(guard.session.tenantId, guard.tenant.slug, { skipProductsPage: true });
    return {
      success: true,
      message: `"${product.name}" montado en tu catálogo.`,
      product,
    };
  } catch (error) {
    console.error("publishProductToCatalogAction error:", error);
    return {
      success: false,
      message: formatActionError(error, "No se pudo montar el producto al catálogo."),
    };
  }
}

export async function publishBatchToCatalogAction(
  items: Array<{ productId: string; input: PublishToCatalogInput }>
): Promise<{ success: boolean; message: string; count?: number }> {
  const guard = await requireTenantPermission("catalog.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  if (!Array.isArray(items) || items.length === 0) {
    return { success: false, message: "Selecciona al menos un producto del maestro." };
  }

  try {
    const published = await productService.publishBatchToCatalog(guard.session.tenantId, items);
    revalidateProductViews(guard.session.tenantId, guard.tenant.slug);
    return {
      success: true,
      message: `${published.length} ${published.length === 1 ? "producto montado" : "productos montados"} en tu catálogo.`,
      count: published.length,
    };
  } catch (error) {
    console.error("publishBatchToCatalogAction error:", error);
    return {
      success: false,
      message: formatActionError(error, "No se pudieron montar los productos al catálogo."),
    };
  }
}

export async function unpublishProductFromCatalogAction(
  productId: string,
  catalogId: string
): Promise<ProductActionResult> {
  const guard = await requireTenantPermission("catalog.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  if (!productId?.trim() || !catalogId?.trim()) {
    return { success: false, message: "Datos inválidos para desmontar del catálogo." };
  }

  try {
    await productService.unpublishLink(
      guard.session.tenantId,
      productId.trim(),
      catalogId.trim()
    );
    revalidateProductViews(guard.session.tenantId, guard.tenant.slug, { skipProductsPage: true });
    return {
      success: true,
      message: "Producto desmontado del catálogo (sigue en tu maestro).",
    };
  } catch (error) {
    console.error("unpublishProductFromCatalogAction error:", error);
    return {
      success: false,
      message: formatActionError(error, "No se pudo desmontar del catálogo."),
    };
  }
}

export async function unpublishBatchFromCatalogAction(
  links: Array<{ productId: string; catalogId: string }>
): Promise<{ success: boolean; message: string; count?: number }> {
  const guard = await requireTenantPermission("catalog.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  if (!Array.isArray(links) || links.length === 0) {
    return { success: true, message: "Sin cambios pendientes.", count: 0 };
  }

  try {
    const res = await productService.unpublishLinksBatch(guard.session.tenantId, links);
    revalidateProductViews(guard.session.tenantId, guard.tenant.slug, { skipProductsPage: true });
    return {
      success: true,
      message: `${res.deletedCount} ${res.deletedCount === 1 ? "producto desmontado" : "productos desmontados"} del catálogo.`,
      count: res.deletedCount,
    };
  } catch (error) {
    console.error("unpublishBatchFromCatalogAction error:", error);
    return {
      success: false,
      message: formatActionError(error, "No se pudieron desmontar los productos."),
    };
  }
}

export async function setStatusBatchProductsAction(
  updates: Array<{ productId: string; status: ProductStatus }>
): Promise<{ success: boolean; message: string; count?: number }> {
  const guard = await requireTenantPermission("products.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  if (!Array.isArray(updates) || updates.length === 0) {
    return { success: true, message: "Sin cambios pendientes.", count: 0 };
  }

  try {
    const res = await productService.setStatusBatch(guard.session.tenantId, updates);
    revalidateProductViews(guard.session.tenantId, guard.tenant.slug, { skipProductsPage: true });
    return {
      success: true,
      message: `${res.updatedCount} ${res.updatedCount === 1 ? "producto actualizado" : "productos actualizados"}.`,
      count: res.updatedCount,
    };
  } catch (error) {
    console.error("setStatusBatchProductsAction error:", error);
    return {
      success: false,
      message: formatActionError(error, "No se pudo actualizar el estado de los productos."),
    };
  }
}
