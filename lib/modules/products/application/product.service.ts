import {
  ProductDomainError,
  type CreateMasterProductInput,
  type ListMasterProductsFilters,
  type MasterProductDTO,
  type ProductListSummary,
  type ProductStatus,
  type PublishToCatalogInput,
  type UpdateMasterProductInput,
} from "@/lib/modules/products/domain/product.types";
import { prismaProductRepository } from "@/lib/modules/products/infrastructure/prisma-product.repository";
import type {
  CatalogOptionCategory,
  ProductRepositoryPort,
} from "@/lib/modules/products/ports/product.repository.port";

function mapPersistenceError(error: unknown): never {
  if (error instanceof ProductDomainError) {
    throw error;
  }

  if (error && typeof error === "object" && "code" in error) {
    const code = (error as { code?: string; meta?: { target?: unknown } }).code;
    if (code === "P2002") {
      const target = JSON.stringify((error as { meta?: { target?: unknown } }).meta?.target ?? "");
      if (target.includes("sku")) {
        throw new ProductDomainError(
          "Ya existe una variante con ese SKU en tu negocio.",
          "DUPLICATE_SKU"
        );
      }
      throw new ProductDomainError(
        "Ya existe un producto con ese código interno en tu negocio.",
        "DUPLICATE_INTERNAL_CODE"
      );
    }
  }

  throw error;
}

export class ProductService {
  constructor(private readonly repo: ProductRepositoryPort) {}

  async listByTenant(
    tenantId: string,
    filters?: ListMasterProductsFilters
  ): Promise<{ products: MasterProductDTO[]; summary: ProductListSummary }> {
    return this.repo.listByTenant(tenantId, filters);
  }

  async getProductsWorkspace(tenantId: string): Promise<{
    products: MasterProductDTO[];
    summary: ProductListSummary;
    suggestedCode: string;
    catalogCategories: CatalogOptionCategory[];
  }> {
    return this.repo.getProductsWorkspace(tenantId);
  }

  async findById(tenantId: string, productId: string): Promise<MasterProductDTO | null> {
    return this.repo.findById(tenantId, productId);
  }

  async suggestNextInternalCode(tenantId: string): Promise<string> {
    return this.repo.suggestNextInternalCode(tenantId);
  }

  async listCatalogCategories(tenantId: string): Promise<CatalogOptionCategory[]> {
    return this.repo.listCatalogCategories(tenantId);
  }

  async create(tenantId: string, input: CreateMasterProductInput): Promise<MasterProductDTO> {
    try {
      return await this.repo.create(tenantId, input);
    } catch (error) {
      mapPersistenceError(error);
    }
  }

  async update(
    tenantId: string,
    productId: string,
    input: UpdateMasterProductInput
  ): Promise<MasterProductDTO> {
    try {
      return await this.repo.update(tenantId, productId, input);
    } catch (error) {
      mapPersistenceError(error);
    }
  }

  async setStatus(
    tenantId: string,
    productId: string,
    status: ProductStatus
  ): Promise<MasterProductDTO> {
    return this.repo.setStatus(tenantId, productId, status);
  }

  async publishToCatalog(
    tenantId: string,
    productId: string,
    input: PublishToCatalogInput
  ): Promise<MasterProductDTO> {
    return this.repo.publishToCatalog(tenantId, productId, input);
  }

  async publishBatchToCatalog(
    tenantId: string,
    items: Array<{ productId: string; input: PublishToCatalogInput }>
  ): Promise<MasterProductDTO[]> {
    return this.repo.publishBatchToCatalog(tenantId, items);
  }

  async unpublishFromCatalog(
    tenantId: string,
    productId: string,
    catalogId: string
  ): Promise<MasterProductDTO> {
    return this.repo.unpublishFromCatalog(tenantId, productId, catalogId);
  }

  async unpublishLink(
    tenantId: string,
    productId: string,
    catalogId: string
  ): Promise<{ deletedCount: number }> {
    return this.repo.unpublishLink(tenantId, productId, catalogId);
  }

  async unpublishLinksBatch(
    tenantId: string,
    links: Array<{ productId: string; catalogId: string }>
  ): Promise<{ deletedCount: number }> {
    return this.repo.unpublishLinksBatch(tenantId, links);
  }

  async setStatusBatch(
    tenantId: string,
    updates: Array<{ productId: string; status: ProductStatus }>
  ): Promise<{ updatedCount: number }> {
    return this.repo.setStatusBatch(tenantId, updates);
  }
}

export const productService = new ProductService(prismaProductRepository);
