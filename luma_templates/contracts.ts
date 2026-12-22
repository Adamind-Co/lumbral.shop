import type { FooterConfig, LandingPayload, MotionLevel, TemplateId } from "@/lib/types/landing";
import type { ProductDetailsConfig, ProductDiscountConfig } from "@/lib/types/product";
import type { StorefrontCartItem } from "@/lib/storefront/core/types";

export interface LumaBusinessHour {
  dayOfWeek: number;
  openTime: string;
  closeTime: string;
  isClosed?: boolean;
}

export interface LumaCatalogModifierOption {
  id: string;
  name: string;
  priceExtra: number;
  isAvailable: boolean;
}

export interface LumaCatalogModifierGroup {
  id: string;
  name: string;
  isRequired: boolean;
  minSelections: number;
  maxSelections: number;
  options: LumaCatalogModifierOption[];
}

export interface LumaCatalogItem {
  id: string;
  catalogItemId?: string;
  internalCode?: string;
  slug: string;
  name: string;
  description: string | null;
  price: number;
  compareAtPrice?: number | null;
  imageUrl: string | null;
  images?: string[];
  photoCount?: number;
  discount?: ProductDiscountConfig | null;
  details?: ProductDetailsConfig | null;
  categoryId?: string;
  categoryName?: string;
  subcategoryId?: string | null;
  subcategoryName?: string | null;
  isAvailable: boolean;
  isHighlighted: boolean;
  trackInventory?: boolean;
  stockAvailable?: number;
  stockPolicy?: string;
  requiresOptionSelection?: boolean;
  modifierGroups?: LumaCatalogModifierGroup[];
}

export interface LumaCatalogCategory {
  id: string;
  name: string;
  description: string | null;
  imageUrl?: string | null;
  parentId?: string | null;
  subcategories?: LumaCatalogCategory[];
  items: LumaCatalogItem[];
}

export interface LumaTenantContext {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  logoUrl: string | null;
  coverUrl: string | null;
  /** Dedicated link-preview image (1200x630); takes priority over hero/cover/logo in Open Graph */
  shareImageUrl?: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  brandColor: string;
  instagramUrl: string | null;
  facebookUrl: string | null;
  tiktokUrl: string | null;
  websiteUrl: string | null;
  planKey: string;
  isMenuOnly: boolean;
  isPlanMenuOnly: boolean;
  allowTakeout: boolean;
  allowDelivery: boolean;
  allowWhatsAppOrdering: boolean;
  whatsappNumber: string | null;
  whatsappUrl?: string;
  timezone?: string;
  legalName?: string | null;
  nit?: string | null;
  email?: string | null;
  returnsPolicyUrl?: string | null;
  pqrsUrl?: string | null;
  sicUrl?: string | null;
  isStoreOpen: boolean;
  businessHours: LumaBusinessHour[];
  /** Set when the store takes online appointments: link to its booking page (append ?servicio=<productId>) */
  onlineBookingUrl?: string | null;
}

/**
 * Contrato único que TODA plantilla de Luma debe implementar.
 * Garantiza que cualquier plantilla nueva sea intercambiable sin perder datos ni romper el flujo de WhatsApp.
 */
export interface LumaTemplateProps {
  tenant: LumaTenantContext;
  landing: LandingPayload;
  categories: LumaCatalogCategory[];
  /** Cuando es true (ej. en MobileLandingEditor), muestra solo la vista previa sin carrito interactivo completo */
  isPreview?: boolean;
}

export type LumaTemplateComponent = React.ComponentType<LumaTemplateProps>;

export type LumaTemplateComponentMap = Record<TemplateId, LumaTemplateComponent>;

/**
 * Contrato único que TODA plantilla de Luma debe implementar para la vista de detalle de producto (/a/[productSlug]).
 * Obliga en tiempo de compilación a que cada TemplateId tenga su propia vista de producto acorde a su diseño.
 */
export interface LumaProductDetailProps {
  tenant: LumaTenantContext;
  landing: LandingPayload;
  item: LumaCatalogItem;
  relatedItems: LumaCatalogItem[];
}

export type LumaProductDetailComponent = React.ComponentType<LumaProductDetailProps>;

export type LumaProductDetailComponentMap = Record<TemplateId, LumaProductDetailComponent>;

/**
 * Contrato opcional para que una plantilla defina su propio CartDrawer estilizado.
 * Si una plantilla no registra uno, CartIsland usa el CartDrawer por defecto.
 */
export interface LumaCartDrawerProps {
  tenantId: string;
  isOpen: boolean;
  motionLevel?: MotionLevel;
  onClose: () => void;
  cart: StorefrontCartItem[];
  setCart: React.Dispatch<React.SetStateAction<StorefrontCartItem[]>>;
  brandColor?: string;
  buttonTextColor?: string;
  isStoreOpen?: boolean;
  allowTakeout?: boolean;
  allowDelivery?: boolean;
  allowWhatsAppOrdering?: boolean;
  whatsappNumber?: string | null;
  minLeadHours?: number;
  businessHours?: LumaBusinessHour[];
  timezone?: string;
  deliveryZonesInfo?: string;
}

export type LumaCartDrawerComponent = React.ComponentType<LumaCartDrawerProps>;

/**
 * Contrato mínimo que todo footer de plantilla Lumbral debe cumplir:
 * - Recibe `tenant` y opcionalmente `footerConfig` (medios de pago colombianos).
 * - Debe montar `LumaCopyrightBar`, el cual incluye obligatoriamente `LumaLegalBar`
 *   (Política de Privacidad Ley 1581/2012 y Términos y Condiciones Ley 1480/2011)
 *   personalizado con `tenant.name`.
 */
export interface LumaFooterProps {
  tenant: LumaTenantContext;
  footerConfig?: FooterConfig | null;
}
