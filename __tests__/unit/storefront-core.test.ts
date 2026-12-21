import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  buildWhatsAppOrderMessage,
  buildWhatsAppOrderUrl,
  formatCOP,
  normalizeWhatsAppPhone,
} from "@/lib/storefront/core/whatsapp-message";
import {
  sanitizeSafeUrl,
  validateAndSanitizeLandingPayload,
} from "@/lib/storefront/core/landing-schema";
import { isStoreOpenNow } from "@/lib/utils";
import {
  clearCart,
  reconcileCartWithCatalog,
  setCartItems,
} from "@/lib/storefront/core/cart-store";
import { isTenantSubscriptionLockedOut } from "@/lib/storefront/storefront-data";
import type { StorefrontCartItem } from "@/lib/storefront/core/types";
import type { LumaCatalogItem } from "@/luma_templates/contracts";

describe("Storefront Core: WhatsApp, Schema Validation & Hours", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("normalizes Colombian 10-digit mobile numbers and rejects invalid/empty phones", () => {
    expect(normalizeWhatsAppPhone("300 123 4567")).toBe("573001234567");
    expect(normalizeWhatsAppPhone("+57 310-555-1234")).toBe("573105551234");
    expect(normalizeWhatsAppPhone("")).toBeNull();
    expect(normalizeWhatsAppPhone(null)).toBeNull();
    expect(normalizeWhatsAppPhone("123")).toBeNull();
  });

  it("builds formatted WhatsApp message and returns null URL when store has no phone", () => {
    const items: StorefrontCartItem[] = [
      {
        id: "item-1-1",
        menuItem: {
          id: "item-1",
          name: "Camiseta Oversize",
          description: null,
          price: 45000,
          imageUrl: null,
        },
        quantity: 2,
        selections: {},
        subtotal: 90000,
      },
    ];

    const msg = buildWhatsAppOrderMessage({
      orderType: "DELIVERY",
      customerName: "Ana Gómez",
      deliveryAddress: "Cra 43A # 1-50",
      items,
    });

    expect(msg).toContain("DOMICILIO");
    expect(msg).toContain("Ana Gómez");
    expect(msg).toContain("2x Camiseta Oversize");
    expect(msg).toContain(formatCOP(90000));

    expect(
      buildWhatsAppOrderUrl(null, {
        orderType: "TAKEOUT",
        customerName: "Ana",
        items,
      })
    ).toBeNull();

    const url = buildWhatsAppOrderUrl("3001234567", {
      orderType: "TAKEOUT",
      customerName: "Ana",
      items,
    });
    expect(url).toContain("https://api.whatsapp.com/send?phone=573001234567&text=");
  });

  it("sanitizes unsafe URLs and enforces template schema limits", () => {
    expect(sanitizeSafeUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeSafeUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(sanitizeSafeUrl("https://lumbral.store/oferta")).toBe("https://lumbral.store/oferta");
    expect(sanitizeSafeUrl("/mi-tienda/a/camisa")).toBe("/mi-tienda/a/camisa");

    const sanitized = validateAndSanitizeLandingPayload({
      templateId: "unknown-template",
      heroConfig: {
        headline: "A".repeat(200),
        ctaUrl: "javascript:alert(1)",
        imageUrl: "https://cdn.example.com/hero.webp",
      },
      popupConfig: {
        enabled: true,
        ctaUrl: "javascript:evil()",
        delayMs: 999999,
      },
      slidesConfig: Array.from({ length: 15 }, (_, idx) => ({
        id: `s-${idx}`,
        imageUrl: `https://cdn.example.com/s-${idx}.webp`,
        isActive: true,
      })),
    });

    expect(sanitized.templateId).toBe("editorial-clean");
    expect(sanitized.heroConfig.headline.length).toBe(120);
    expect(sanitized.heroConfig.ctaUrl).toBeNull();
    expect(sanitized.popupConfig.ctaUrl).toBeNull();
    expect(sanitized.popupConfig.delayMs).toBe(30000);
    expect(sanitized.slidesConfig.length).toBe(10);
  });

  it("supports overnight business hours (e.g. 18:00 to 02:00)", () => {
    // 2026-11-28 is Saturday (dayOfWeek = 6). Set local Bogotá time to Sunday 01:00 (06:00 UTC)
    vi.setSystemTime(new Date("2026-11-29T06:00:00.000Z"));
    const overnightHours = [{ dayOfWeek: 6, openTime: "18:00", closeTime: "02:00" }];
    expect(isStoreOpenNow(overnightHours, "America/Bogota")).toBe(true);

    // Sunday 03:30 Bogotá (08:30 UTC) should be closed
    vi.setSystemTime(new Date("2026-11-29T08:30:00.000Z"));
    expect(isStoreOpenNow(overnightHours, "America/Bogota")).toBe(false);
  });

  it("reconciles stale cart prices/expired discounts and removes unavailable items", () => {
    const tenantId = "tenant-reconcile-test";
    clearCart(tenantId);

    setCartItems(tenantId, [
      {
        id: "p1-1",
        menuItem: {
          id: "p1",
          name: "Camisa",
          description: null,
          price: 40000, // old discounted price
          imageUrl: null,
        },
        quantity: 2,
        selections: {},
        subtotal: 80000,
      },
      {
        id: "p2-1",
        menuItem: {
          id: "p2",
          name: "Agotado",
          description: null,
          price: 25000,
          imageUrl: null,
        },
        quantity: 1,
        selections: {},
        subtotal: 25000,
      },
    ]);

    const liveCatalog: LumaCatalogItem[] = [
      {
        id: "p1",
        slug: "camisa",
        name: "Camisa Nueva",
        description: null,
        price: 55000,
        imageUrl: null,
        isAvailable: true,
        isHighlighted: false,
      },
      {
        id: "p2",
        slug: "agotado",
        name: "Agotado",
        description: null,
        price: 25000,
        imageUrl: null,
        isAvailable: false,
        isHighlighted: false,
      },
    ];

    reconcileCartWithCatalog(tenantId, liveCatalog);
    const updated = JSON.parse(sessionStorage.getItem(`luma_cart_${tenantId}`) || "[]");
    expect(updated).toHaveLength(1);
    expect(updated[0].menuItem.name).toBe("Camisa Nueva");
    expect(updated[0].menuItem.price).toBe(55000);
    expect(updated[0].subtotal).toBe(110000);
    clearCart(tenantId);
  });

  it("locks out expired subscriptions past grace period (or immediately on expired DEMO)", () => {
    vi.setSystemTime(new Date("2026-11-28T12:00:00.000Z"));
    expect(
      isTenantSubscriptionLockedOut({
        subscription: {
          status: "ACTIVE",
          currentPeriodEnd: "2026-11-01T00:00:00.000Z",
          plan: { key: "EMPRENDEDOR" },
        },
      })
    ).toBe(true);

    expect(
      isTenantSubscriptionLockedOut({
        subscription: {
          status: "TRIAL",
          currentPeriodEnd: "2026-11-25T00:00:00.000Z",
          plan: { key: "DEMO" },
        },
      })
    ).toBe(true);

    expect(
      isTenantSubscriptionLockedOut({
        subscription: {
          status: "ACTIVE",
          currentPeriodEnd: "2026-12-15T00:00:00.000Z",
          plan: { key: "EMPRENDEDOR" },
        },
      })
    ).toBe(false);
  });
});

describe("service suggested slot in WhatsApp message", () => {
  it("lists the suggested slot as pending confirmation", () => {
    const msg = buildWhatsAppOrderMessage({
      orderType: "TAKEOUT",
      customerName: "Ana",
      items: [
        {
          id: "1",
          menuItem: { id: "m", name: "Baño", description: null, price: 28000, imageUrl: null },
          quantity: 1,
          selections: {},
          subtotal: 28000,
          suggestedSlot: "lunes 22 de diciembre, en la tarde",
        },
      ],
    });
    expect(msg).toContain("Horario sugerido: lunes 22 de diciembre, en la tarde");
    expect(msg).toContain("por confirmar");
  });
});
