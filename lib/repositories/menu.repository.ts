import type { Prisma } from "../../generated/prisma/client";
import { withPublicStorefront, withTenant } from "@/lib/db/rls";
import { ensureUniqueProductSlug } from "@/lib/slug";
import { evaluateCatalogStockPolicy } from "@/lib/modules/products/domain/product.types";
import { generateNextInternalCodeInTx } from "@/lib/modules/products/infrastructure/prisma-product.repository";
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
  excludeProductId?: string
): Promise<string[]> {
  const rows = await tx.catalogItem.findMany({
    where: {
      catalogId,
      ...(excludeProductId ? { productId: { not: excludeProductId } } : {}),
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
        product: { tenantId },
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
        catalogItems: {
          some: { catalogId },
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

type ReusableGroupDTO = Awaited<ReturnType<typeof fetchReusableModifierGroups>>[number];

function resolveProductModifierGroups<
  TGroup extends {
    id: string;
    sharedGroupId: string | null;
    name: string;
    isRequired: boolean;
    minSelections: number;
    maxSelections: number;
    createdAt: Date;
    updatedAt: Date;
    options: Array<{
      id: string;
      groupId: string;
      name: string;
      priceExtra: number;
      isAvailable: boolean;
      sortOrder: number;
      createdAt: Date;
      updatedAt: Date;
    }>;
  }
>(
  optionGroups: TGroup[],
  reusableById: Map<string, ReusableGroupDTO>,
  reusableByName: Map<string, ReusableGroupDTO>,
  onlyAvailable: boolean
) {
  return optionGroups.map((mg) => {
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
        .filter((o) => !onlyAvailable || o.isAvailable)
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
  });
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

  /**
   * Public storefront read: 100% pure PostgreSQL projection from CatalogItem + Product.
   * Zero calls to Python WMS — uses CQRS materialized `stockAvailable`.
   */
  async getPublicMenu(tenantId: string) {
    return withPublicStorefront(tenantId, async (tx) => {
      const catalog = await tx.catalog.findFirst({
        where: { tenantId, isActive: true },
        include: {
          categories: {
            where: { isActive: true },
            orderBy: { sortOrder: "asc" },
            include: {
              catalogItems: {
                where: {
                  isPublished: true,
                  isAvailable: true,
                  product: {
                    status: "ACTIVE",
                    deletedAt: null,
                  },
                },
                orderBy: { sortOrder: "asc" },
                include: {
                  product: {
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
        categories: catalog.categories.map((cat) => {
          const items = cat.catalogItems
            .map((ci) => {
              const p = ci.product;
              const stockAvailable = Number(p.stockAvailable ?? 0);
              const stockEval = evaluateCatalogStockPolicy({
                isPublished: ci.isPublished,
                isCatalogAvailable: ci.isAvailable,
                trackInventory: p.trackInventory,
                stockAvailable,
                stockPolicy: ci.stockPolicy,
              });
              if (!stockEval.visibleInStorefront) return null;

              const price = Number(ci.displayPrice ?? p.basePrice ?? 0);
              const compareAtPrice =
                ci.compareAtPrice !== null && ci.compareAtPrice !== undefined
                  ? Number(ci.compareAtPrice)
                  : null;

              return {
                id: p.id,
                catalogItemId: ci.id,
                internalCode: p.internalCode,
                slug: ci.slug,
                name: ci.displayName?.trim() || p.name,
                description: p.description,
                price,
                compareAtPrice,
                imageUrl: p.imageUrl,
                imagesJson: p.imagesJson,
                discountJson: ci.discountJson,
                detailsJson: p.detailsJson,
                isAvailable: stockEval.effectiveIsAvailable,
                isHighlighted: ci.isHighlighted,
                sortOrder: ci.sortOrder,
                trackInventory: p.trackInventory,
                stockAvailable,
                stockPolicy: ci.stockPolicy,
                modifierGroups: resolveProductModifierGroups(
                  p.optionGroups,
                  reusableById,
                  reusableByName,
                  true
                ),
              };
            })
            .filter((item): item is NonNullable<typeof item> => item !== null);

          return {
            id: cat.id,
            catalogId: cat.catalogId,
            parentId: cat.parentId,
            name: cat.name,
            description: cat.description,
            imageUrl: cat.imageUrl,
            isActive: cat.isActive,
            sortOrder: cat.sortOrder,
            createdAt: cat.createdAt,
            updatedAt: cat.updatedAt,
            items,
          };
        }),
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
              catalogItems: {
                where: {
                  product: { deletedAt: null },
                },
                orderBy: { sortOrder: "asc" },
                include: {
                  product: {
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
          id: cat.id,
          catalogId: cat.catalogId,
          parentId: cat.parentId,
          name: cat.name,
          description: cat.description,
          imageUrl: cat.imageUrl,
          isActive: cat.isActive,
          sortOrder: cat.sortOrder,
          createdAt: cat.createdAt,
          updatedAt: cat.updatedAt,
          items: cat.catalogItems.map((ci) => {
            const p = ci.product;
            const price = Number(ci.displayPrice ?? p.basePrice ?? 0);
            const compareAtPrice =
              ci.compareAtPrice !== null && ci.compareAtPrice !== undefined
                ? Number(ci.compareAtPrice)
                : null;

            return {
              id: p.id,
              catalogItemId: ci.id,
              internalCode: p.internalCode,
              slug: ci.slug,
              name: ci.displayName?.trim() || p.name,
              description: p.description,
              price,
              compareAtPrice,
              imageUrl: p.imageUrl,
              imagesJson: p.imagesJson,
              discountJson: ci.discountJson,
              detailsJson: p.detailsJson,
              isAvailable: ci.isAvailable,
              isHighlighted: ci.isHighlighted,
              sortOrder: ci.sortOrder,
              trackInventory: p.trackInventory,
              stockAvailable: Number(p.stockAvailable ?? 0),
              stockPolicy: ci.stockPolicy,
              modifierGroups: resolveProductModifierGroups(
                p.optionGroups,
                reusableById,
                reusableByName,
                false
              ),
            };
          }),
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
      tx.catalogItem.count({
        where: {
          tenantId,
          isPublished: true,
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

      const lastItem = await tx.catalogItem.findFirst({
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

      const internalCode = await generateNextInternalCodeInTx(tx, tenantId);

      return tx.product.create({
        data: {
          tenantId,
          internalCode,
          name: data.name,
          description: data.description ?? null,
          basePrice: data.price,
          imageUrl: primaryImageUrl,
          imagesJson: (normalizedGallery.length > 0 ? normalizedGallery : undefined) as unknown as Prisma.InputJsonValue | undefined,
          detailsJson: (data.detailsJson ?? undefined) as unknown as Prisma.InputJsonValue | undefined,
          variants: {
            create: {
              tenantId,
              sku: internalCode,
              title: "Estándar",
              unitCost: 0,
              price: data.price,
              isDefault: true,
              isActive: true,
            },
          },
          catalogItems: {
            create: {
              tenantId,
              catalogId: category.catalogId,
              categoryId,
              slug: resolvedSlug,
              displayPrice: data.price,
              compareAtPrice: data.compareAtPrice ?? null,
              discountJson: (data.discountJson ?? undefined) as unknown as Prisma.InputJsonValue | undefined,
              isPublished: true,
              isAvailable: true,
              isHighlighted: false,
              sortOrder: (lastItem?.sortOrder ?? -1) + 1,
            },
          },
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
      const existingProduct = await tx.product.findFirst({
        where: {
          id: itemId,
          tenantId,
          deletedAt: null,
        },
        include: {
          catalogItems: {
            take: 1,
            orderBy: { createdAt: "asc" },
          },
        },
      });
      if (!existingProduct) {
        throw new Error("Producto no encontrado o sin permisos.");
      }

      const existingCatalogItem = existingProduct.catalogItems[0] ?? null;
      let catalogId: string | null = existingCatalogItem?.catalogId ?? null;

      if (data.categoryId) {
        const targetCategory = await tx.category.findFirst({
          where: { id: data.categoryId, catalog: { tenantId } },
          select: { id: true, catalogId: true },
        });
        if (!targetCategory) {
          throw new Error("La categoría destino no pertenece a tu tienda.");
        }
        catalogId = targetCategory.catalogId;
      } else if (!catalogId) {
        const defaultCatalog = await tx.catalog.findFirst({
          where: { tenantId },
          select: { id: true },
        });
        catalogId = defaultCatalog?.id ?? null;
      }

      const rawGroups = data.modifierGroups
        ? data.modifierGroups.filter((g) => g.name.trim().length > 0)
        : undefined;

      let nextSlug: string | undefined;
      if (
        catalogId &&
        (data.slug !== undefined ||
          (data.name && (!existingCatalogItem?.slug || existingProduct.name !== data.name)))
      ) {
        const existingSlugs = await fetchCatalogSlugs(tx, catalogId, itemId);
        nextSlug = ensureUniqueProductSlug(
          data.slug?.trim() || data.name || existingProduct.name || "articulo",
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
        rawGroups && rawGroups.length > 0 && catalogId
          ? await fetchReusableModifierGroups(tx, catalogId)
          : [];
      const reusableByName = new Map(
        existingReusable.map((r) => [r.name.trim().toLowerCase(), r])
      );

      if (rawGroups && rawGroups.length > 0 && catalogId) {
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

      const updatedProduct = await tx.product.update({
        where: { id: itemId },
        data: {
          name: data.name,
          description: data.description,
          ...(data.price !== undefined ? { basePrice: data.price } : {}),
          imageUrl: resolvedImageUrl,
          ...(normalizedGallery !== undefined
            ? { imagesJson: normalizedGallery as unknown as Prisma.InputJsonValue }
            : {}),
          ...(data.detailsJson !== undefined
            ? {
                detailsJson: (data.detailsJson ?? null) as unknown as Prisma.InputJsonValue,
              }
            : {}),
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

      if (catalogId && existingCatalogItem) {
        await tx.catalogItem.update({
          where: { id: existingCatalogItem.id },
          data: {
            ...(data.categoryId ? { categoryId: data.categoryId } : {}),
            ...(nextSlug !== undefined ? { slug: nextSlug } : {}),
            ...(data.price !== undefined ? { displayPrice: data.price } : {}),
            ...(data.compareAtPrice !== undefined ? { compareAtPrice: data.compareAtPrice } : {}),
            ...(data.discountJson !== undefined
              ? { discountJson: (data.discountJson ?? null) as unknown as Prisma.InputJsonValue }
              : {}),
            ...(data.isAvailable !== undefined ? { isAvailable: data.isAvailable } : {}),
            ...(data.isHighlighted !== undefined ? { isHighlighted: data.isHighlighted } : {}),
          },
        });
      } else if (catalogId && data.categoryId) {
        await tx.catalogItem.create({
          data: {
            tenantId,
            catalogId,
            categoryId: data.categoryId,
            productId: itemId,
            slug: nextSlug ?? null,
            displayPrice: data.price ?? Number(existingProduct.basePrice),
            compareAtPrice: data.compareAtPrice ?? null,
            discountJson: (data.discountJson ?? undefined) as unknown as Prisma.InputJsonValue | undefined,
            isPublished: true,
            isAvailable: data.isAvailable ?? true,
            isHighlighted: data.isHighlighted ?? false,
          },
        });
      }

      return updatedProduct;
    });
  },

  async toggleItemAvailability(tenantId: string, itemId: string) {
    return withTenant(tenantId, async (tx) => {
      const catalogItem = await tx.catalogItem.findFirst({
        where: {
          tenantId,
          OR: [{ productId: itemId }, { id: itemId }],
        },
        select: { id: true, isAvailable: true },
      });
      if (!catalogItem) {
        throw new Error("Producto no encontrado en el catálogo.");
      }

      return tx.catalogItem.update({
        where: { id: catalogItem.id },
        data: { isAvailable: !catalogItem.isAvailable },
      });
    });
  },

  /**
   * Unmounts a product from the catalog WITHOUT deleting the master Product or its variants/stock.
   */
  async deleteMenuItem(tenantId: string, itemId: string) {
    return withTenant(tenantId, async (tx) => {
      const catalogItem = await tx.catalogItem.findFirst({
        where: {
          tenantId,
          OR: [{ productId: itemId }, { id: itemId }],
        },
        select: { id: true },
      });
      if (!catalogItem) {
        throw new Error("Producto no encontrado en el catálogo.");
      }

      return tx.catalogItem.delete({ where: { id: catalogItem.id } });
    });
  },

  async setItemsAvailabilityBatch(
    tenantId: string,
    updates: Array<{ itemId: string; isAvailable: boolean }>
  ): Promise<{ updatedCount: number }> {
    const enableIds = Array.from(
      new Set(updates.filter((u) => u.isAvailable).map((u) => u.itemId.trim()).filter(Boolean))
    );
    const disableIds = Array.from(
      new Set(updates.filter((u) => !u.isAvailable).map((u) => u.itemId.trim()).filter(Boolean))
    );
    if (enableIds.length === 0 && disableIds.length === 0) {
      return { updatedCount: 0 };
    }

    return withTenant(tenantId, async (tx) => {
      let updatedCount = 0;

      if (enableIds.length > 0) {
        const res = await tx.catalogItem.updateMany({
          where: {
            tenantId,
            OR: [{ productId: { in: enableIds } }, { id: { in: enableIds } }],
          },
          data: { isAvailable: true },
        });
        updatedCount += res.count;
      }

      if (disableIds.length > 0) {
        const res = await tx.catalogItem.updateMany({
          where: {
            tenantId,
            OR: [{ productId: { in: disableIds } }, { id: { in: disableIds } }],
          },
          data: { isAvailable: false },
        });
        updatedCount += res.count;
      }

      return { updatedCount };
    });
  },

  async deleteMenuItemsBatch(
    tenantId: string,
    itemIds: string[]
  ): Promise<{ deletedCount: number }> {
    const cleanIds = Array.from(new Set(itemIds.map((id) => id.trim()).filter(Boolean)));
    if (cleanIds.length === 0) return { deletedCount: 0 };

    return withTenant(tenantId, async (tx) => {
      const deleted = await tx.catalogItem.deleteMany({
        where: {
          tenantId,
          OR: [{ productId: { in: cleanIds } }, { id: { in: cleanIds } }],
        },
      });
      return { deletedCount: deleted.count };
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
          tenantId,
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
          product: { tenantId },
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
          product: { tenantId },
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
          product: { tenantId },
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
          group: { product: { tenantId } },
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
          group: { product: { tenantId } },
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
