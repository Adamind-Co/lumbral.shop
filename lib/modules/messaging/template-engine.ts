/**
 * Logic-less text templates: `{{variable}}` is replaced by a value from a flat map.
 *
 * Safe by construction, so store owners can write their own messages:
 * - A template never sees a database row or an object, only the strings the
 *   caller put in the map. There are no paths, loops, helpers or expressions.
 * - Unknown names are never evaluated: they are rejected on save and render empty.
 * - One pass only: a value that contains "{{...}}" is sent as plain text.
 */

export const MAX_TEMPLATE_LENGTH = 1000;
const MAX_VALUE_LENGTH = 120;
const TAG_SOURCE = "\\{\\{([^{}\\n]{1,60})\\}\\}";

export type TemplateValues = ReadonlyMap<string, string | null>;
/** Maps what the person typed to a known variable name, or null when it does not exist. */
export type VariableResolver = (name: string) => string | null;

const normalizeName = (raw: string) => raw.trim().toLowerCase();

export interface TemplateIssues {
  unknown: string[];
  /** Braces that do not form a complete `{{variable}}` */
  malformed: boolean;
  tooLong: boolean;
}

export function inspectTemplate(template: string, resolve: VariableResolver): TemplateIssues {
  const unknown = new Set<string>();
  const rest = template.replace(new RegExp(TAG_SOURCE, "g"), (_tag, raw: string) => {
    if (!resolve(normalizeName(raw))) unknown.add(raw.trim());
    return "";
  });
  return {
    unknown: [...unknown],
    malformed: rest.includes("{{") || rest.includes("}}"),
    tooLong: template.length > MAX_TEMPLATE_LENGTH,
  };
}

/** First problem as a message for the store owner, or null when the template is valid. */
export function templateError(template: string, resolve: VariableResolver): string | null {
  const issues = inspectTemplate(template, resolve);
  if (issues.tooLong) return `El mensaje no puede pasar de ${MAX_TEMPLATE_LENGTH} caracteres`;
  if (issues.unknown.length) return `Este dato no existe: {{${issues.unknown[0]}}}`;
  if (issues.malformed) return "Hay llaves sin cerrar. Los datos se escriben así: {{cliente.nombre}}";
  return null;
}

/**
 * Renders the template. When every variable of a line has no value (a store
 * without address, for example) the whole line is dropped, so no "Dirección: "
 * is left hanging.
 */
export function renderTemplate(template: string, values: TemplateValues, resolve: VariableResolver): string {
  const lines: string[] = [];
  for (const line of template.replace(/\r\n?/g, "\n").split("\n")) {
    let tags = 0;
    let missing = 0;
    const rendered = line.replace(new RegExp(TAG_SOURCE, "g"), (_tag, raw: string) => {
      tags += 1;
      const key = resolve(normalizeName(raw));
      const value = key ? values.get(key) : null;
      if (!value) missing += 1;
      return value ?? "";
    });
    if (tags > 0 && missing === tags) continue;
    lines.push(missing > 0 ? rendered.replace(/ {2,}/g, " ").trimEnd() : rendered);
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * Cleans text typed by customers (names come from the public booking form) so it
 * cannot add lines, hide characters or break the WhatsApp formatting of the message.
 */
export function cleanValue(value: string | null | undefined): string | null {
  const text = (value ?? "")
    .replace(/[\p{Cc}\p{Zl}\p{Zp}\s]+/gu, " ")
    .replace(/[\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, "")
    .replace(/[*_~`]/g, "")
    .trim();
  return text ? Array.from(text).slice(0, MAX_VALUE_LENGTH).join("") : null;
}
