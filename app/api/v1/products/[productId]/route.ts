import { NextResponse } from "next/server";
import { requireActiveTenantSession } from "@/lib/tenant-guard";
import { productService } from "@/lib/modules/products/application/product.service";
import {
  ProductDomainError,
  type UpdateMasterProductInput,
} from "@/lib/modules/products/domain/product.types";
import { sanitizeSafeUrl } from "@/lib/storefront/core/landing-schema";
import { revalidateMenuCache } from "@/lib/cache";

function sanitizeImages(urls?: unknown): string[] | undefined {
  if (!Array.isArray(urls)) return undefined;
  return urls
    .map((u) => (typeof u === "string" ? sanitizeSafeUrl(u) : null))
    .filter((u): u is string => Boolean(u))
    .slice(0, 6);
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ productId: string }> }
) {
  const guard = await requireActiveTenantSession();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: 401 });
  }

  const { productId } = await context.params;
  const product = await productService.findById(guard.session.tenantId, productId);
  if (!product) {
    return NextResponse.json({ error: "Producto no encontrado." }, { status: 404 });
  }

  return NextResponse.json({ product });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ productId: string }> }
) {
  const guard = await requireActiveTenantSession();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: 401 });
  }

  try {
    const { productId } = await context.params;
    const body = (await request.json()) as UpdateMasterProductInput;
    const cleanImages = sanitizeImages(body.images);
    const cleanImageUrl =
      body.imageUrl !== undefined
        ? body.imageUrl
          ? sanitizeSafeUrl(body.imageUrl)
          : null
        : undefined;

    const product = await productService.update(guard.session.tenantId, productId, {
      ...body,
      imageUrl: cleanImageUrl,
      images: cleanImages,
    });

    revalidateMenuCache(guard.session.tenantId, guard.tenant.slug);
    return NextResponse.json({ product });
  } catch (error) {
    if (error instanceof ProductDomainError) {
      const status =
        error.code === "NOT_FOUND"
          ? 404
          : error.code === "DUPLICATE_INTERNAL_CODE" || error.code === "DUPLICATE_SKU"
          ? 409
          : 400;
      return NextResponse.json({ error: error.message, code: error.code }, { status });
    }
    console.error("[api/v1/products/[productId]] PATCH error:", error);
    return NextResponse.json(
      { error: "No se pudo actualizar el producto." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ productId: string }> }
) {
  const guard = await requireActiveTenantSession();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: 401 });
  }

  try {
    const { productId } = await context.params;
    const product = await productService.setStatus(
      guard.session.tenantId,
      productId,
      "ARCHIVED"
    );
    revalidateMenuCache(guard.session.tenantId, guard.tenant.slug);
    return NextResponse.json({ product });
  } catch (error) {
    if (error instanceof ProductDomainError && error.code === "NOT_FOUND") {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    console.error("[api/v1/products/[productId]] DELETE error:", error);
    return NextResponse.json(
      { error: "No se pudo archivar el producto." },
      { status: 500 }
    );
  }
}
