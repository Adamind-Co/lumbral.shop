import { resolveStoredTemplateParams } from "@/lib/templates/registry";
import type { TemplateId, ThemeConfig } from "@/lib/types/landing";
import type { ProductImageFrame } from "./crop-geometry";

const FRAME_4_3: ProductImageFrame = { width: 4, height: 3, label: "4:3" };
const FRAME_1_1: ProductImageFrame = { width: 1, height: 1, label: "1:1" };
const FRAME_4_5: ProductImageFrame = { width: 4, height: 5, label: "4:5" };

/**
 * Aspect ratio of the product card media box in each storefront template (see each template's
 * `.cardMedia` / card image CSS). Cards render with object-fit: cover, so cropping the photo to
 * this exact ratio in the editor means the storefront shows it without cutting anything more.
 */
const FIXED_FRAMES: Partial<Record<TemplateId, ProductImageFrame>> = {
  "pet-market": FRAME_1_1,
  "urban-catalog": FRAME_1_1,
  "local-warm": FRAME_1_1,
  "boutique-minimal": FRAME_4_3,
  "editorial-clean": FRAME_4_3,
  "catalog-express": FRAME_4_3,
};

/** Templates whose card ratio is a merchant setting (`imageRatio` param) */
const CONFIGURABLE_FRAMES: Partial<
  Record<TemplateId, { default: ProductImageFrame; alternate: ProductImageFrame }>
> = {
  "modern-market": { default: FRAME_1_1, alternate: FRAME_4_5 },
  "bakery-cakes": { default: FRAME_4_5, alternate: FRAME_1_1 },
  "floral-catalog": { default: FRAME_4_5, alternate: FRAME_1_1 },
};

export function resolveProductImageFrame(
  templateId: TemplateId | string | null | undefined,
  themeConfig?: Pick<ThemeConfig, "templateParams" | "templateParamsById"> | null
): ProductImageFrame {
  if (!templateId) return FRAME_4_3;
  const id = templateId as TemplateId;

  const configurable = CONFIGURABLE_FRAMES[id];
  if (configurable) {
    const ratio = resolveStoredTemplateParams(id, themeConfig).imageRatio;
    return ratio === configurable.alternate.label ? configurable.alternate : configurable.default;
  }

  return FIXED_FRAMES[id] ?? FRAME_4_3;
}
