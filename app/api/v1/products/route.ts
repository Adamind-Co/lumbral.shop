import { NextResponse } from "next/server";
import { requireActiveTenantSession } from "@/lib/tenant-guard";
import { productService } from "@/lib/modules/products/application/product.service";
import {
  ProductDomainError,
  type CreateMasterProductInput,
  type ListMasterProductsFilters,
} from "@/lib/modules/products/domain/product.types";
import { sanitizeSafeUrl } from "@/lib/storefront/core/landing-schema";

function sanitizeImages(urls?: unknown): string[] | undefined {
  if (!Array.isArray(urls)) return undefined;
  return urls
    .map((u) => (typeof u === "string" ? sanitizeSafeUrl(u) : null))
    .filter((u): u is string => Boolean(u))
    .slice(0, 6);
}

export async function GET(request: Request) {
  const guard = await requireActiveTenantSession();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: 401 });
  }

  try {
    const url = new URL(request.url);
    const query = url.searchParams.get("q") ?? undefined;
    const statusParam = (url.searchParams.get("status") ?? "ACTIVE").toUpperCase();
    const catalogStateParam = (url.searchParams.get("catalogState") ?? "ALL").toUpperCase();

    const filters: ListMasterProductsFilters = {
      query,
      status:
        statusParam === "ARCHIVED" || statusParam === "ALL"
          ? statusParam
          : "ACTIVE",
      catalogState:
        catalogStateParam === "PUBLISHED" || catalogStateParam === "UNPUBLISHED"
          ? catalogStateParam
          : "ALL",
    };

    const result = await productService.listByTenant(guard.session.tenantId, filters);
    return NextResponse.json(result);
  } catch (error) {
    console.error("[api/v1/products] GET error:", error);
    return NextResponse.json(
      { error: "No se pudieron consultar los productos." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const guard = await requireActiveTenantSession();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: 401 });
  }

  try {
    const body = (await request.json()) as CreateMasterProductInput;
    const cleanImages = sanitizeImages(body.images);
    const cleanImageUrl = body.imageUrl ? sanitizeSafeUrl(body.imageUrl) : null;

    const product = await productService.create(guard.session.tenantId, {
      ...body,
      imageUrl: cleanImageUrl,
      images: cleanImages,
    });

    return NextResponse.json({ product }, { status: 201 });
  } catch (error) {
    if (error instanceof ProductDomainError) {
      const status =
        error.code === "DUPLICATE_INTERNAL_CODE" || error.code === "DUPLICATE_SKU"
          ? 409
          : 400;
      return NextResponse.json({ error: error.message, code: error.code }, { status });
    }
    console.error("[api/v1/products] POST error:", error);
    return NextResponse.json(
      { error: "No se pudo crear el producto." },
      { status: 500 }
    );
  }
}
