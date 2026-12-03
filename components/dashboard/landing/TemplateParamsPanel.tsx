"use client";

import React from "react";
import type { TemplateParamField } from "@/lib/templates/registry";
import type { TemplateParamValue } from "@/lib/types/landing";
import styles from "./MobileLandingEditor.module.css";

interface TemplateParamsPanelProps {
  templateName: string;
  schema: TemplateParamField[];
  values: Record<string, TemplateParamValue>;
  onChange: (key: string, value: TemplateParamValue) => void;
}

/**
 * Renderiza dinámicamente los parámetros exclusivos de la plantilla activa.
 * Evita controles huérfanos cuando el usuario cambia entre diseños.
 */
export function TemplateParamsPanel({
  templateName,
  schema,
  values,
  onChange,
}: TemplateParamsPanelProps) {
  if (schema.length === 0) return null;

  return (
    <div className={styles.panel}>
      <div>
        <h2 className={styles.panelTitle}>Ajustes de {templateName}</h2>
        <p className={styles.panelHint}>
          Parámetros propios de esta plantilla para personalizar su presentación.
        </p>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {schema.map((field) => {
          const current = values[field.key] ?? field.defaultValue;

          if (field.type === "boolean") {
            const enabled = Boolean(current);
            return (
              <div
                key={field.key}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  padding: "10px 12px",
                  borderRadius: 12,
                  border: "1px solid #E5DDD0",
                  background: "#FFFFFF",
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: "0.875rem", fontWeight: 700, color: "#111512" }}>
                    {field.label}
                  </div>
                  {field.hint && (
                    <div style={{ fontSize: "0.75rem", color: "#5F6B64", marginTop: 2 }}>
                      {field.hint}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label={field.label}
                  onClick={() => onChange(field.key, !enabled)}
                  style={{
                    flexShrink: 0,
                    width: 44,
                    height: 24,
                    borderRadius: 9999,
                    border: "none",
                    padding: 2,
                    cursor: "pointer",
                    background: enabled ? "#0F3D24" : "#CBD5E1",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: enabled ? "flex-end" : "flex-start",
                    transition: "background 0.15s ease",
                  }}
                >
                  <span
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: "50%",
                      background: "#FFFFFF",
                      boxShadow: "0 1px 3px rgba(0,0,0,0.2)",
                    }}
                  />
                </button>
              </div>
            );
          }

          if (field.type === "select" && field.options) {
            return (
              <div key={field.key} className={styles.fieldGroup}>
                <label className={styles.label}>{field.label}</label>
                {field.hint && (
                  <p className={styles.panelHint} style={{ margin: "0 0 6px" }}>
                    {field.hint}
                  </p>
                )}
                <div className={styles.segmented}>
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
    </div>
  );
}
