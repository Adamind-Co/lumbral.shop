"use server";

import { requireTenantPermission } from "@/lib/access/server";
import { menuRepository, RepoModifierGroup } from "@/lib/repositories/menu.repository";
import { tenantRepository } from "@/lib/repositories/tenant.repository";
import { revalidateMenuCache } from "@/lib/cache";
import { sanitizeSafeUrl } from "@/lib/storefront/core/landing-schema";
import { revalidatePath } from "next/cache";
import type { ProductDetailsConfig, ProductDiscountConfig } from "@/lib/types/product";

export type MenuActionResult = {
  success: boolean;
  message: string;
};

function sanitizeImageUrls(urls?: string[]): string[] | undefined {
  if (!Array.isArray(urls)) return undefined;
  return urls
    .map((u) => sanitizeSafeUrl(u))
    .filter((u): u is string => Boolean(u))
    .slice(0, 6);
}

async function triggerMenuRevalidation(tenantId: string, slug?: string) {
  try {
    const resolvedSlug = slug ?? (await tenantRepository.findById(tenantId))?.slug;
    if (resolvedSlug) {
      revalidateMenuCache(tenantId, resolvedSlug);
    } else {
      revalidateMenuCache(tenantId);
    }
  } catch (error) {
    console.error("Error triggering menu revalidation", error);
  }
}

export async function createDefaultMenuAction(): Promise<MenuActionResult> {
  const guard = await requireTenantPermission("catalog.manage");
  if (!guard.ok) return { success: false, message: guard.error };

  try {
    await menuRepository.createDefaultMenu(guard.session.tenantId);
    await triggerMenuRevalidation(guard.session.tenantId);
    revalidatePath("/dashboard/catalogo");
    return { success: true, message: "Catálogo creado" };
  } catch (error) {
    console.error("createDefaultMenuAction error:", error);
    return { success: false, message: "No se pudo crear el catálogo" };
  }
}

export async function toggleAvailabilityAction(
  itemId: string
): Promise<MenuActionResult> {
  const guard = await requireTenantPermission("catalog.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  if (!itemId?.trim()) return { success: false, message: "Item inválido" };

  try {
    await menuRepository.toggleItemAvailability(guard.session.tenantId, itemId.trim());
    await triggerMenuRevalidation(guard.session.tenantId, guard.tenant.slug);
    revalidatePath("/dashboard/catalogo");
    return { success: true, message: "Disponibilidad actualizada" };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error && error.message.includes("no encontrado")
          ? error.message
          : "No se pudo actualizar la disponibilidad",
    };
  }
}

export async function setAvailabilityBatchAction(
  updates: Array<{ itemId: string; isAvailable: boolean }>
): Promise<MenuActionResult> {
  const guard = await requireTenantPermission("catalog.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  if (!Array.isArray(updates) || updates.length === 0) {
    return { success: true, message: "Sin cambios pendientes" };
  }

  try {
    const res = await menuRepository.setItemsAvailabilityBatch(guard.session.tenantId, updates);
    await triggerMenuRevalidation(guard.session.tenantId, guard.tenant.slug);
    revalidatePath("/dashboard/productos");
    return {
      success: true,
      message: `${res.updatedCount} ${res.updatedCount === 1 ? "producto actualizado" : "productos actualizados"}`,
    };
  } catch (error) {
    console.error("setAvailabilityBatchAction error:", error);
    return { success: false, message: "No se pudo actualizar la disponibilidad." };
  }
}

export async function deleteItemsBatchAction(
  itemIds: string[]
): Promise<MenuActionResult> {
  const guard = await requireTenantPermission("catalog.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  if (!Array.isArray(itemIds) || itemIds.length === 0) {
    return { success: true, message: "Sin elementos por desmontar" };
  }

  try {
    const res = await menuRepository.deleteMenuItemsBatch(guard.session.tenantId, itemIds);
    await triggerMenuRevalidation(guard.session.tenantId, guard.tenant.slug);
    revalidatePath("/dashboard/productos");
    revalidatePath("/dashboard/inicio");
    return {
      success: true,
      message: `${res.deletedCount} ${res.deletedCount === 1 ? "producto desmontado" : "productos desmontados"}`,
    };
  } catch (error) {
    console.error("deleteItemsBatchAction error:", error);
    return { success: false, message: "No se pudieron desmontar los productos." };
  }
}

export async function addCategoryAction(
  name: string,
  parentId?: string | null,
  description?: string
): Promise<MenuActionResult> {
  const guard = await requireTenantPermission("catalog.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  if (!name?.trim()) return { success: false, message: "Nombre de categoría requerido" };
  if (name.trim().length > 100) {
    return { success: false, message: "El nombre de la categoría es demasiado largo" };
  }

  const menu = await menuRepository.getFullMenu(guard.session.tenantId);
  if (!menu) return { success: false, message: "Catálogo no encontrado" };

  try {
    await menuRepository.createCategory(guard.session.tenantId, menu.id, {
      name: name.trim(),
      parentId: parentId || null,
      description: description?.trim().slice(0, 500) || undefined,
    });
    await triggerMenuRevalidation(guard.session.tenantId);
    revalidatePath("/dashboard/catalogo");
    return {
      success: true,
      message: parentId
        ? `Subcategoría "${name.trim()}" creada`
        : `Categoría "${name.trim()}" creada`,
    };
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : "No se pudo crear la categoría",
    };
  }
}

export async function updateCategoryAction(
  categoryId: string,
  name: string,
  description?: string | null
): Promise<MenuActionResult> {
  const guard = await requireTenantPermission("catalog.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  if (!categoryId?.trim() || !name?.trim()) {
    return { success: false, message: "Datos de categoría inválidos" };
  }
  if (name.trim().length > 100) {
    return { success: false, message: "El nombre de la categoría es demasiado largo" };
  }

  try {
    await menuRepository.updateCategory(guard.session.tenantId, categoryId.trim(), {
      name: name.trim(),
      ...(description !== undefined
        ? { description: description?.trim().slice(0, 500) || null }
        : {}),
    });
    await triggerMenuRevalidation(guard.session.tenantId);
    revalidatePath("/dashboard/catalogo");
    return { success: true, message: `Categoría actualizada a "${name.trim()}"` };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error && error.message.includes("no encontrada")
          ? error.message
          : "No se pudo actualizar la categoría",
    };
  }
}

export async function updateCategoryCoverAction(
  categoryId: string,
  imageUrl: string | null
): Promise<MenuActionResult> {
  const guard = await requireTenantPermission("catalog.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  if (!categoryId?.trim()) return { success: false, message: "Categoría inválida" };

  let safeImageUrl: string | null = null;
  if (imageUrl && imageUrl.trim()) {
    safeImageUrl = sanitizeSafeUrl(imageUrl);
    if (!safeImageUrl) {
      return { success: false, message: "URL de imagen inválida" };
    }
  }

  const menu = await menuRepository.getFullMenu(guard.session.tenantId);
  const owned = menu?.categories.some((c) => c.id === categoryId && !c.parentId);
  if (!owned) return { success: false, message: "Categoría raíz no encontrada" };

  try {
    await menuRepository.updateCategory(guard.session.tenantId, categoryId.trim(), {
      imageUrl: safeImageUrl,
    });
    await triggerMenuRevalidation(guard.session.tenantId);
    revalidatePath("/dashboard/tienda/diseno");
    revalidatePath("/dashboard/catalogo");
    return {
      success: true,
      message: safeImageUrl
        ? "Portada de categoría actualizada"
        : "Portada de categoría eliminada",
    };
  } catch {
    return { success: false, message: "No se pudo actualizar la portada de categoría" };
  }
}

export async function deleteCategoryAction(
  categoryId: string
): Promise<MenuActionResult> {
  const guard = await requireTenantPermission("catalog.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  if (!categoryId?.trim()) return { success: false, message: "Categoría inválida" };

  try {
    await menuRepository.deleteCategory(guard.session.tenantId, categoryId.trim());
    await triggerMenuRevalidation(guard.session.tenantId);
    revalidatePath("/dashboard/catalogo");
    return { success: true, message: "Categoría eliminada correctamente" };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error && error.message.includes("no encontrada")
          ? error.message
          : "No se pudo eliminar la categoría",
    };
  }
}

export async function addItemAction(data: {
  categoryId: string;
  name: string;
  slug?: string | null;
  price: number;
  compareAtPrice?: number | null;
  description?: string;
  imageUrl?: string;
  images?: string[];
  discount?: ProductDiscountConfig | null;
  details?: ProductDetailsConfig | null;
  modifierGroups?: RepoModifierGroup[];
}): Promise<MenuActionResult> {
  const guard = await requireTenantPermission("catalog.manage");
  if (!guard.ok) return { success: false, message: guard.error };

  if (!data.categoryId?.trim() || !data.name?.trim()) {
    return { success: false, message: "Categoría, nombre y precio son obligatorios" };
  }
  if (!Number.isFinite(data.price) || data.price < 0) {
    return { success: false, message: "El precio debe ser un número válido mayor o igual a 0" };
  }
  if (
    data.compareAtPrice != null &&
    (!Number.isFinite(data.compareAtPrice) || data.compareAtPrice < 0)
  ) {
    return { success: false, message: "El precio anterior debe ser válido" };
  }

  const safeImageUrl = data.imageUrl?.trim()
    ? sanitizeSafeUrl(data.imageUrl) ?? ""
    : "";
  const safeImages = sanitizeImageUrls(data.images);

  try {
    await menuRepository.createMenuItem(guard.session.tenantId, data.categoryId.trim(), {
      name: data.name.trim().slice(0, 140),
      slug: data.slug?.trim() || null,
      price: data.price,
      compareAtPrice: data.compareAtPrice ?? null,
      description: data.description?.trim().slice(0, 4000) || "",
      imageUrl: safeImageUrl,
      imagesJson: safeImages,
      discountJson: data.discount ?? null,
      detailsJson: data.details ?? null,
      modifierGroups: data.modifierGroups,
    });
    await triggerMenuRevalidation(guard.session.tenantId);
    revalidatePath("/dashboard/catalogo");
    return { success: true, message: `Artículo "${data.name.trim()}" creado` };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error && error.message.includes("no encontrada")
          ? error.message
          : "No se pudo crear el artículo",
    };
  }
}

export async function updateItemAction(data: {
  itemId: string;
  categoryId?: string;
  name: string;
  slug?: string | null;
  price: number;
  compareAtPrice?: number | null;
  description?: string;
  imageUrl?: string;
  images?: string[];
  discount?: ProductDiscountConfig | null;
  details?: ProductDetailsConfig | null;
  isAvailable?: boolean;
  modifierGroups?: RepoModifierGroup[];
}): Promise<MenuActionResult> {
  const guard = await requireTenantPermission("catalog.manage");
  if (!guard.ok) return { success: false, message: guard.error };

  if (!data.itemId?.trim() || !data.name?.trim()) {
    return { success: false, message: "ID, nombre y precio son obligatorios" };
  }
  if (!Number.isFinite(data.price) || data.price < 0) {
    return { success: false, message: "El precio debe ser un número válido mayor o igual a 0" };
  }
  if (
    data.compareAtPrice != null &&
    (!Number.isFinite(data.compareAtPrice) || data.compareAtPrice < 0)
  ) {
    return { success: false, message: "El precio anterior debe ser válido" };
  }

  const safeImageUrl = data.imageUrl?.trim()
    ? sanitizeSafeUrl(data.imageUrl) ?? ""
    : "";
  const safeImages = sanitizeImageUrls(data.images);

  try {
    await menuRepository.updateMenuItem(guard.session.tenantId, data.itemId.trim(), {
      categoryId: data.categoryId?.trim() || undefined,
      name: data.name.trim().slice(0, 140),
      ...(data.slug !== undefined ? { slug: data.slug } : {}),
      price: data.price,
      compareAtPrice: data.compareAtPrice ?? null,
      description: data.description?.trim().slice(0, 4000) || "",
      imageUrl: safeImageUrl,
      imagesJson: safeImages,
      discountJson: data.discount ?? null,
      detailsJson: data.details ?? null,
      modifierGroups: data.modifierGroups,
      ...(typeof data.isAvailable === "boolean" ? { isAvailable: data.isAvailable } : {}),
    });
    await triggerMenuRevalidation(guard.session.tenantId);
    revalidatePath("/dashboard/catalogo");
    return { success: true, message: `Artículo "${data.name.trim()}" actualizado` };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error &&
        (error.message.includes("no encontrado") || error.message.includes("no pertenece"))
          ? error.message
          : "No se pudo actualizar el artículo",
    };
  }
}

export async function deleteItemAction(
  itemId: string
): Promise<MenuActionResult> {
  const guard = await requireTenantPermission("catalog.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  if (!itemId?.trim()) return { success: false, message: "Artículo inválido" };

  try {
    await menuRepository.deleteMenuItem(guard.session.tenantId, itemId.trim());
    await triggerMenuRevalidation(guard.session.tenantId);
    revalidatePath("/dashboard/catalogo");
    return { success: true, message: "Artículo eliminado correctamente" };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error && error.message.includes("no encontrado")
          ? error.message
          : "No se pudo eliminar el artículo",
    };
  }
}

// --- MODIFIERS ACTIONS ---

export async function createModifierGroupAction(data: {
  menuItemId: string;
  name: string;
  isRequired?: boolean;
  minSelections?: number;
  maxSelections?: number;
}): Promise<MenuActionResult> {
  const guard = await requireTenantPermission("catalog.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  if (!data.menuItemId?.trim() || !data.name?.trim()) {
    return { success: false, message: "Nombre de grupo requerido" };
  }

  try {
    await menuRepository.createModifierGroup(guard.session.tenantId, data.menuItemId.trim(), {
      name: data.name.trim().slice(0, 100),
      isRequired: data.isRequired,
      minSelections: data.minSelections,
      maxSelections: data.maxSelections,
    });
    await triggerMenuRevalidation(guard.session.tenantId);
    revalidatePath("/dashboard/catalogo");
    return { success: true, message: `Grupo "${data.name.trim()}" agregado` };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error && error.message.includes("no encontrado")
          ? error.message
          : "No se pudo agregar el grupo",
    };
  }
}

export async function updateModifierGroupAction(data: {
  groupId: string;
  name: string;
  isRequired: boolean;
  minSelections: number;
  maxSelections: number;
}): Promise<MenuActionResult> {
  const guard = await requireTenantPermission("catalog.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  if (!data.groupId?.trim() || !data.name?.trim()) {
    return { success: false, message: "Nombre requerido" };
  }

  try {
    await menuRepository.updateModifierGroup(guard.session.tenantId, data.groupId.trim(), {
      name: data.name.trim().slice(0, 100),
      isRequired: Boolean(data.isRequired),
      minSelections: Number.isFinite(data.minSelections) ? Math.max(0, data.minSelections) : 0,
      maxSelections: Number.isFinite(data.maxSelections) ? Math.max(1, data.maxSelections) : 1,
    });
    await triggerMenuRevalidation(guard.session.tenantId);
    revalidatePath("/dashboard/catalogo");
    return { success: true, message: "Grupo actualizado" };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error && error.message.includes("no encontrado")
          ? error.message
          : "No se pudo actualizar el grupo",
    };
  }
}

export async function deleteModifierGroupAction(
  groupId: string
): Promise<MenuActionResult> {
  const guard = await requireTenantPermission("catalog.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  if (!groupId?.trim()) return { success: false, message: "Grupo inválido" };

  try {
    await menuRepository.deleteModifierGroup(guard.session.tenantId, groupId.trim());
    await triggerMenuRevalidation(guard.session.tenantId);
    revalidatePath("/dashboard/catalogo");
    return { success: true, message: "Grupo eliminado" };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error && error.message.includes("no encontrado")
          ? error.message
          : "No se pudo eliminar el grupo",
    };
  }
}

export async function createModifierOptionAction(data: {
  groupId: string;
  name: string;
  priceExtra?: number;
}): Promise<MenuActionResult> {
  const guard = await requireTenantPermission("catalog.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  if (!data.groupId?.trim() || !data.name?.trim()) {
    return { success: false, message: "Nombre de opción requerido" };
  }
  if (
    data.priceExtra !== undefined &&
    (!Number.isFinite(data.priceExtra) || data.priceExtra < 0)
  ) {
    return { success: false, message: "El precio adicional debe ser válido" };
  }

  try {
    await menuRepository.createModifierOption(guard.session.tenantId, data.groupId.trim(), {
      name: data.name.trim().slice(0, 100),
      priceExtra: data.priceExtra,
    });
    await triggerMenuRevalidation(guard.session.tenantId);
    revalidatePath("/dashboard/catalogo");
    return { success: true, message: `Opción "${data.name.trim()}" agregada` };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error && error.message.includes("no encontrado")
          ? error.message
          : "No se pudo agregar la opción",
    };
  }
}

export async function updateModifierOptionAction(data: {
  optionId: string;
  name: string;
  priceExtra: number;
  isAvailable: boolean;
}): Promise<MenuActionResult> {
  const guard = await requireTenantPermission("catalog.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  if (!data.optionId?.trim() || !data.name?.trim()) {
    return { success: false, message: "Nombre de opción requerido" };
  }
  if (!Number.isFinite(data.priceExtra) || data.priceExtra < 0) {
    return { success: false, message: "El precio adicional debe ser válido" };
  }

  try {
    await menuRepository.updateModifierOption(guard.session.tenantId, data.optionId.trim(), {
      name: data.name.trim().slice(0, 100),
      priceExtra: data.priceExtra,
      isAvailable: Boolean(data.isAvailable),
    });
    await triggerMenuRevalidation(guard.session.tenantId);
    revalidatePath("/dashboard/catalogo");
    return { success: true, message: "Opción actualizada" };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error && error.message.includes("no encontrada")
          ? error.message
          : "No se pudo actualizar la opción",
    };
  }
}

export async function deleteModifierOptionAction(
  optionId: string
): Promise<MenuActionResult> {
  const guard = await requireTenantPermission("catalog.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  if (!optionId?.trim()) return { success: false, message: "Opción inválida" };

  try {
    await menuRepository.deleteModifierOption(guard.session.tenantId, optionId.trim());
    await triggerMenuRevalidation(guard.session.tenantId);
    revalidatePath("/dashboard/catalogo");
    return { success: true, message: "Opción eliminada" };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error && error.message.includes("no encontrada")
          ? error.message
          : "No se pudo eliminar la opción",
    };
  }
}

export async function saveReusableModifierGroupAction(
  group: RepoModifierGroup
): Promise<MenuActionResult> {
  const guard = await requireTenantPermission("catalog.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  if (!group.name?.trim()) {
    return { success: false, message: "El nombre del grupo reutilizable es obligatorio" };
  }

  const menu = await menuRepository.getFullMenu(guard.session.tenantId);
  if (!menu) return { success: false, message: "Menú no encontrado" };

  try {
    await menuRepository.upsertReusableModifierGroup(
      guard.session.tenantId,
      menu.id,
      group
    );
    await triggerMenuRevalidation(guard.session.tenantId);
    revalidatePath("/dashboard/catalogo");
    return {
      success: true,
      message: `Grupo "${group.name.trim()}" guardado y actualizado en todos los platos`,
    };
  } catch {
    return { success: false, message: "No se pudo guardar el grupo reutilizable" };
  }
}

export async function deleteReusableModifierGroupAction(
  groupId: string
): Promise<MenuActionResult> {
  const guard = await requireTenantPermission("catalog.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  if (!groupId?.trim()) return { success: false, message: "Grupo inválido" };

  try {
    await menuRepository.deleteReusableModifierGroup(
      guard.session.tenantId,
      groupId.trim()
    );
    await triggerMenuRevalidation(guard.session.tenantId);
    revalidatePath("/dashboard/catalogo");
    return { success: true, message: "Grupo reutilizable eliminado" };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error && error.message.includes("no encontrado")
          ? error.message
          : "No se pudo eliminar el grupo reutilizable",
    };
  }
}
