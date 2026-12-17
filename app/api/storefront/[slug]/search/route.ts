import { NextResponse } from "next/server";
import { getCachedPublicMenu, getCachedTenantBySlug } from "@/lib/repositories/cached-data";
import { buildCatalogCategoriesFromMenu } from "@/lib/storefront/catalog-serializer";
import { searchCatalog } from "@/lib/search/catalog-search";
import { isTenantSubscriptionLockedOut } from "@/lib/storefront/storefront-data";
import { isDatabaseUnavailableError } from "@/lib/db-errors";
import { checkRateLimit, extractClientIpFromHeaders } from "@/lib/rate-limit";

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const ip = extractClientIpFromHeaders(request.headers);
    const rl = checkRateLimit({
      namespace: "storefront-search",
      key: ip,
      limit: 60,
      windowMs: 60 * 1000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Demasiadas búsquedas en poco tiempo" },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }

    const { slug } = await context.params;
    const url = new URL(request.url);
    const q = url.searchParams.get("q") ?? "";
    const categoryId = url.searchParams.get("categoryId");
    const subcategoryId = url.searchParams.get("subcategoryId");
    const limitParam = parseInt(url.searchParams.get("limit") ?? "6", 10);
    const limit = Number.isFinite(limitParam) ? Math.min(20, Math.max(1, limitParam)) : 6;

    const tenant = await getCachedTenantBySlug(slug);
    if (!tenant || !tenant.isActive || isTenantSubscriptionLockedOut(tenant)) {
      return NextResponse.json({ error: "Tienda no encontrada" }, { status: 404 });
    }

    const menu = await getCachedPublicMenu(tenant.id);
    const categories = buildCatalogCategoriesFromMenu(menu);
    const result = searchCatalog(categories, q, {
      categoryId,
      subcategoryId,
      limit,
    });

    return NextResponse.json(result, {
      headers: {
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120",
      },
    });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return NextResponse.json({ error: "Servicio temporalmente no disponible" }, { status: 503 });
    }
    console.error("[api/storefront/search] Error:", error);
    return NextResponse.json({ error: "Error en búsqueda" }, { status: 500 });
  }
}
