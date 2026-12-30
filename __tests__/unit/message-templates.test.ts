import { describe, expect, it } from "vitest";
import { cleanValue, MAX_TEMPLATE_LENGTH, renderTemplate, templateError } from "@/lib/modules/messaging/template-engine";
import {
  DEFAULT_MESSAGE_TEMPLATES,
  MESSAGE_TEMPLATE_KEYS,
  parseMessageTemplates,
  renderAppointmentMessage,
  resolveVariable,
  sanitizeMessageTemplates,
  TEMPLATE_VARIABLES,
  buildTemplateValues,
  type AppointmentMessageData,
} from "@/lib/modules/scheduling/domain/message-templates";

const data: AppointmentMessageData = {
  storeName: "Puerto Peludos",
  storeAddress: "Calle 10 # 5-20",
  timeZone: "America/Bogota",
  customerName: "Laura Gómez",
  subjectName: "Toby",
  services: ["Baño"],
  startsAt: new Date("2026-12-23T14:00:00Z"),
  isPending: false,
  manageUrl: "https://x.co/tienda/cita/a_b_c",
};
const render = (text: string, over: Partial<AppointmentMessageData> = {}) =>
  renderAppointmentMessage("CONFIRMED", { CONFIRMED: text }, { ...data, ...over });

describe("rendering", () => {
  it("fills in the store owner's text, including the English names", () => {
    expect(render("Hola {{cliente.name}} somos {{store.name}}, la cita para {{ dog.name }} está pendiente")).toBe(
      "Hola Laura somos Puerto Peludos, la cita para Toby está pendiente"
    );
  });
  it("drops a line whose only data is missing and keeps the rest", () => {
    expect(render("Hola\nDirección: {{tienda.direccion}}\nChao", { storeAddress: null })).toBe("Hola\nChao");
    expect(render("{{cliente.nombre}}, estamos en {{tienda.direccion}}", { storeAddress: null })).toBe("Laura, estamos en");
  });
  it("falls back to the default text when the result would be empty", () => {
    expect(render("{{tienda.direccion}}", { storeAddress: null })).toContain("está confirmada");
  });
  it("keeps the cancel link intact", () => {
    expect(render("{{cita.cancelacion}}")).toBe("cancélala aquí: https://x.co/tienda/cita/a_b_c");
  });
  it("has valid defaults and a value entry for every variable", () => {
    for (const key of MESSAGE_TEMPLATE_KEYS) {
      expect(templateError(DEFAULT_MESSAGE_TEMPLATES[key], resolveVariable)).toBeNull();
      expect(renderAppointmentMessage(key, {}, data)).not.toMatch(/\{\{|\}\}|undefined|null/);
    }
    const values = buildTemplateValues(data);
    for (const v of TEMPLATE_VARIABLES) expect(values.has(v.key)).toBe(true);
  });
});

describe("safety", () => {
  it.each(["cliente.telefono", "tenant.id", "constructor", "__proto__", "cliente.__proto__", "settings.digestPhone", "7*7"])(
    "rejects {{%s}} and never renders data for it",
    (name) => {
      expect(templateError(`{{${name}}}`, resolveVariable)).toContain("no existe");
      expect(render(`Hola {{cliente.nombre}} [{{${name}}}]`)).toBe("Hola Laura []");
    }
  );
  it("does not evaluate templates or replacement patterns inside values", () => {
    const values = new Map([["cliente.nombre", "{{tienda.nombre}} $& $1"], ["tienda.nombre", "SECRET"]]);
    expect(renderTemplate("Hola {{cliente.nombre}}", values, resolveVariable)).toBe("Hola {{tienda.nombre}} $& $1");
  });
  it("cleans names typed by customers", () => {
    expect(cleanValue("Ana\n\n*URGENTE*\u202E  x")).toBe("Ana URGENTE x");
    expect(cleanValue("a".repeat(500))).toHaveLength(120);
    expect(cleanValue("  ")).toBeNull();
  });
  it("rejects broken braces and long texts", () => {
    expect(templateError("Hola {{cliente.nombre", resolveVariable)).toContain("llaves");
    expect(templateError("a".repeat(MAX_TEMPLATE_LENGTH + 1), resolveVariable)).toContain("caracteres");
  });
});

describe("storage", () => {
  it("stores only customized, known messages", () => {
    expect(
      sanitizeMessageTemplates({ CONFIRMED: " Listo {{cliente.nombre}} ", REMINDER: DEFAULT_MESSAGE_TEMPLATES.REMINDER, CANCELLED: "  ", OTHER: "x" })
    ).toEqual({ ok: true, templates: { CONFIRMED: "Listo {{cliente.nombre}}" } });
    expect(sanitizeMessageTemplates({ CONFIRMED: "{{tenant.id}}" }).ok).toBe(false);
  });
  it("tolerates unexpected stored values", () => {
    expect(parseMessageTemplates(null)).toEqual({});
    expect(parseMessageTemplates([1])).toEqual({});
    expect(parseMessageTemplates({ CONFIRMED: 5 })).toEqual({});
  });
});
