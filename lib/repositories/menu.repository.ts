import type { Prisma } from "../../generated/prisma/client";
import { withPublicStorefront, withTenant } from "@/lib/db/rls";
import { ensureUniqueProductSlug } from "@/lib/slug";
import type { ProductDetailsConfig, ProductDiscountConfig } from "@/lib/types/product";

export interface RepoModifierGroup {
  id?: string;
  name: string;
  previousName?: string;
  isRequired: boolean;
  minSelections: number;
  maxSelections: number;
  saveAsReusable?: boolean;
  options: {
    name: string;
    priceExtra: number;
    isAvailable?: boolean;
  }[];
}

async function fetchReusableModifierGroups(
  tx: Prisma.TransactionClient,
  catalogId: string
) {
  try {
    const groups = await tx.sharedOptionGroup.findMany({
      where: { catalogId },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      include: {
        options: {
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        },
      },
    });

    return groups.map((g) => ({
      id: g.id,
      name: g.name,
      isRequired: g.isRequired,
      minSelections: g.minSelections,
      maxSelections: g.maxSelections,
      sortOrder: g.sortOrder,
      options: g.options.map((o) => ({
        id: o.id,
        groupId: o.groupId,
        name: o.name,
        priceExtra: o.priceExtra,
        isAvailable: o.isAvailable,
        sortOrder: o.sortOrder,
      })),
    }));
  } catch {
    return [];
  }
}

async function fetchCatalogSlugs(
  tx: Prisma.TransactionClient,
  catalogId: string,
  excludeItemId?: string
): Promise<string[]> {
  const rows = await tx.product.findMany({
    where: {
      category: { catalogId },
      ...(excludeItemId ? { id: { not: excludeItemId } } : {}),
    },
    select: { slug: true },
  });
  return rows
    .map((r) => r.slug?.trim())
    .filter((s): s is string => Boolean(s && s.length > 0));
}

async function upsertReusableModifierGroupInTx(
  tx: Prisma.TransactionClient,
  tenantId: string,
  catalogId: string,
  group: RepoModifierGroup
) {
  const catalog = await tx.catalog.findFirst({
    where: { id: catalogId, tenantId },
    select: { id: true },
  });
  if (!catalog) {
    throw new Error("Catálogo no encontrado o sin permisos.");
  }

  const cleanName = group.name.trim();
  if (!cleanName) return null;
  const prevName = group.previousName?.trim();
  const derivedGroupId =
    group.id && group.id.startsWith("derived-")
      ? group.id.slice("derived-".length)
      : null;

  let derivedOriginalName: string | undefined;
  if (derivedGroupId) {
    const derivedGroup = await tx.productOptionGroup.findFirst({
      where: {
        id: derivedGroupId,
        product: { category: { catalog: { tenantId } } },
      },
      select: { name: true },
    });
    derivedOriginalName = derivedGroup?.name?.trim();
  }

  let existingGroup: { id: string; name: string } | null = null;

  if (
    group.id &&
    !group.id.startsWith("temp-") &&
    !group.id.startsWith("derived-")
  ) {
    existingGroup = await tx.sharedOptionGroup.findFirst({
      where: { id: group.id, catalogId },
      select: { id: true, name: true },
    });
  }

  if (!existingGroup && prevName) {
    existingGroup = await tx.sharedOptionGroup.findFirst({
      where: { catalogId, name: { equals: prevName, mode: "insensitive" } },
      select: { id: true, name: true },
    });
  }

  if (!existingGroup && derivedOriginalName) {
    existingGroup = await tx.sharedOptionGroup.findFirst({
      where: { catalogId, name: { equals: derivedOriginalName, mode: "insensitive" } },
      select: { id: true, name: true },
    });
  }

  if (!existingGroup) {
    existingGroup = await tx.sharedOptionGroup.findFirst({
      where: { catalogId, name: { equals: cleanName, mode: "insensitive" } },
      select: { id: true, name: true },
    });
  }

  const validOptions = (group.options || [])
    .filter((o) => o.name.trim().length > 0)
    .map((o, oIdx) => ({
      name: o.name.trim(),
      priceExtra: Number.isFinite(Number(o.priceExtra)) ? Number(o.priceExtra) : 0,
      isAvailable: o.isAvailable ?? true,
      sortOrder: oIdx,
    }));

  const existingDbName = existingGroup?.name?.trim();
  let targetGroupId: string;

  if (existingGroup) {
    targetGroupId = existingGroup.id;
    await tx.sharedOptionGroup.update({
      where: { id: targetGroupId },
      data: {
        name: cleanName,
        isRequired: Boolean(group.isRequired),
        minSelections: Number(group.minSelections) || 0,
        maxSelections: Number(group.maxSelections) || 1,
      },
    });
    await tx.sharedOption.deleteMany({ where: { groupId: targetGroupId } });
    if (validOptions.length > 0) {
      await tx.sharedOption.createMany({
        data: validOptions.map((opt) => ({
          groupId: targetGroupId,
          ...opt,
        })),
      });
    }
  } else {
    const lastShared = await tx.sharedOptionGroup.findFirst({
      where: { catalogId },
      orderBy: { sortOrder: "desc" },
      select: { sortOrder: true },
    });
    const created = await tx.sharedOptionGroup.create({
      data: {
        catalogId,
        name: cleanName,
        isRequired: Boolean(group.isRequired),
        minSelections: Number(group.minSelections) || 0,
        maxSelections: Number(group.maxSelections) || 1,
        sortOrder: (lastShared?.sortOrder ?? -1) + 1,
        options: {
          create: validOptions,
        },
      },
      select: { id: true },
    });
    targetGroupId = created.id;
  }

  const nameMatches = Array.from(
    new Set(
      [cleanName, prevName, existingDbName, derivedOriginalName]
        .map((n) => n?.trim())
        .filter((n): n is string => Boolean(n && n.length > 0))
    )
  );

  const matchingItemGroups = await tx.productOptionGroup.findMany({
    where: {
      product: {
        category: {
          catalogId,
        },
      },
      OR: [
        ...nameMatches.map((n) => ({
          name: { equals: n, mode: "insensitive" as const },
        })),
        ...(derivedGroupId ? [{ id: derivedGroupId }] : []),
      ],
    },
    select: { id: true },
  });

  if (matchingItemGroups.length > 0) {
    const matchingGroupIds = matchingItemGroups.map((g) => g.id);
    await tx.productOptionGroup.updateMany({
      where: { id: { in: matchingGroupIds } },
      data: {
        sharedGroupId: targetGroupId,
        name: cleanName,
        isRequired: Boolean(group.isRequired),
        minSelections: Number(group.minSelections) || 0,
        maxSelections: Number(group.maxSelections) || 1,
      },
    });

    await tx.productOption.deleteMany({
      where: { groupId: { in: matchingGroupIds } },
    });

    const optionsToCreate = matchingGroupIds.flatMap((gId) =>
      validOptions.map((opt) => ({
        groupId: gId,
        name: opt.name,
        priceExtra: opt.priceExtra,
        isAvailable: opt.isAvailable,
        sortOrder: opt.sortOrder,
      }))
    );

    if (optionsToCreate.length > 0) {
      await tx.productOption.createMany({
        data: optionsToCreate,
      });
    }
  }

  return { id: targetGroupId, name: cleanName };
}

export const menuRepository = {
  async createDefaultMenu(tenantId: string) {
    return withTenant(tenantId, async (tx) => {
      const existing = await tx.catalog.findFirst({
        where: { tenantId },
        select: { id: true },
      });
      if (existing) return existing;

      return tx.catalog.create({
        data: {
          tenantId,
          name: "Catálogo Principal",
          isActive: true,
        },
      });
    });
  },

  async getPublicMenu(tenantId: string) {
    return withPublicStorefront(tenantId, async (tx) => {
      const catalog = await tx.catalog.findFirst({
        where: { tenantId, isActive: true },
        include: {
          categories: {
            where: { isActive: true },
            orderBy: { sortOrder: "asc" },
            include: {
              products: {
                where: { isAvailable: true },
                orderBy: { sortOrder: "asc" },
                include: {
                  optionGroups: {
                    orderBy: { sortOrder: "asc" },
                    include: {
                      options: {
                        where: { isAvailable: true },
                        orderBy: { sortOrder: "asc" },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      });

      if (!catalog) return null;
      const reusableModifierGroups = await fetchReusableModifierGroups(tx, catalog.id);
      const reusableById = new Map(reusableModifierGroups.map((rg) => [rg.id, rg]));
      const reusableByName = new Map(
        reusableModifierGroups.map((rg) => [rg.name.trim().toLowerCase(), rg])
      );

      return {
        ...catalog,
        categories: catalog.categories.map((cat) => ({
          ...cat,
          items: cat.products.map((product) => ({
            ...product,
            modifierGroups: product.optionGroups.map((mg) => {
              const reusable =
                (mg.sharedGroupId ? reusableById.get(mg.sharedGroupId) : undefined) ??
                reusableByName.get(mg.name.trim().toLowerCase());
              if (!reusable) return mg;
              return {
                ...mg,
                name: reusable.name,
                isRequired: reusable.isRequired,
                minSelections: reusable.minSelections,
                maxSelections: reusable.maxSelections,
                options: reusable.options
                  .filter((o) => o.isAvailable)
                  .map((o) => ({
                    id: o.id,
                    groupId: mg.id,
                    name: o.name,
                    priceExtra: o.priceExtra,
                    isAvailable: o.isAvailable,
                    sortOrder: o.sortOrder,
                    createdAt: mg.createdAt,
                    updatedAt: mg.updatedAt,
                  })),
              };
            }),
          })),
        })),
      };
    });
  },

  async getFullMenu(tenantId: string) {
    return withTenant(tenantId, async (tx) => {
      const catalog = await tx.catalog.findFirst({
        where: { tenantId },
        include: {
          categories: {
            orderBy: { sortOrder: "asc" },
            include: {
              products: {
                orderBy: { sortOrder: "asc" },
                include: {
                  optionGroups: {
                    orderBy: { sortOrder: "asc" },
                    include: {
                      options: { orderBy: { sortOrder: "asc" } },
                    },
                  },
                },
              },
            },
          },
        },
      });

      if (!catalog) return null;
      const reusableModifierGroups = await fetchReusableModifierGroups(tx, catalog.id);
      const reusableById = new Map(reusableModifierGroups.map((rg) => [rg.id, rg]));
      const reusableByName = new Map(
        reusableModifierGroups.map((rg) => [rg.name.trim().toLowerCase(), rg])
      );

      return {
        ...catalog,
        reusableModifierGroups,
        categories: catalog.categories.map((cat) => ({
          ...cat,
          items: cat.products.map((product) => ({
            ...product,
            modifierGroups: product.optionGroups.map((mg) => {
              const reusable =
                (mg.sharedGroupId ? reusableById.get(mg.sharedGroupId) : undefined) ??
                reusableByName.get(mg.name.trim().toLowerCase());
              if (!reusable) return mg;
              return {
                ...mg,
                name: reusable.name,
                isRequired: reusable.isRequired,
                minSelections: reusable.minSelections,
                maxSelections: reusable.maxSelections,
                options: reusable.options.map((o) => ({
                  id: o.id,
                  groupId: mg.id,
                  name: o.name,
                  priceExtra: o.priceExtra,
                  isAvailable: o.isAvailable,
                  sortOrder: o.sortOrder,
                  createdAt: mg.createdAt,
                  updatedAt: mg.updatedAt,
                })),
              };
            }),
          })),
        })),
      };
    });
  },

  async createCategory(
    tenantId: string,
    catalogId: string,
    data: {
      name: string;
      description?: string;
      emoji?: string;
      parentId?: string | null;
      imageUrl?: string | null;
    }
  ) {
    return withTenant(tenantId, async (tx) => {
      const catalog = await tx.catalog.findFirst({
        where: { id: catalogId, tenantId },
        select: { id: true },
      });
      if (!catalog) {
        throw new Error("Catálogo no encontrado o sin permisos.");
      }

      let resolvedParentId: string | null = null;
      if (data.parentId) {
        const parentCat = await tx.category.findFirst({
          where: { id: data.parentId, catalogId },
          select: { id: true, catalogId: true, parentId: true },
        });
        if (!parentCat) {
          throw new Error("La categoría padre no pertenece a este catálogo");
        }
        if (parentCat.parentId) {
          throw new Error("Solo se admiten dos niveles: Categoría y Subcategoría");
        }
        resolvedParentId = parentCat.id;
      }

      const lastCategory = await tx.category.findFirst({
        where: { catalogId, parentId: resolvedParentId },
        orderBy: { sortOrder: "desc" },
        select: { sortOrder: true },
      });
      return tx.category.create({
        data: {
          catalogId,
          parentId: resolvedParentId,
          name: data.name,
          description: data.description ?? null,
          imageUrl: data.imageUrl ?? null,
          sortOrder: (lastCategory?.sortOrder ?? -1) + 1,
        },
      });
    });
  },

  async updateCategory(
    tenantId: string,
    categoryId: string,
    data: Partial<{
      name: string;
      description: string | null;
      imageUrl: string | null;
    }>
  ) {
    return withTenant(tenantId, async (tx) => {
      const owned = await tx.category.findFirst({
        where: {
          id: categoryId,
          catalog: { tenantId },
        },
        select: { id: true },
      });
      if (!owned) {
        throw new Error("Categoría no encontrada o sin permisos.");
      }

      return tx.category.update({
        where: { id: categoryId },
        data,
      });
    });
  },

  async countMenuItemsByTenant(tenantId: string): Promise<number> {
    return withTenant(tenantId, (tx) =>
      tx.product.count({
        where: {
          category: {
            catalog: {
              tenantId,
            },
          },
        },
      })
    );
  },

  async upsertReusableModifierGroup(
    tenantId: string,
    catalogId: string,
    group: RepoModifierGroup
  ) {
    return withTenant(tenantId, (tx) =>
      upsertReusableModifierGroupInTx(tx, tenantId, catalogId, group)
    );
  },

  async deleteReusableModifierGroup(tenantId: string, groupId: string) {
    return withTenant(tenantId, async (tx) => {
      const owned = await tx.sharedOptionGroup.findFirst({
        where: { id: groupId, catalog: { tenantId } },
        select: { id: true },
      });
      if (!owned) {
        throw new Error("Grupo reutilizable no encontrado o sin permisos.");
      }

      return tx.sharedOptionGroup.delete({
        where: { id: groupId },
      });
    });
  },

  async createMenuItem(
    tenantId: string,
    categoryId: string,
    data: {
      name: string;
      slug?: string | null;
      description?: string;
      price: number;
      compareAtPrice?: number | null;
      imageUrl?: string;
      imagesJson?: string[];
      discountJson?: ProductDiscountConfig | null;
      detailsJson?: ProductDetailsConfig | null;
      modifierGroups?: RepoModifierGroup[];
    }
  ) {
    return withTenant(tenantId, async (tx) => {
      const category = await tx.category.findFirst({
        where: {
          id: categoryId,
          catalog: { tenantId },
        },
        select: { id: true, catalogId: true },
      });
      if (!category) {
        throw new Error("Categoría no encontrada o sin permisos.");
      }

      const lastItem = await tx.product.findFirst({
        where: { categoryId },
        orderBy: { sortOrder: "desc" },
        select: { sortOrder: true },
      });

      const existingSlugs = await fetchCatalogSlugs(tx, category.catalogId);
      const resolvedSlug = ensureUniqueProductSlug(
        data.slug?.trim() || data.name,
        existingSlugs
      );

      const normalizedGallery = Array.isArray(data.imagesJson)
        ? data.imagesJson.map((u) => u.trim()).filter(Boolean).slice(0, 6)
        : [];
      const primaryImageUrl = normalizedGallery[0] || data.imageUrl?.trim() || null;
      if (primaryImageUrl && !normalizedGallery.includes(primaryImageUrl)) {
        normalizedGallery.unshift(primaryImageUrl);
      }

      const rawGroups = (data.modifierGroups || []).filter((g) => g.name.trim().length > 0);
      const existingReusable = await fetchReusableModifierGroups(tx, category.catalogId);
      const reusableByName = new Map(
        existingReusable.map((r) => [r.name.trim().toLowerCase(), r])
      );

      const cleanGroups = rawGroups.map((g) => {
        const matched = reusableByName.get(g.name.trim().toLowerCase());
        if (matched) {
          return {
            ...g,
            sharedGroupId: matched.id,
            name: matched.name,
            isRequired: matched.isRequired,
            minSelections: matched.minSelections,
            maxSelections: matched.maxSelections,
            options: matched.options.map((o) => ({
              name: o.name,
              priceExtra: o.priceExtra,
              isAvailable: o.isAvailable,
            })),
          };
        }
        return g;
      });

      if (rawGroups.length > 0) {
        for (const group of rawGroups) {
          if (
            group.saveAsReusable &&
            !reusableByName.has(group.name.trim().toLowerCase())
          ) {
            await upsertReusableModifierGroupInTx(tx, tenantId, category.catalogId, group);
          }
        }
      }

      return tx.product.create({
        data: {
          categoryId,
          name: data.name,
          slug: resolvedSlug,
          description: data.description ?? null,
          price: data.price,
          compareAtPrice: data.compareAtPrice ?? null,
          imageUrl: primaryImageUrl,
          imagesJson: (normalizedGallery.length > 0 ? normalizedGallery : undefined) as unknown as Prisma.InputJsonValue | undefined,
          discountJson: (data.discountJson ?? undefined) as unknown as Prisma.InputJsonValue | undefined,
          detailsJson: (data.detailsJson ?? undefined) as unknown as Prisma.InputJsonValue | undefined,
          sortOrder: (lastItem?.sortOrder ?? -1) + 1,
          optionGroups:
            cleanGroups.length > 0
              ? {
                  create: cleanGroups.map((g, gIdx) => ({
                    sharedGroupId: (g as { sharedGroupId?: string }).sharedGroupId ?? null,
                    name: g.name.trim(),
                    isRequired: g.isRequired,
                    minSelections: g.minSelections,
                    maxSelections: g.maxSelections,
                    sortOrder: gIdx,
                    options: {
                      create: g.options
                        .filter((o) => o.name.trim().length > 0)
                        .map((o, oIdx: number) => ({
                          name: o.name.trim(),
                          priceExtra: o.priceExtra,
                          isAvailable: o.isAvailable ?? true,
                          sortOrder: oIdx,
                        })),
                    },
                  })),
                }
              : undefined,
        },
      });
    });
  },

  async updateMenuItem(
    tenantId: string,
    itemId: string,
    data: Partial<{
      categoryId: string;
      name: string;
      slug: string | null;
      description: string;
      price: number;
      compareAtPrice: number | null;
      imageUrl: string;
      imagesJson: string[];
      discountJson: ProductDiscountConfig | null;
      detailsJson: ProductDetailsConfig | null;
      isAvailable: boolean;
      isHighlighted: boolean;
      modifierGroups: RepoModifierGroup[];
    }>
  ) {
    return withTenant(tenantId, async (tx) => {
      const existingItem = await tx.product.findFirst({
        where: {
          id: itemId,
          category: { catalog: { tenantId } },
        },
        include: { category: { select: { catalogId: true } } },
      });
      if (!existingItem) {
        throw new Error("Producto no encontrado o sin permisos.");
      }

      if (data.categoryId && data.categoryId !== existingItem.categoryId) {
        const targetCategory = await tx.category.findFirst({
          where: { id: data.categoryId, catalog: { tenantId } },
          select: { id: true },
        });
        if (!targetCategory) {
          throw new Error("La categoría destino no pertenece a tu tienda.");
        }
      }

      const rawGroups = data.modifierGroups
        ? data.modifierGroups.filter((g) => g.name.trim().length > 0)
        : undefined;

      const catalogId = existingItem.category.catalogId;

      let nextSlug: string | undefined;
      if (
        data.slug !== undefined ||
        (data.name && (!existingItem.slug || existingItem.name !== data.name))
      ) {
        const existingSlugs = await fetchCatalogSlugs(tx, catalogId, itemId);
        nextSlug = ensureUniqueProductSlug(
          data.slug?.trim() || data.name || existingItem.name || "articulo",
          existingSlugs,
          itemId
        );
      }

      let normalizedGallery: string[] | undefined;
      let resolvedImageUrl = data.imageUrl;
      if (data.imagesJson !== undefined) {
        normalizedGallery = data.imagesJson.map((u) => u.trim()).filter(Boolean).slice(0, 6);
        if (normalizedGallery.length > 0) {
          resolvedImageUrl = normalizedGallery[0];
        } else if (data.imageUrl !== undefined) {
          resolvedImageUrl = data.imageUrl;
        } else {
          resolvedImageUrl = "";
        }
      }

      const existingReusable =
        rawGroups && rawGroups.length > 0
          ? await fetchReusableModifierGroups(tx, catalogId)
          : [];
      const reusableByName = new Map(
        existingReusable.map((r) => [r.name.trim().toLowerCase(), r])
      );

      if (rawGroups && rawGroups.length > 0) {
        for (const group of rawGroups) {
          if (
            group.saveAsReusable &&
            !reusableByName.has(group.name.trim().toLowerCase())
          ) {
            await upsertReusableModifierGroupInTx(tx, tenantId, catalogId, group);
          }
        }
      }

      const cleanGroups = rawGroups?.map((g) => {
        const matched = reusableByName.get(g.name.trim().toLowerCase());
        if (matched) {
          return {
            ...g,
            sharedGroupId: matched.id,
            name: matched.name,
            isRequired: matched.isRequired,
            minSelections: matched.minSelections,
            maxSelections: matched.maxSelections,
            options: matched.options.map((o) => ({
              name: o.name,
              priceExtra: o.priceExtra,
              isAvailable: o.isAvailable,
            })),
          };
        }
        return g;
      });

      if (cleanGroups !== undefined) {
        await tx.productOptionGroup.deleteMany({
          where: { productId: itemId },
        });
      }

      return tx.product.update({
        where: { id: itemId },
        data: {
          categoryId: data.categoryId,
          name: data.name,
          ...(nextSlug !== undefined ? { slug: nextSlug } : {}),
          description: data.description,
          price: data.price,
          ...(data.compareAtPrice !== undefined ? { compareAtPrice: data.compareAtPrice } : {}),
          imageUrl: resolvedImageUrl,
          ...(normalizedGallery !== undefined
            ? { imagesJson: normalizedGallery as unknown as Prisma.InputJsonValue }
            : {}),
          ...(data.discountJson !== undefined
            ? {
                discountJson: (data.discountJson ?? null) as unknown as Prisma.InputJsonValue,
              }
            : {}),
          ...(data.detailsJson !== undefined
            ? {
                detailsJson: (data.detailsJson ?? null) as unknown as Prisma.InputJsonValue,
              }
            : {}),
          isAvailable: data.isAvailable,
          isHighlighted: data.isHighlighted,
          ...(cleanGroups
            ? {
                optionGroups: {
                  create: cleanGroups.map((g, gIdx) => ({
                    sharedGroupId: (g as { sharedGroupId?: string }).sharedGroupId ?? null,
                    name: g.name.trim(),
                    isRequired: g.isRequired,
                    minSelections: g.minSelections,
                    maxSelections: g.maxSelections,
                    sortOrder: gIdx,
                    options: {
                      create: g.options
                        .filter((o) => o.name.trim().length > 0)
                        .map((o, oIdx: number) => ({
                          name: o.name.trim(),
                          priceExtra: o.priceExtra,
                          isAvailable: o.isAvailable ?? true,
                          sortOrder: oIdx,
                        })),
                    },
                  })),
                },
              }
            : {}),
        },
      });
    });
  },

  async toggleItemAvailability(tenantId: string, itemId: string) {
    return withTenant(tenantId, async (tx) => {
      const item = await tx.product.findFirst({
        where: {
          id: itemId,
          category: { catalog: { tenantId } },
        },
        select: { isAvailable: true },
      });
      if (!item) {
        throw new Error("Producto no encontrado o sin permisos.");
      }

      return tx.product.update({
        where: { id: itemId },
        data: { isAvailable: !item.isAvailable },
      });
    });
  },

  async deleteMenuItem(tenantId: string, itemId: string) {
    return withTenant(tenantId, async (tx) => {
      const item = await tx.product.findFirst({
        where: {
          id: itemId,
          category: { catalog: { tenantId } },
        },
        select: { id: true },
      });
      if (!item) {
        throw new Error("Producto no encontrado o sin permisos.");
      }

      return tx.product.delete({ where: { id: itemId } });
    });
  },

  async deleteCategory(tenantId: string, categoryId: string) {
    return withTenant(tenantId, async (tx) => {
      const category = await tx.category.findFirst({
        where: {
          id: categoryId,
          catalog: { tenantId },
        },
        select: { id: true },
      });
      if (!category) {
        throw new Error("Categoría no encontrada o sin permisos.");
      }

      return tx.category.delete({ where: { id: categoryId } });
    });
  },

  async createModifierGroup(
    tenantId: string,
    productId: string,
    data: {
      name: string;
      isRequired?: boolean;
      minSelections?: number;
      maxSelections?: number;
    }
  ) {
    return withTenant(tenantId, async (tx) => {
      const product = await tx.product.findFirst({
        where: {
          id: productId,
          category: { catalog: { tenantId } },
        },
        select: { id: true },
      });
      if (!product) {
        throw new Error("Producto no encontrado o sin permisos.");
      }

      const lastGroup = await tx.productOptionGroup.findFirst({
        where: { productId },
        orderBy: { sortOrder: "desc" },
        select: { sortOrder: true },
      });
      return tx.productOptionGroup.create({
        data: {
          productId,
          name: data.name,
          isRequired: data.isRequired ?? false,
          minSelections: data.minSelections ?? 0,
          maxSelections: data.maxSelections ?? 1,
          sortOrder: (lastGroup?.sortOrder ?? -1) + 1,
        },
      });
    });
  },

  async updateModifierGroup(
    tenantId: string,
    groupId: string,
    data: Partial<{
      name: string;
      isRequired: boolean;
      minSelections: number;
      maxSelections: number;
      sortOrder: number;
    }>
  ) {
    return withTenant(tenantId, async (tx) => {
      const group = await tx.productOptionGroup.findFirst({
        where: {
          id: groupId,
          product: { category: { catalog: { tenantId } } },
        },
        select: { id: true },
      });
      if (!group) {
        throw new Error("Grupo no encontrado o sin permisos.");
      }

      return tx.productOptionGroup.update({
        where: { id: groupId },
        data,
      });
    });
  },

  async deleteModifierGroup(tenantId: string, groupId: string) {
    return withTenant(tenantId, async (tx) => {
      const group = await tx.productOptionGroup.findFirst({
        where: {
          id: groupId,
          product: { category: { catalog: { tenantId } } },
        },
        select: { id: true },
      });
      if (!group) {
        throw new Error("Grupo no encontrado o sin permisos.");
      }

      return tx.productOptionGroup.delete({ where: { id: groupId } });
    });
  },

  async createModifierOption(
    tenantId: string,
    groupId: string,
    data: {
      name: string;
      priceExtra?: number;
      isAvailable?: boolean;
    }
  ) {
    return withTenant(tenantId, async (tx) => {
      const group = await tx.productOptionGroup.findFirst({
        where: {
          id: groupId,
          product: { category: { catalog: { tenantId } } },
        },
        select: { id: true },
      });
      if (!group) {
        throw new Error("Grupo no encontrado o sin permisos.");
      }

      const lastOption = await tx.productOption.findFirst({
        where: { groupId },
        orderBy: { sortOrder: "desc" },
        select: { sortOrder: true },
      });
      return tx.productOption.create({
        data: {
          groupId,
          name: data.name,
          priceExtra: data.priceExtra ?? 0,
          isAvailable: data.isAvailable ?? true,
          sortOrder: (lastOption?.sortOrder ?? -1) + 1,
        },
      });
    });
  },

  async updateModifierOption(
    tenantId: string,
    optionId: string,
    data: Partial<{
      name: string;
      priceExtra: number;
      isAvailable: boolean;
      sortOrder: number;
    }>
  ) {
    return withTenant(tenantId, async (tx) => {
      const option = await tx.productOption.findFirst({
        where: {
          id: optionId,
          group: { product: { category: { catalog: { tenantId } } } },
        },
        select: { id: true },
      });
      if (!option) {
        throw new Error("Opción no encontrada o sin permisos.");
      }

      return tx.productOption.update({
        where: { id: optionId },
        data,
      });
    });
  },

  async deleteModifierOption(tenantId: string, optionId: string) {
    return withTenant(tenantId, async (tx) => {
      const option = await tx.productOption.findFirst({
        where: {
          id: optionId,
          group: { product: { category: { catalog: { tenantId } } } },
        },
        select: { id: true },
      });
      if (!option) {
        throw new Error("Opción no encontrada o sin permisos.");
      }

      return tx.productOption.delete({ where: { id: optionId } });
    });
  },
};
