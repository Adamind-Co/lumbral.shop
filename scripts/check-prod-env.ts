import { validateProductionEnv } from "../lib/config/env-check";

const isStrict = process.argv.includes("--strict");
const result = validateProductionEnv(process.env);

console.log("=== Lumbral Production Env Check ===");
if (result.errors.length === 0 && result.warnings.length === 0) {
  console.log("[OK] Todas las variables requeridas y recomendadas están configuradas.");
  process.exit(0);
}

for (const err of result.errors) {
  console.error(`[ERROR] ${err}`);
}

for (const warn of result.warnings) {
  console.warn(`[WARN] ${warn}`);
}

console.log(
  `Resumen: ${result.errors.length} error(es), ${result.warnings.length} advertencia(s).`
);

if (isStrict && !result.ok) {
  process.exit(1);
}
