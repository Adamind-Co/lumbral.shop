import type {
  CreateMasterProductInput,
  ListMasterProductsFilters,
  MasterProductDTO,
  ProductListSummary,
  ProductStatus,
  PublishToCatalogInput,
  UpdateMasterProductInput,
} from "@/lib/modules/products/domain/product.types";

export interface CatalogOptionCategory {
  id: string;
  catalogId: string;
  catalogName: string;
  name: string;
  parentId: string | null;
  parentName: string | null;
}

export interface ProductRepositoryPort {
  listByTenant(
    tenantId: string,
    filters?: ListMasterProductsFilters
  ): Promise<{ products: MasterProductDTO[]; summary: ProductListSummary }>;

  getProductsWorkspace(tenantId: string): Promise<{
    products: MasterProductDTO[];
    summary: ProductListSummary;
    suggestedCode: string;
    catalogCategories: CatalogOptionCategory[];
  }>;

  findById(tenantId: string, productId: string): Promise<MasterProductDTO | null>;

  suggestNextInternalCode(tenantId: string): Promise<string>;

  listCatalogCategories(tenantId: string): Promise<CatalogOptionCategory[]>;

  create(tenantId: string, input: CreateMasterProductInput): Promise<MasterProductDTO>;

  update(
    tenantId: string,
    productId: string,
    input: UpdateMasterProductInput
  ): Promise<MasterProductDTO>;

  setStatus(
    tenantId: string,
    productId: string,
    status: ProductStatus
  ): Promise<MasterProductDTO>;

  publishToCatalog(
    tenantId: string,
    productId: string,
    input: PublishToCatalogInput
  ): Promise<MasterProductDTO>;

  publishBatchToCatalog(
    tenantId: string,
    items: Array<{ productId: string; input: PublishToCatalogInput }>
  ): Promise<MasterProductDTO[]>;

  unpublishFromCatalog(
    tenantId: string,
    productId: string,
    catalogId: string
  ): Promise<MasterProductDTO>;

  unpublishLink(
    tenantId: string,
    productId: string,
    catalogId: string
  ): Promise<{ deletedCount: number }>;

  unpublishLinksBatch(
    tenantId: string,
    links: Array<{ productId: string; catalogId: string }>
  ): Promise<{ deletedCount: number }>;

  setStatusBatch(
    tenantId: string,
    updates: Array<{ productId: string; status: ProductStatus }>
  ): Promise<{ updatedCount: number }>;
}
