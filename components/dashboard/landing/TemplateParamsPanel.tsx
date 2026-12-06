"use client";

import React from "react";
import { Check } from "lucide-react";
import {
  isParamFieldVisible,
  type TemplateParamField,
  type TemplateParamSection,
} from "@/lib/templates/registry";
import type { TemplateParamValue } from "@/lib/types/landing";
import styles from "./MobileLandingEditor.module.css";

interface TemplateSectionFieldsProps {
  schema: TemplateParamField[];
  section?: TemplateParamSection;
  values: Record<string, TemplateParamValue>;
  onChange: (key: string, value: TemplateParamValue) => void;
}

/**
 * Renderiza únicamente los parámetros visibles de la plantilla activa pertenecientes
 * a una sección semántica específica (`appearance`, `header`, `hero`, `catalog`, `product`, `footer`),
 * respetando dependencias condicionales (`dependsOn`) y muestras de color (`swatches`).
 */
export function TemplateSectionFields({
  schema,
  section,
  values,
  onChange,
}: TemplateSectionFieldsProps) {
  const visibleFields = schema.filter(
    (field) =>
      (section ? field.section === section : true) &&
      isParamFieldVisible(field, values)
  );

  if (visibleFields.length === 0) return null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {visibleFields.map((field) => {
        const current = values[field.key] ?? field.defaultValue;

        if (field.type === "boolean") {
          const enabled = Boolean(current);
          return (
            <div key={field.key} className={styles.switchRow}>
              <div style={{ minWidth: 0 }}>
                <div className={styles.switchTitle}>{field.label}</div>
                {field.hint && <div className={styles.switchHint}>{field.hint}</div>}
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={enabled}
                aria-label={field.label}
                onClick={() => onChange(field.key, !enabled)}
                className={`${styles.switchBtn} ${
                  enabled ? styles["switchBtn--active"] : ""
                }`}
              >
                <span className={styles.switchThumb} />
              </button>
            </div>
          );
        }

        if (field.type === "select" && field.options) {
          const hasSwatches = field.options.some((opt) => Boolean(opt.swatches));

          if (hasSwatches) {
            return (
              <div key={field.key} className={styles.fieldGroup}>
                <label className={styles.label}>{field.label}</label>
                {field.hint && (
                  <p className={styles.panelHint} style={{ margin: "0 0 6px" }}>
                    {field.hint}
                  </p>
                )}
                <div className={styles.paletteGrid}>
                  {field.options.map((opt) => {
                    const active = current === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => onChange(field.key, opt.value)}
                        className={`${styles.paletteCard} ${
                          active ? styles["paletteCard--active"] : ""
                        }`}
                      >
                        <div className={styles.paletteSwatches}>
                          {(opt.swatches ?? ["#F8FAFC", "#E2E8F0", "#0F172A"]).map(
                            (hex, idx) => (
                              <span
                                key={idx}
                                className={styles.paletteSwatchDot}
                                style={{ background: hex }}
                              />
                            )
                          )}
                        </div>
                        <div className={styles.paletteCardLabelRow}>
                          <span>{opt.label}</span>
                          {active && <Check size={14} />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          }

          const colCount = Math.min(4, Math.max(2, field.options.length));
          return (
            <div key={field.key} className={styles.fieldGroup}>
              <label className={styles.label}>{field.label}</label>
              {field.hint && (
                <p className={styles.panelHint} style={{ margin: "0 0 6px" }}>
                  {field.hint}
                </p>
              )}
              <div
                className={styles.segmented}
                style={{ gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))` }}
              >
                {field.options.map((opt) => {
                  const active = current === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      className={`${styles.segBtn} ${
                        active ? styles["segBtn--active"] : ""
                      }`}
                      onClick={() => onChange(field.key, opt.value)}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        }

        return (
          <div key={field.key} className={styles.fieldGroup}>
            <label className={styles.label} htmlFor={`tpl-param-${field.key}`}>
              {field.label}
            </label>
            {field.hint && (
              <p className={styles.panelHint} style={{ margin: "0 0 4px" }}>
                {field.hint}
              </p>
            )}
            <input
              id={`tpl-param-${field.key}`}
              type="text"
              maxLength={field.maxLength ?? 120}
              className={styles.input}
              value={String(current ?? "")}
              onChange={(e) => onChange(field.key, e.target.value)}
            />
          </div>
        );
      })}
    </div>
  );
}
