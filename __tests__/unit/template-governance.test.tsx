import fs from "node:fs";
import path from "node:path";
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, fireEvent, cleanup } from "@testing-library/react";
import {
  LUMA_TEMPLATES,
  resolveStoredTemplateParams,
} from "@/lib/templates/registry";
import {
  COLOMBIAN_PAYMENT_METHODS,
  GENERIC_PAYMENT_ICON_PATH,
  buildDefaultLandingPayload,
  buildPaymentMethodDefinition,
} from "@/lib/types/landing";
import { validateAndSanitizeLandingPayload } from "@/lib/storefront/core/landing-schema";
import { PaymentMethodLogo } from "@/luma_templates/shared/PaymentMethodLogo";
import { LumaPaymentMethodsBar } from "@/luma_templates/shared/LumaPaymentMethodsBar";
import { TemplateRenderer } from "@/luma_templates/TemplateRenderer";
import { ProductDetailRenderer } from "@/luma_templates/ProductDetailRenderer";
import type {
  LumaCatalogCategory,
  LumaCatalogItem,
  LumaTenantContext,
} from "@/luma_templates/contracts";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const SAMPLE_ITEM: LumaCatalogItem = {
  id: "gov-item-1",
  slug: "producto-prueba",
  name: "Producto Prueba",
  description: "Descripción de prueba",
  price: 75000,
  imageUrl: "https://example.com/item.jpg",
  categoryId: "gov-cat-1",
  categoryName: "Destacados",
  isAvailable: true,
  isHighlighted: true,
};

const SAMPLE_CATEGORIES: LumaCatalogCategory[] = [
  {
    id: "gov-cat-1",
    name: "Destacados",
    description: "Selección principal",
    parentId: null,
    items: [SAMPLE_ITEM],
    subcategories: [],
  },
];

const SAMPLE_TENANT: LumaTenantContext = {
  id: "tenant-gov-1",
  slug: "tienda-gov",
  name: "Tienda Gobernanza",
  description: "Catálogo verificado",
  logoUrl: null,
  coverUrl: null,
  phone: "3001112233",
  address: "Cra 43A # 10-20",
  city: "Medellín",
  brandColor: "#0F3D24",
  instagramUrl: "https://instagram.com/tiendagov",
  facebookUrl: null,
  tiktokUrl: null,
  websiteUrl: null,
  planKey: "PRO",
  isMenuOnly: false,
  isPlanMenuOnly: false,
  allowTakeout: true,
  allowDelivery: true,
  allowWhatsAppOrdering: true,
  whatsappNumber: "3001112233",
  whatsappUrl: "https://wa.me/573001112233",
  isStoreOpen: true,
  businessHours: [],
};

function readAllFilesInDir(dirPath: string): Array<{ filePath: string; content: string }> {
  const results: Array<{ filePath: string; content: string }> = [];
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...readAllFilesInDir(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      results.push({ filePath: full, content: fs.readFileSync(full, "utf8") });
    }
  }
  return results;
}

describe("Template Governance, Segmentation, Payment Methods & Centralized Lumbral Copyright", () => {
  afterEach(() => {
    cleanup();
  });

  it("requires valid semantic section, valid dependsOn targets, and palette swatches on every registered template", () => {
    const validSections = new Set([
      "appearance",
      "header",
      "hero",
      "catalog",
      "product",
      "footer",
    ]);

    for (const tpl of LUMA_TEMPLATES) {
      expect(["picker", "palettes", "fixed"]).toContain(tpl.colorMode);
      const keys = new Set(tpl.paramSchema.map((f) => f.key));

      for (const field of tpl.paramSchema) {
        expect(validSections.has(field.section)).toBe(true);
        if (field.dependsOn) {
          expect(keys.has(field.dependsOn.key)).toBe(true);
        }
      }

      if (tpl.colorMode === "palettes") {
        const paletteField = tpl.paramSchema.find((f) => f.key === "palette");
        expect(paletteField).toBeDefined();
        for (const opt of paletteField?.options ?? []) {
          expect(opt.swatches).toBeDefined();
          expect(opt.swatches).toHaveLength(3);
        }
      }

      if (tpl.capabilities.slides) {
        expect(tpl.slidesSupport).toBeDefined();
      }
    }
  });

  it("prohibits phantom paramSchema keys (every declared param key must be consumed in template code)", () => {
    const templatesRoot = path.resolve(process.cwd(), "luma_templates");

    for (const tpl of LUMA_TEMPLATES) {
      if (tpl.paramSchema.length === 0) continue;
      const tplDir = path.join(templatesRoot, tpl.id);
      const files = readAllFilesInDir(tplDir);
      const combinedSource = files.map((f) => f.content).join("\n");

      for (const field of tpl.paramSchema) {
        expect(
          combinedSource.includes(field.key),
          `Template "${tpl.id}" declares param "${field.key}" in registry.ts but never consumes it in luma_templates/${tpl.id}/`
        ).toBe(true);
      }
    }
  });

  it("enforces centralized Lumbral copyright (no template file may hardcode lumbral.shop or lumbral.store outside LumaCopyrightBar.tsx)", () => {
    const templatesRoot = path.resolve(process.cwd(), "luma_templates");
    const allTemplateFiles = readAllFilesInDir(templatesRoot);

    for (const file of allTemplateFiles) {
      const base = path.basename(file.filePath);
      if (base === "LumaCopyrightBar.tsx") {
        expect(file.content).toContain("https://lumbral.shop");
        expect(file.content).not.toContain("lumbral.store");
        continue;
      }
      expect(
        file.content.includes("lumbral.shop") || file.content.includes("lumbral.store"),
        `File ${file.filePath} hardcodes lumbral domain instead of using centralized LumaCopyrightBar`
      ).toBe(false);
    }
  });

  it(
    "renders mandatory LumaCopyrightBar and toggleable Colombian payment methods across all 6 templates (Home & ProductDetail)",
    async () => {
    const allMethodIds = COLOMBIAN_PAYMENT_METHODS.map((m) => m.id);
    expect(allMethodIds).toEqual([
      "bold",
      "mercado_pago",
      "cards",
      "nequi",
      "bancolombia",
      "daviplata",
    ]);

    for (const tpl of LUMA_TEMPLATES) {
      // 1. With payment methods enabled: both payment methods and centralized copyright must render
      const enabledLanding = {
        ...buildDefaultLandingPayload(SAMPLE_TENANT.name, "#0F3D24", "#F25C19"),
        templateId: tpl.id,
        footerConfig: {
          showPaymentMethods: true,
          paymentMethods: allMethodIds,
        },
      };

      const homeElement = await TemplateRenderer({
        tenant: SAMPLE_TENANT,
        landing: enabledLanding,
        categories: SAMPLE_CATEGORIES,
        isPreview: false,
      });
      const homeRender = render(homeElement);

      const homeCopyright = homeRender.container.querySelector('[data-luma-copyright="true"]');
      expect(homeCopyright, `Home of ${tpl.id} must render LumaCopyrightBar`).not.toBeNull();
      expect(homeCopyright?.textContent).toContain("Lumbral");

      const homeLegalBar = homeRender.container.querySelector('[data-luma-legal-bar="true"]');
      expect(homeLegalBar, `Home of ${tpl.id} must render LumaLegalBar`).not.toBeNull();
      expect(homeLegalBar?.querySelector('[data-luma-legal-trigger="privacy"]')).not.toBeNull();
      expect(homeLegalBar?.querySelector('[data-luma-legal-trigger="terms"]')).not.toBeNull();
      expect(homeLegalBar?.querySelector('[data-luma-legal-trigger="cookies"]')).toBeNull();
      expect(homeLegalBar?.querySelector('[data-luma-legal-trigger="consumer"]')).toBeNull();
      expect(homeLegalBar?.querySelector('a[href="https://www.sic.gov.co"]')).toBeNull();

      const homePayments = homeRender.container.querySelector(
        '[data-luma-payment-methods="true"]'
      );
      expect(
        homePayments,
        `Home of ${tpl.id} must render LumaPaymentMethodsBar when enabled`
      ).not.toBeNull();

      for (const method of COLOMBIAN_PAYMENT_METHODS) {
        const badgeEl = homePayments?.querySelector(`[data-payment-method="${method.id}"]`);
        expect(
          badgeEl,
          `Home of ${tpl.id} must render payment method ${method.id}`
        ).not.toBeNull();
        expect(badgeEl?.textContent).toBe("");
        expect(badgeEl?.querySelector("img")).not.toBeNull();
      }
      homeRender.unmount();
      cleanup();

      // 2. ProductDetail view must also render both LumaPaymentMethodsBar and LumaCopyrightBar
      const detailElement = await ProductDetailRenderer({
        tenant: SAMPLE_TENANT,
        landing: enabledLanding,
        item: SAMPLE_ITEM,
        relatedItems: [],
      });
      const detailRender = render(detailElement);

      expect(
        detailRender.container.querySelector('[data-luma-copyright="true"]'),
        `ProductDetail of ${tpl.id} must render LumaCopyrightBar`
      ).not.toBeNull();
      expect(
        detailRender.container.querySelector('[data-luma-legal-bar="true"]'),
        `ProductDetail of ${tpl.id} must render LumaLegalBar`
      ).not.toBeNull();
      expect(
        detailRender.container.querySelector('[data-luma-payment-methods="true"]'),
        `ProductDetail of ${tpl.id} must render LumaPaymentMethodsBar when enabled`
      ).not.toBeNull();
      detailRender.unmount();
      cleanup();

      // 3. With showPaymentMethods = false: payment bar hides while copyright remains mandatory
      const disabledLanding = {
        ...enabledLanding,
        footerConfig: {
          showPaymentMethods: false,
          paymentMethods: allMethodIds,
        },
      };
      const disabledElement = await TemplateRenderer({
        tenant: SAMPLE_TENANT,
        landing: disabledLanding,
        categories: SAMPLE_CATEGORIES,
        isPreview: false,
      });
      const disabledRender = render(disabledElement);
      expect(
        disabledRender.container.querySelector('[data-luma-payment-methods="true"]')
      ).toBeNull();
      expect(
        disabledRender.container.querySelector('[data-luma-copyright="true"]')
      ).not.toBeNull();
      disabledRender.unmount();
      cleanup();
    }
  },
  15000
);

  it("preserves per-template custom parameters non-destructively when switching templates", () => {
    const step1 = validateAndSanitizeLandingPayload({
      templateId: "floral-catalog",
      themeConfig: {
        templateParams: {
          palette: "terracota",
          trustCardChip: "Envío con moño de seda",
          showPromoBand: false,
        },
      },
    });

    // User switches to editorial-clean and customizes heroContrast
    const step2 = validateAndSanitizeLandingPayload({
      ...step1,
      templateId: "editorial-clean",
      themeConfig: {
        ...step1.themeConfig,
        templateParams: {
          heroContrast: "strong",
        },
      },
    });

    expect(step2.templateId).toBe("editorial-clean");
    expect(resolveStoredTemplateParams("editorial-clean", step2.themeConfig).heroContrast).toBe(
      "strong"
    );

    // Floral settings remain intact inside templateParamsById!
    const restoredFloral = resolveStoredTemplateParams("floral-catalog", step2.themeConfig);
    expect(restoredFloral.palette).toBe("terracota");
    expect(restoredFloral.trustCardChip).toBe("Envío con moño de seda");
    expect(restoredFloral.showPromoBand).toBe(false);
  });

  it("supports raster formats (.png, .webp, .jpg, .jpeg) first and falls back to generic.png", () => {
    const nequi = COLOMBIAN_PAYMENT_METHODS.find((m) => m.id === "nequi")!;
    expect(nequi.iconPath).toBe("/images/payments/nequi.png");
    expect(nequi.iconCandidates.slice(0, 4)).toEqual([
      "/images/payments/nequi.png",
      "/images/payments/nequi.webp",
      "/images/payments/nequi.jpg",
      "/images/payments/nequi.jpeg",
    ]);

    const { getByAltText } = render(<PaymentMethodLogo method={nequi} />);
    const img = getByAltText("Nequi") as HTMLImageElement;

    expect(img.getAttribute("src")).toBe("/images/payments/nequi.png");
    fireEvent.error(img);
    expect(img.getAttribute("src")).toBe("/images/payments/nequi.webp");
    fireEvent.error(img);
    expect(img.getAttribute("src")).toBe("/images/payments/nequi.jpg");
    fireEvent.error(img);
    expect(img.getAttribute("src")).toBe("/images/payments/nequi.jpeg");
    fireEvent.error(img);
    expect(img.getAttribute("src")).toBe("/images/payments/nequi.svg");
    fireEvent.error(img);
    expect(img.getAttribute("src")).toBe(GENERIC_PAYMENT_ICON_PATH);
  });

  it("supports custom SuperAdmin payment methods with cloud logo priority in schema and footer", () => {
    const customMethod = buildPaymentMethodDefinition({
      id: "pse",
      label: "PSE",
      logoUrl: "https://cdn.example.com/pse-logo.webp",
      isSystem: false,
      isActive: true,
    });

    const sanitized = validateAndSanitizeLandingPayload({
      templateId: "editorial-clean",
      footerConfig: {
        showPaymentMethods: true,
        paymentMethods: ["nequi", "pse"],
        catalogSnapshot: [...COLOMBIAN_PAYMENT_METHODS, customMethod],
      },
    });

    expect(sanitized.footerConfig.paymentMethods).toEqual(["nequi", "pse"]);
    expect(sanitized.footerConfig.catalogSnapshot?.some((m) => m.id === "pse")).toBe(true);

    const { container, getByAltText } = render(
      <LumaPaymentMethodsBar footerConfig={sanitized.footerConfig} />
    );

    expect(container.querySelector('[data-payment-method="pse"]')).not.toBeNull();
    const pseImg = getByAltText("PSE") as HTMLImageElement;
    expect(pseImg.getAttribute("src")).toBe("https://cdn.example.com/pse-logo.webp");
  });

  it("opens Colombian legal documents modal personalized with the registered store name", async () => {
    const landing = {
      ...buildDefaultLandingPayload(SAMPLE_TENANT.name, "#0F3D24", "#F25C19"),
      templateId: "editorial-clean" as const,
    };

    const element = await TemplateRenderer({
      tenant: SAMPLE_TENANT,
      landing,
      categories: SAMPLE_CATEGORIES,
      isPreview: false,
    });
    const { container } = render(element);

    const privacyBtn = container.querySelector(
      '[data-luma-legal-trigger="privacy"]'
    ) as HTMLButtonElement;
    expect(privacyBtn).not.toBeNull();
    fireEvent.click(privacyBtn);

    const modal = container.querySelector('[data-luma-legal-modal="true"]');
    expect(modal).not.toBeNull();
    expect(modal?.textContent).toContain(SAMPLE_TENANT.name);
    expect(modal?.textContent).toContain("Ley 1581 de 2012");

    const termsTab = modal?.querySelector('[role="tab"]:nth-child(2)') as HTMLButtonElement;
    fireEvent.click(termsTab);
    expect(modal?.textContent).toContain("Ley 1480 de 2011");
    expect(modal?.textContent).toContain(SAMPLE_TENANT.name);
  });
});
