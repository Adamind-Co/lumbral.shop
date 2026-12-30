/**
 * Niche-specific fields for what a service is performed on. Each store uses the
 * profile that matches its business category; data lives in CustomerSubject.attributesJson.
 */

export type SubjectFieldType = "text" | "select" | "number" | "date" | "textarea";

export interface SubjectField {
  key: string;
  label: string;
  type: SubjectFieldType;
  options?: { value: string; label: string }[];
  placeholder?: string;
  maxLength?: number;
  min?: number;
  max?: number;
}

export interface SubjectProfile {
  kind: string;
  /** Singular / plural labels for the UI ("Mascota" / "Mascotas") */
  label: string;
  pluralLabel: string;
  fields: SubjectField[];
}

export const PET_PROFILE: SubjectProfile = {
  kind: "PET",
  label: "Mascota",
  pluralLabel: "Mascotas",
  fields: [
    {
      key: "species",
      label: "Especie",
      type: "select",
      options: [
        { value: "DOG", label: "Perro" },
        { value: "CAT", label: "Gato" },
        { value: "OTHER", label: "Otra" },
      ],
    },
    { key: "breed", label: "Raza", type: "text", maxLength: 60, placeholder: "Ej. Schnauzer" },
    {
      key: "size",
      label: "Tamaño",
      type: "select",
      options: [
        { value: "XS", label: "Mini" },
        { value: "S", label: "Pequeño" },
        { value: "M", label: "Mediano" },
        { value: "L", label: "Grande" },
        { value: "XL", label: "Gigante" },
      ],
    },
    {
      key: "sex",
      label: "Sexo",
      type: "select",
      options: [
        { value: "M", label: "Macho" },
        { value: "F", label: "Hembra" },
      ],
    },
    { key: "weightKg", label: "Peso (kg)", type: "number", min: 0, max: 150 },
    { key: "birthDate", label: "Nacimiento", type: "date" },
    { key: "nextVaccineDate", label: "Próxima vacuna", type: "date" },
    { key: "nextDewormingDate", label: "Próxima desparasitación", type: "date" },
    { key: "coat", label: "Pelaje", type: "text", maxLength: 60, placeholder: "Ej. Largo, rizado" },
    { key: "allergies", label: "Alergias o cuidados", type: "textarea", maxLength: 300 },
    { key: "behavior", label: "Comportamiento", type: "textarea", maxLength: 300, placeholder: "Ej. Nervioso con el secador" },
  ],
};

/** Stores whose customers are the subject themselves (barbershop, spa) use no subject profile. */
const PROFILES_BY_CATEGORY: Record<string, SubjectProfile | null> = {
  PET: PET_PROFILE,
  PETS: PET_PROFILE,
  PET_SHOP: PET_PROFILE,
  VETERINARY: PET_PROFILE,
};

export function subjectProfileFor(businessCategory: string | null | undefined): SubjectProfile | null {
  if (!businessCategory) return null;
  const key = businessCategory.trim().toUpperCase();
  if (key in PROFILES_BY_CATEGORY) return PROFILES_BY_CATEGORY[key];
  return key.includes("PET") || key.includes("MASCOT") || key.includes("VET") ? PET_PROFILE : null;
}

/** Date fields the follow-up panel warns about. */
const CARE_DATE_KEYS = ["nextVaccineDate", "nextDewormingDate"];

export function careDates(kind: string, attributes: unknown): { label: string; date: string }[] {
  const profile = subjectProfileByKind(kind);
  if (!profile || !attributes || typeof attributes !== "object") return [];
  return profile.fields
    .filter((f) => CARE_DATE_KEYS.includes(f.key))
    .map((f) => ({ label: f.label, date: String((attributes as Record<string, unknown>)[f.key] ?? "") }))
    .filter((c) => /^\d{4}-\d{2}-\d{2}$/.test(c.date));
}

export function subjectProfileByKind(kind: string): SubjectProfile | null {
  return kind === PET_PROFILE.kind ? PET_PROFILE : null;
}

/** Keeps only known fields, trims text and coerces numbers; unknown keys are dropped. */
export function sanitizeSubjectAttributes(
  profile: SubjectProfile | null,
  raw: unknown
): Record<string, string | number> {
  if (!profile || !raw || typeof raw !== "object") return {};
  const input = raw as Record<string, unknown>;
  const out: Record<string, string | number> = {};
  for (const field of profile.fields) {
    const value = input[field.key];
    if (value === undefined || value === null || value === "") continue;
    if (field.type === "number") {
      const n = Number(value);
      if (!Number.isFinite(n)) continue;
      if (field.min !== undefined && n < field.min) continue;
      if (field.max !== undefined && n > field.max) continue;
      out[field.key] = Math.round(n * 100) / 100;
    } else if (field.type === "select") {
      const v = String(value);
      if (field.options?.some((o) => o.value === v)) out[field.key] = v;
    } else if (field.type === "date") {
      const v = String(value);
      if (/^\d{4}-\d{2}-\d{2}$/.test(v)) out[field.key] = v;
    } else {
      const v = String(value).trim().slice(0, field.maxLength ?? 200);
      if (v) out[field.key] = v;
    }
  }
  return out;
}

/** Short human summary, e.g. "Perro · Schnauzer · Mediano". */
export function describeSubject(profile: SubjectProfile | null, attributes: unknown): string {
  if (!profile || !attributes || typeof attributes !== "object") return "";
  const attrs = attributes as Record<string, unknown>;
  const parts: string[] = [];
  for (const key of ["species", "breed", "size"]) {
    const field = profile.fields.find((f) => f.key === key);
    const value = attrs[key];
    if (!field || value === undefined || value === null || value === "") continue;
    const label = field.options?.find((o) => o.value === value)?.label ?? String(value);
    parts.push(label);
  }
  return parts.join(" · ");
}
