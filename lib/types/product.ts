export type ProductDiscountMode = "percentage" | "fixed";

export interface ProductDiscountConfig {
  isActive: boolean;
  mode: ProductDiscountMode;
  value: number;
  label?: string | null;
  endsAt?: string | null;
}

export type ProductRecommendationType =
  | "care"
  | "size_guide"
  | "materials"
  | "usage"
  | "shipping"
  | "custom";

export interface ProductRecommendationTableRow {
  label: string;
  values: string[];
}

export interface ProductRecommendationBlock {
  id: string;
  type: ProductRecommendationType;
  title: string;
  content: string;
  imageUrl?: string | null;
  columns?: string[];
  rows?: ProductRecommendationTableRow[];
}

export interface ProductDetailsConfig {
  recommendations: ProductRecommendationBlock[];
  /** Service (grooming, vet visit...): storefront shows "Agendar" and a suggested-time picker */
  isService?: boolean;
}

export const MAX_PRODUCT_IMAGES = 6;

/**
 * Normalizes primary imageUrl + imagesJson into a deduplicated gallery (primary first, max 6).
 */
export function normalizeProductImages(
  primaryUrl: string | null | undefined,
  imagesJson: unknown
): string[] {
  const result: string[] = [];
  const seen = new Set<string>();

  const pushUnique = (raw: unknown) => {
    if (typeof raw !== "string") return;
    const trimmed = raw.trim();
    if (!trimmed || seen.has(trimmed)) return;
    seen.add(trimmed);
    result.push(trimmed);
  };

  pushUnique(primaryUrl);
  if (Array.isArray(imagesJson)) {
    for (const item of imagesJson) {
      pushUnique(item);
      if (result.length >= MAX_PRODUCT_IMAGES) break;
    }
  }

  return result.slice(0, MAX_PRODUCT_IMAGES);
}

/**
 * Normalizes unknown discountJson from Postgres into a typed ProductDiscountConfig or null.
 */
export function normalizeProductDiscount(raw: unknown): ProductDiscountConfig | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const mode: ProductDiscountMode = obj.mode === "fixed" ? "fixed" : "percentage";
  const value = Number(obj.value);
  if (!Number.isFinite(value) || value < 0) return null;

  return {
    isActive: Boolean(obj.isActive),
    mode,
    value,
    label: typeof obj.label === "string" && obj.label.trim() ? obj.label.trim() : null,
    endsAt: typeof obj.endsAt === "string" && obj.endsAt.trim() ? obj.endsAt.trim() : null,
  };
}

const VALID_REC_TYPES = new Set<ProductRecommendationType>([
  "care",
  "size_guide",
  "materials",
  "usage",
  "shipping",
  "custom",
]);

/**
 * Normalizes unknown detailsJson from Postgres into a clean ProductDetailsConfig.
 */
export function normalizeProductDetails(raw: unknown): ProductDetailsConfig {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { recommendations: [] };
  }
  const obj = raw as Record<string, unknown>;
  const isService = obj.isService === true;
  const rawList = Array.isArray(obj.recommendations) ? obj.recommendations : [];

  const recommendations: ProductRecommendationBlock[] = [];

  for (let idx = 0; idx < rawList.length; idx += 1) {
    const entry = rawList[idx];
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const r = entry as Record<string, unknown>;

    const type: ProductRecommendationType =
      typeof r.type === "string" && VALID_REC_TYPES.has(r.type as ProductRecommendationType)
        ? (r.type as ProductRecommendationType)
        : "custom";

    const title = typeof r.title === "string" ? r.title.trim() : "";
    const content = typeof r.content === "string" ? r.content.trim() : "";
    const imageUrl =
      typeof r.imageUrl === "string" && r.imageUrl.trim() ? r.imageUrl.trim() : null;

    const columns = Array.isArray(r.columns)
      ? r.columns.filter((c): c is string => typeof c === "string" && c.trim().length > 0)
      : undefined;

    const rows = Array.isArray(r.rows)
      ? r.rows
          .filter(
            (row): row is Record<string, unknown> =>
              Boolean(row) && typeof row === "object" && !Array.isArray(row)
          )
          .map((row) => ({
            label: typeof row.label === "string" ? row.label.trim() : "",
            values: Array.isArray(row.values)
              ? row.values.map((v) => (typeof v === "string" ? v.trim() : String(v ?? "")))
              : [],
          }))
          .filter((row) => row.label.length > 0 || row.values.some((v) => v.length > 0))
      : undefined;

    if (!title && !content && !imageUrl && (!rows || rows.length === 0)) continue;

    recommendations.push({
      id: typeof r.id === "string" && r.id.trim() ? r.id.trim() : `rec-${idx + 1}`,
      type,
      title: title || "Información adicional",
      content,
      imageUrl,
      columns: columns && columns.length > 0 ? columns : undefined,
      rows: rows && rows.length > 0 ? rows : undefined,
    });
  }

  return isService ? { recommendations, isService } : { recommendations };
}
