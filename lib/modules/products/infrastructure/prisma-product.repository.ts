import type { Prisma } from "../../../../generated/prisma/client";
import { withTenant } from "@/lib/db/rls";
import { ensureUniqueProductSlug } from "@/lib/slug";
import { normalizeProductImages } from "@/lib/types/product";
import {
  normalizeBarcode,
  normalizeInternalCode,
  parseDecimalNumber,
  ProductDomainError,
  roundMoney,
  roundQty,
  STOCK_POLICIES,
  validateMasterProductInput,
  type CreateMasterProductInput,
  type ListMasterProductsFilters,
  type MasterProductDTO,
  type ProductListSummary,
  type ProductStatus,
  type ProductType,
  type PublishToCatalogInput,
  type StockPolicy,
  type UnitOfMeasure,
  type UpdateMasterProductInput,
} from "@/lib/modules/products/domain/product.types";
import type {
  CatalogOptionCategory,
  ProductRepositoryPort,
} from "@/lib/modules/products/ports/product.repository.port";

const PRODUCT_MASTER_INCLUDE = {
  variants: {
    orderBy: [{ isDefault: "desc" as const }, { createdAt: "asc" as const }],
  },
  catalogItems: {
    include: {
      catalog: { select: { id: true, name: true } },
      category: { select: { id: true, name: true } },
    },
    orderBy: [{ createdAt: "asc" as const }],
  },
} satisfies Prisma.ProductInclude;

type ProductWithRelations = Prisma.ProductGetPayload<{
  include: typeof PRODUCT_MASTER_INCLUDE;
}>;

function mapProductToDTO(row: ProductWithRelations): MasterProductDTO {
  const images = normalizeProductImages(row.imageUrl ?? null, row.imagesJson);
  const stockPolicies = new Set<string>(STOCK_POLICIES);

  return {
    id: row.id,
    tenantId: row.tenantId,
    internalCode: row.internalCode,
    barcode: row.barcode ?? null,
    name: row.name,
    shortDescription: row.shortDescription ?? null,
    description: row.description ?? null,
    brand: row.brand ?? null,
    productType: (row.productType as ProductType) || "GOOD",
    unitOfMeasure: (row.unitOfMeasure as UnitOfMeasure) || "UND",
    trackInventory: Boolean(row.trackInventory),
    trackLots: Boolean(row.trackLots),
    unitCost: roundMoney(parseDecimalNumber(row.unitCost, 0)),
    basePrice: roundMoney(parseDecimalNumber(row.basePrice, 0)),
    taxRate: roundMoney(parseDecimalNumber(row.taxRate, 0)),
    minStockAlert:
      row.minStockAlert !== null && row.minStockAlert !== undefined
        ? roundQty(parseDecimalNumber(row.minStockAlert, 0))
        : null,
    status: row.status === "ARCHIVED" ? "ARCHIVED" : "ACTIVE",
    stockOnHand: roundQty(parseDecimalNumber(row.stockOnHand, 0)),
    stockReserved: roundQty(parseDecimalNumber(row.stockReserved, 0)),
    stockAvailable: roundQty(parseDecimalNumber(row.stockAvailable, 0)),
    stockSyncedAt: row.stockSyncedAt ? row.stockSyncedAt.toISOString() : null,
    imageUrl: images[0] ?? row.imageUrl ?? null,
    images,
    variants: row.variants.map((v) => ({
      id: v.id,
      productId: v.productId,
      sku: v.sku,
      barcode: v.barcode ?? null,
      title: v.title,
      attributesJson:
        v.attributesJson && typeof v.attributesJson === "object" && !Array.isArray(v.attributesJson)
          ? (v.attributesJson as Record<string, string>)
          : null,
      unitCost:
        v.unitCost !== null && v.unitCost !== undefined
          ? roundMoney(parseDecimalNumber(v.unitCost, 0))
          : null,
      price:
        v.price !== null && v.price !== undefined
          ? roundMoney(parseDecimalNumber(v.price, 0))
          : null,
      isDefault: Boolean(v.isDefault),
      isActive: Boolean(v.isActive),
      stockOnHand: roundQty(parseDecimalNumber(v.stockOnHand, 0)),
      stockReserved: roundQty(parseDecimalNumber(v.stockReserved, 0)),
      stockAvailable: roundQty(parseDecimalNumber(v.stockAvailable, 0)),
      stockSyncedAt: v.stockSyncedAt ? v.stockSyncedAt.toISOString() : null,
    })),
    catalogPublications: row.catalogItems.map((ci) => ({
      id: ci.id,
      catalogId: ci.catalogId,
      catalogName: ci.catalog.name,
      categoryId: ci.categoryId,
      categoryName: ci.category.name,
      slug: ci.slug ?? null,
      displayName: ci.displayName ?? null,
      displayPrice:
        ci.displayPrice !== null && ci.displayPrice !== undefined
          ? roundMoney(parseDecimalNumber(ci.displayPrice, 0))
          : null,
      stockPolicy: (stockPolicies.has(ci.stockPolicy) ? ci.stockPolicy : "IGNORE") as StockPolicy,
      isPublished: Boolean(ci.isPublished),
      isAvailable: Boolean(ci.isAvailable),
    })),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function computeNextInternalCodeFromList(codes: Array<string | null | undefined>): string {
  let maxNum = 0;
  const taken = new Set<string>();
  for (const raw of codes) {
    const code = raw?.trim().toUpperCase();
    if (!code) continue;
    taken.add(code);
    const match = /^PRD-(\d+)$/.exec(code);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) {
        maxNum = n;
      }
    }
  }

  let candidateNum = Math.max(maxNum + 1, codes.length + 1);
  let candidate = `PRD-${String(candidateNum).padStart(4, "0")}`;
  while (taken.has(candidate)) {
    candidateNum += 1;
    candidate = `PRD-${String(candidateNum).padStart(4, "0")}`;
  }
  return candidate;
}

export async function generateNextInternalCodeInTx(
  tx: Prisma.TransactionClient,
  tenantId: string
): Promise<string> {
  const existingCodes = await tx.product.findMany({
    where: { tenantId },
    select: { internalCode: true },
  });
  return computeNextInternalCodeFromList(existingCodes.map((r) => r.internalCode));
}

function buildProductSummary(allMapped: MasterProductDTO[]): ProductListSummary {
  return {
    total: allMapped.filter((p) => p.status === "ACTIVE").length,
    publishedCount: allMapped.filter(
      (p) => p.status === "ACTIVE" && p.catalogPublications.length > 0
    ).length,
    masterOnlyCount: allMapped.filter(
      (p) => p.status === "ACTIVE" && p.catalogPublications.length === 0
    ).length,
    trackedCount: allMapped.filter((p) => p.status === "ACTIVE" && p.trackInventory).length,
    archivedCount: allMapped.filter((p) => p.status === "ARCHIVED").length,
  };
}

function mapCatalogsToOptionCategories(
  catalogs: Array<{
    id: string;
    name: string;
    categories: Array<{ id: string; name: string; parentId: string | null }>;
  }>
): CatalogOptionCategory[] {
  const options: CatalogOptionCategory[] = [];
  for (const catalog of catalogs) {
    const byId = new Map(catalog.categories.map((c) => [c.id, c]));
    for (const cat of catalog.categories) {
      const parent = cat.parentId ? byId.get(cat.parentId) : undefined;
      options.push({
        id: cat.id,
        catalogId: catalog.id,
        catalogName: catalog.name,
        name: cat.name,
        parentId: cat.parentId ?? null,
        parentName: parent?.name ?? null,
      });
    }
  }
  return options;
}

async function publishProductInTx(
  tx: Prisma.TransactionClient,
  tenantId: string,
  productId: string,
  input: PublishToCatalogInput
): Promise<MasterProductDTO> {
  const [product, category] = await Promise.all([
    tx.product.findFirst({
      where: { id: productId, tenantId, deletedAt: null },
      select: {
        id: true,
        name: true,
        basePrice: true,
      },
    }),
    tx.category.findFirst({
      where: {
        id: input.categoryId,
        catalog: { tenantId },
      },
      select: { id: true, catalogId: true },
    }),
  ]);

  if (!product) {
    throw new ProductDomainError("Producto no encontrado o sin permisos.", "NOT_FOUND");
  }
  if (!category) {
    throw new ProductDomainError("La categoría destino no pertenece a tu catálogo.", "NOT_FOUND");
  }

  const existingSlugsRows = await tx.catalogItem.findMany({
    where: { catalogId: category.catalogId, productId: { not: productId } },
    select: { slug: true },
  });
  const existingSlugs = existingSlugsRows
    .map((r) => r.slug?.trim())
    .filter((s): s is string => Boolean(s));

  const resolvedSlug = ensureUniqueProductSlug(
    input.displayName?.trim() || product.name,
    existingSlugs,
    product.id
  );

  const stockPolicy: StockPolicy =
    input.stockPolicy && STOCK_POLICIES.includes(input.stockPolicy)
      ? input.stockPolicy
      : "IGNORE";

  const displayPrice =
    input.displayPrice !== null && input.displayPrice !== undefined
      ? roundMoney(parseDecimalNumber(input.displayPrice, 0))
      : roundMoney(parseDecimalNumber(product.basePrice, 0));

  const lastItem = await tx.catalogItem.findFirst({
    where: { categoryId: category.id },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });

  await tx.catalogItem.upsert({
    where: {
      catalogId_productId: {
        catalogId: category.catalogId,
        productId: product.id,
      },
    },
    update: {
      categoryId: category.id,
      slug: resolvedSlug,
      displayName: input.displayName?.trim() || null,
      displayPrice,
      stockPolicy,
      isPublished: true,
      isAvailable: input.isAvailable ?? true,
    },
    create: {
      tenantId,
      catalogId: category.catalogId,
      categoryId: category.id,
      productId: product.id,
      slug: resolvedSlug,
      displayName: input.displayName?.trim() || null,
      displayPrice,
      stockPolicy,
      isPublished: true,
      isAvailable: input.isAvailable ?? true,
      isHighlighted: false,
      sortOrder: (lastItem?.sortOrder ?? -1) + 1,
    },
  });

  await tx.product.update({
    where: { id: product.id },
    data: { status: "ACTIVE" },
  });

  const refreshed = await tx.product.findFirstOrThrow({
    where: { id: product.id, tenantId },
    include: PRODUCT_MASTER_INCLUDE,
  });
  return mapProductToDTO(refreshed);
}

export class PrismaProductRepository implements ProductRepositoryPort {
  async listByTenant(
    tenantId: string,
    filters?: ListMasterProductsFilters
  ): Promise<{ products: MasterProductDTO[]; summary: ProductListSummary }> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx.product.findMany({
        where: { tenantId, deletedAt: null },
        include: PRODUCT_MASTER_INCLUDE,
        orderBy: [{ createdAt: "desc" }],
      });

      const allMapped = rows.map(mapProductToDTO);
      const summary = buildProductSummary(allMapped);

      const statusFilter = filters?.status ?? "ACTIVE";
      const catalogState = filters?.catalogState ?? "ALL";
      const q = filters?.query?.trim().toLowerCase() ?? "";

      const filtered = allMapped.filter((p) => {
        if (statusFilter !== "ALL" && p.status !== statusFilter) return false;
        if (catalogState === "PUBLISHED" && p.catalogPublications.length === 0) return false;
        if (catalogState === "UNPUBLISHED" && p.catalogPublications.length > 0) return false;

        if (q) {
          const matchesProduct =
            p.name.toLowerCase().includes(q) ||
            p.internalCode.toLowerCase().includes(q) ||
            (p.barcode && p.barcode.toLowerCase().includes(q)) ||
            (p.brand && p.brand.toLowerCase().includes(q));
          const matchesVariant = p.variants.some(
            (v) =>
              v.sku.toLowerCase().includes(q) ||
              (v.barcode && v.barcode.toLowerCase().includes(q)) ||
              v.title.toLowerCase().includes(q)
          );
          if (!matchesProduct && !matchesVariant) return false;
        }
        return true;
      });

      return { products: filtered, summary };
    });
  }

  async getProductsWorkspace(tenantId: string): Promise<{
    products: MasterProductDTO[];
    summary: ProductListSummary;
    suggestedCode: string;
    catalogCategories: CatalogOptionCategory[];
  }> {
    return withTenant(tenantId, async (tx) => {
      const [productRows, catalogs] = await Promise.all([
        tx.product.findMany({
          where: { tenantId, deletedAt: null },
          include: PRODUCT_MASTER_INCLUDE,
          orderBy: [{ createdAt: "desc" }],
        }),
        tx.catalog.findMany({
          where: { tenantId },
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          include: {
            categories: {
              orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
              select: { id: true, name: true, parentId: true },
            },
          },
        }),
      ]);

      const products = productRows.map(mapProductToDTO);
      return {
        products,
        summary: buildProductSummary(products),
        suggestedCode: computeNextInternalCodeFromList(products.map((p) => p.internalCode)),
        catalogCategories: mapCatalogsToOptionCategories(catalogs),
      };
    });
  }

  async findById(tenantId: string, productId: string): Promise<MasterProductDTO | null> {
    return withTenant(tenantId, async (tx) => {
      const row = await tx.product.findFirst({
        where: { id: productId, tenantId, deletedAt: null },
        include: PRODUCT_MASTER_INCLUDE,
      });
      return row ? mapProductToDTO(row) : null;
    });
  }

  async suggestNextInternalCode(tenantId: string): Promise<string> {
    return withTenant(tenantId, (tx) => generateNextInternalCodeInTx(tx, tenantId));
  }

  async listCatalogCategories(tenantId: string): Promise<CatalogOptionCategory[]> {
    return withTenant(tenantId, async (tx) => {
      const catalogs = await tx.catalog.findMany({
        where: { tenantId },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        include: {
          categories: {
            orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
            select: { id: true, name: true, parentId: true },
          },
        },
      });

      return mapCatalogsToOptionCategories(catalogs);
    });
  }

  async create(tenantId: string, input: CreateMasterProductInput): Promise<MasterProductDTO> {
    const validated = validateMasterProductInput(input, { allowEmptyInternalCode: true });

    return withTenant(tenantId, async (tx) => {
      const internalCode =
        validated.internalCode || (await generateNextInternalCodeInTx(tx, tenantId));

      const variantsToCreate =
        validated.variants && validated.variants.length > 0
          ? validated.variants
          : [
              {
                sku: internalCode,
                barcode: validated.barcode,
                title: "Estándar",
                attributesJson: null,
                unitCost: validated.unitCost,
                price: validated.basePrice,
                isDefault: true,
                isActive: true,
              },
            ];

      const created = await tx.product.create({
        data: {
          tenantId,
          internalCode,
          barcode: validated.barcode,
          name: validated.name,
          shortDescription: validated.shortDescription,
          description: validated.description,
          brand: validated.brand,
          productType: validated.productType,
          unitOfMeasure: validated.unitOfMeasure,
          trackInventory: validated.trackInventory,
          trackLots: validated.trackLots,
          unitCost: validated.unitCost,
          basePrice: validated.basePrice,
          taxRate: validated.taxRate,
          minStockAlert: validated.minStockAlert,
          status: "ACTIVE",
          imageUrl: validated.imageUrl,
          imagesJson: (validated.images.length > 0
            ? validated.images
            : undefined) as unknown as Prisma.InputJsonValue | undefined,
          variants: {
            create: variantsToCreate.map((v) => ({
              tenantId,
              sku: v.sku,
              barcode: v.barcode,
              title: v.title,
              attributesJson: (v.attributesJson ?? undefined) as unknown as
                | Prisma.InputJsonValue
                | undefined,
              unitCost: v.unitCost ?? validated.unitCost,
              price: v.price ?? validated.basePrice,
              isDefault: v.isDefault,
              isActive: v.isActive,
            })),
          },
        },
        include: PRODUCT_MASTER_INCLUDE,
      });

      return mapProductToDTO(created);
    });
  }

  async update(
    tenantId: string,
    productId: string,
    input: UpdateMasterProductInput
  ): Promise<MasterProductDTO> {
    return withTenant(tenantId, async (tx) => {
      const existing = await tx.product.findFirst({
        where: { id: productId, tenantId, deletedAt: null },
        include: PRODUCT_MASTER_INCLUDE,
      });
      if (!existing) {
        throw new ProductDomainError("Producto no encontrado o sin permisos.", "NOT_FOUND");
      }

      const mergedInput: CreateMasterProductInput = {
        internalCode:
          input.internalCode !== undefined ? input.internalCode : existing.internalCode,
        barcode: input.barcode !== undefined ? input.barcode : existing.barcode,
        name: input.name !== undefined ? input.name : existing.name,
        shortDescription:
          input.shortDescription !== undefined
            ? input.shortDescription
            : existing.shortDescription,
        description:
          input.description !== undefined ? input.description : existing.description,
        brand: input.brand !== undefined ? input.brand : existing.brand,
        productType:
          input.productType !== undefined
            ? input.productType
            : (existing.productType as ProductType),
        unitOfMeasure:
          input.unitOfMeasure !== undefined
            ? input.unitOfMeasure
            : (existing.unitOfMeasure as UnitOfMeasure),
        trackInventory:
          input.trackInventory !== undefined ? input.trackInventory : existing.trackInventory,
        trackLots:
          input.trackLots !== undefined ? input.trackLots : existing.trackLots,
        unitCost:
          input.unitCost !== undefined
            ? input.unitCost
            : parseDecimalNumber(existing.unitCost, 0),
        basePrice:
          input.basePrice !== undefined
            ? input.basePrice
            : parseDecimalNumber(existing.basePrice, 0),
        taxRate:
          input.taxRate !== undefined
            ? input.taxRate
            : parseDecimalNumber(existing.taxRate, 0),
        minStockAlert:
          input.minStockAlert !== undefined
            ? input.minStockAlert
            : existing.minStockAlert !== null
            ? parseDecimalNumber(existing.minStockAlert, 0)
            : null,
        imageUrl: input.imageUrl !== undefined ? input.imageUrl : existing.imageUrl,
        images:
          input.images !== undefined
            ? input.images
            : normalizeProductImages(existing.imageUrl ?? null, existing.imagesJson),
        variants: input.variants,
      };

      const validated = validateMasterProductInput(mergedInput);

      await tx.product.update({
        where: { id: productId },
        data: {
          internalCode: validated.internalCode,
          barcode: validated.barcode,
          name: validated.name,
          shortDescription: validated.shortDescription,
          description: validated.description,
          brand: validated.brand,
          productType: validated.productType,
          unitOfMeasure: validated.unitOfMeasure,
          trackInventory: validated.trackInventory,
          trackLots: validated.trackLots,
          unitCost: validated.unitCost,
          basePrice: validated.basePrice,
          taxRate: validated.taxRate,
          minStockAlert: validated.minStockAlert,
          ...(input.status ? { status: input.status } : {}),
          imageUrl: validated.imageUrl,
          imagesJson: (validated.images.length > 0
            ? validated.images
            : []) as unknown as Prisma.InputJsonValue,
        },
      });

      if (validated.variants && validated.variants.length > 0) {
        const existingVariantsById = new Map(existing.variants.map((v) => [v.id, v]));
        const incomingIds = new Set<string>();

        for (const v of validated.variants) {
          if (v.id && existingVariantsById.has(v.id)) {
            incomingIds.add(v.id);
            await tx.productVariant.update({
              where: { id: v.id },
              data: {
                sku: normalizeInternalCode(v.sku),
                barcode: normalizeBarcode(v.barcode),
                title: v.title,
                attributesJson: (v.attributesJson ?? undefined) as unknown as
                  | Prisma.InputJsonValue
                  | undefined,
                unitCost: v.unitCost,
                price: v.price,
                isDefault: v.isDefault,
                isActive: v.isActive,
              },
            });
          } else {
            const createdVariant = await tx.productVariant.create({
              data: {
                tenantId,
                productId,
                sku: normalizeInternalCode(v.sku),
                barcode: normalizeBarcode(v.barcode),
                title: v.title,
                attributesJson: (v.attributesJson ?? undefined) as unknown as
                  | Prisma.InputJsonValue
                  | undefined,
                unitCost: v.unitCost,
                price: v.price,
                isDefault: v.isDefault,
                isActive: v.isActive,
              },
            });
            incomingIds.add(createdVariant.id);
          }
        }

        const removedIds = existing.variants
          .filter((v) => !incomingIds.has(v.id) && !v.isDefault)
          .map((v) => v.id);
        if (removedIds.length > 0) {
          await tx.productVariant.updateMany({
            where: { id: { in: removedIds }, tenantId },
            data: { isActive: false },
          });
        }
      } else if (existing.variants.length === 1 && existing.variants[0].isDefault) {
        const onlyDefault = existing.variants[0];
        await tx.productVariant.update({
          where: { id: onlyDefault.id },
          data: {
            sku: validated.internalCode,
            barcode: validated.barcode,
            unitCost: validated.unitCost,
            price: validated.basePrice,
          },
        });
      }

      const refreshed = await tx.product.findFirstOrThrow({
        where: { id: productId, tenantId },
        include: PRODUCT_MASTER_INCLUDE,
      });
      return mapProductToDTO(refreshed);
    });
  }

  async setStatus(
    tenantId: string,
    productId: string,
    status: ProductStatus
  ): Promise<MasterProductDTO> {
    return withTenant(tenantId, async (tx) => {
      const existing = await tx.product.findFirst({
        where: { id: productId, tenantId, deletedAt: null },
        select: { id: true },
      });
      if (!existing) {
        throw new ProductDomainError("Producto no encontrado o sin permisos.", "NOT_FOUND");
      }

      if (status === "ARCHIVED") {
        await tx.catalogItem.updateMany({
          where: { productId, tenantId },
          data: { isPublished: false, isAvailable: false },
        });
      }

      const updated = await tx.product.update({
        where: { id: productId },
        data: { status },
        include: PRODUCT_MASTER_INCLUDE,
      });

      return mapProductToDTO(updated);
    });
  }

  async publishToCatalog(
    tenantId: string,
    productId: string,
    input: PublishToCatalogInput
  ): Promise<MasterProductDTO> {
    return withTenant(tenantId, (tx) => publishProductInTx(tx, tenantId, productId, input));
  }

  async publishBatchToCatalog(
    tenantId: string,
    items: Array<{ productId: string; input: PublishToCatalogInput }>
  ): Promise<MasterProductDTO[]> {
    return withTenant(tenantId, async (tx) => {
      const results: MasterProductDTO[] = [];
      for (const entry of items) {
        results.push(await publishProductInTx(tx, tenantId, entry.productId, entry.input));
      }
      return results;
    });
  }

  async unpublishFromCatalog(
    tenantId: string,
    productId: string,
    catalogId: string
  ): Promise<MasterProductDTO> {
    return withTenant(tenantId, async (tx) => {
      await tx.catalogItem.deleteMany({
        where: { tenantId, productId, catalogId },
      });

      const refreshed = await tx.product.findFirst({
        where: { id: productId, tenantId, deletedAt: null },
        include: PRODUCT_MASTER_INCLUDE,
      });
      if (!refreshed) {
        throw new ProductDomainError("Producto no encontrado o sin permisos.", "NOT_FOUND");
      }
      return mapProductToDTO(refreshed);
    });
  }

  async unpublishLink(
    tenantId: string,
    productId: string,
    catalogId: string
  ): Promise<{ deletedCount: number }> {
    return withTenant(tenantId, async (tx) => {
      const deleted = await tx.catalogItem.deleteMany({
        where: { tenantId, productId, catalogId },
      });
      return { deletedCount: deleted.count };
    });
  }

  async unpublishLinksBatch(
    tenantId: string,
    links: Array<{ productId: string; catalogId: string }>
  ): Promise<{ deletedCount: number }> {
    const clean = links
      .map((l) => ({ productId: l.productId.trim(), catalogId: l.catalogId.trim() }))
      .filter((l) => l.productId.length > 0 && l.catalogId.length > 0);
    if (clean.length === 0) return { deletedCount: 0 };

    return withTenant(tenantId, async (tx) => {
      const deleted = await tx.catalogItem.deleteMany({
        where: {
          tenantId,
          OR: clean.map((l) => ({ productId: l.productId, catalogId: l.catalogId })),
        },
      });
      return { deletedCount: deleted.count };
    });
  }

  async setStatusBatch(
    tenantId: string,
    updates: Array<{ productId: string; status: ProductStatus }>
  ): Promise<{ updatedCount: number }> {
    if (updates.length === 0) return { updatedCount: 0 };

    const archivedIds = Array.from(
      new Set(updates.filter((u) => u.status === "ARCHIVED").map((u) => u.productId.trim()).filter(Boolean))
    );
    const activeIds = Array.from(
      new Set(updates.filter((u) => u.status === "ACTIVE").map((u) => u.productId.trim()).filter(Boolean))
    );

    return withTenant(tenantId, async (tx) => {
      let updatedCount = 0;

      if (archivedIds.length > 0) {
        await tx.catalogItem.updateMany({
          where: { tenantId, productId: { in: archivedIds } },
          data: { isPublished: false, isAvailable: false },
        });
        const res = await tx.product.updateMany({
          where: { tenantId, id: { in: archivedIds }, deletedAt: null },
          data: { status: "ARCHIVED" },
        });
        updatedCount += res.count;
      }

      if (activeIds.length > 0) {
        const res = await tx.product.updateMany({
          where: { tenantId, id: { in: activeIds }, deletedAt: null },
          data: { status: "ACTIVE" },
        });
        updatedCount += res.count;
      }

      return { updatedCount };
    });
  }
}

export const prismaProductRepository = new PrismaProductRepository();
