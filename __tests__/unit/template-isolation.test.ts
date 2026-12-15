import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const TEMPLATES_DIR = path.join(ROOT, "luma_templates");
const TEMPLATE_IDS = [
  "editorial-clean",
  "boutique-minimal",
  "local-warm",
  "catalog-express",
  "urban-catalog",
  "floral-catalog",
];

function walkFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

describe("Template Isolation Architecture Rules", () => {
  it("enforces CSS Modules only and forbids :global, body, html, and bare * selectors", () => {
    const allFiles = walkFiles(TEMPLATES_DIR);
    const cssFiles = allFiles.filter((f) => f.endsWith(".css"));

    expect(cssFiles.length).toBeGreaterThan(0);

    for (const file of cssFiles) {
      expect(file.endsWith(".module.css")).toBe(true);
      const content = fs.readFileSync(file, "utf8");
      expect(content).not.toMatch(/:global\b/);
      expect(content).not.toMatch(/^\s*(body|html)\s*[{,]/m);
      expect(content).not.toMatch(/^\s*\*\s*\{/m);
    }
  });

  it("enforces @layer template and layout/style containment on template root stylesheets", () => {
    const rootCssFiles = [
      path.join(TEMPLATES_DIR, "editorial-clean/components/EditorialCleanTemplate.module.css"),
      path.join(TEMPLATES_DIR, "boutique-minimal/components/BoutiqueMinimalTemplate.module.css"),
      path.join(TEMPLATES_DIR, "local-warm/components/LocalWarmTemplate.module.css"),
      path.join(TEMPLATES_DIR, "urban-catalog/components/UrbanCatalogTemplate.module.css"),
      path.join(TEMPLATES_DIR, "floral-catalog/components/FloralCatalogTemplate.module.css"),
    ];

    for (const file of rootCssFiles) {
      const content = fs.readFileSync(file, "utf8");
      expect(content).toContain("@layer template");
      expect(content).toContain("contain: style");
    }
  });

  it("prevents cross-template imports between template folders", () => {
    for (const id of TEMPLATE_IDS) {
      const others = TEMPLATE_IDS.filter((other) => other !== id);
      const files = walkFiles(path.join(TEMPLATES_DIR, id)).filter(
        (f) => f.endsWith(".ts") || f.endsWith(".tsx")
      );

      for (const file of files) {
        const content = fs.readFileSync(file, "utf8");
        for (const other of others) {
          expect(content).not.toContain(`/${other}/`);
          expect(content).not.toContain(`'${other}'`);
        }
        expect(content).not.toContain("components/dashboard");
        expect(content).not.toContain("PublicMenuClient");
      }
    }
  });
});
