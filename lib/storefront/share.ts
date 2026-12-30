const MAX_NAME_LENGTH = 80;

/** Short share text, e.g. `Mira este producto: Baño con corte razas pequeñas` (never the description) */
export function buildProductShareText(productName: string): string {
  const name = productName.replace(/\s+/g, " ").trim();
  const shown = name.length > MAX_NAME_LENGTH ? `${name.slice(0, MAX_NAME_LENGTH - 1).trimEnd()}…` : name;
  return `Mira este producto: ${shown}`;
}
