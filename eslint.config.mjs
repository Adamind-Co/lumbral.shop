import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const TEMPLATE_IDS = [
  "editorial-clean",
  "boutique-minimal",
  "local-warm",
  "catalog-express",
  "urban-catalog",
  "floral-catalog",
];

const templateIsolationConfigs = TEMPLATE_IDS.map((id) => {
  const otherTemplates = TEMPLATE_IDS.filter((other) => other !== id);
  return {
    files: [`luma_templates/${id}/**/*.ts`, `luma_templates/${id}/**/*.tsx`],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            ...otherTemplates.map((other) => ({
              group: [`**/${other}/**`, `../${other}/**`, `@/luma_templates/${other}/**`],
              message: `Las plantillas deben estar aisladas: "${id}" no puede importar de "${other}".`,
            })),
            {
              group: [
                "@/components/dashboard/**",
                "@/components/admin/**",
                "**/PublicMenuClient*",
              ],
              message:
                "Las plantillas solo pueden importar de shared/, contracts y @/lib/storefront/core.",
            },
          ],
        },
      ],
    },
  };
});

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/set-state-in-effect": "warn",
      "react/no-unescaped-entities": "warn",
      "@typescript-eslint/no-unused-vars": "warn",
    },
  },
  ...templateIsolationConfigs,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "generated/**",
    "supabase/**",
    ".agents/**",
  ]),
]);

export default eslintConfig;
