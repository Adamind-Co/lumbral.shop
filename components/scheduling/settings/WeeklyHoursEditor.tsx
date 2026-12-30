"use client";

import React from "react";
import { Plus, X } from "lucide-react";
import type { WeeklyWindow } from "@/lib/modules/scheduling/domain/scheduling.types";
import ui from "../scheduling.module.css";
import styles from "./settings.module.css";

const DAYS = [
  { day: 1, label: "Lunes" },
  { day: 2, label: "Martes" },
  { day: 3, label: "Miércoles" },
  { day: 4, label: "Jueves" },
  { day: 5, label: "Viernes" },
  { day: 6, label: "Sábado" },
  { day: 0, label: "Domingo" },
];

/** Weekly opening hours: each day can be closed or have one or more ranges. */
export function WeeklyHoursEditor({
  value,
  onChange,
}: {
  value: WeeklyWindow[];
  onChange: (next: WeeklyWindow[]) => void;
}) {
  const update = (index: number, patch: Partial<WeeklyWindow>) =>
    onChange(value.map((w, i) => (i === index ? { ...w, ...patch } : w)));

  return (
    <div className={styles.hoursTable}>
      {DAYS.map(({ day, label }) => {
        const entries = value.map((w, i) => ({ w, i })).filter(({ w }) => w.dayOfWeek === day);
        const open = entries.length > 0;
        return (
          <div key={day} className={styles.hoursRow}>
            <label className={styles.hoursDay}>
              <input
                type="checkbox"
                checked={open}
                onChange={(e) =>
                  onChange(
                    e.target.checked
                      ? [...value, { dayOfWeek: day, startTime: "08:00", endTime: "18:00" }]
                      : value.filter((w) => w.dayOfWeek !== day)
                  )
                }
              />
              <span>{label}</span>
            </label>
            <div className={styles.hoursRanges}>
              {!open && <span className={ui.muted}>Cerrado</span>}
              {entries.map(({ w, i }, n) => (
                <div key={i} className={styles.hoursRange}>
                  <input
                    className={ui.input}
                    type="time"
                    step={900}
                    value={w.startTime}
                    aria-label={`${label}: abre`}
                    onChange={(e) => update(i, { startTime: e.target.value })}
                  />
                  <span className={ui.muted} aria-hidden="true">
                    –
                  </span>
                  <input
                    className={ui.input}
                    type="time"
                    step={900}
                    value={w.endTime}
                    aria-label={`${label}: cierra`}
                    onChange={(e) => update(i, { endTime: e.target.value })}
                  />
                  {n > 0 ? (
                    <button
                      type="button"
                      className={ui.iconBtnGhost}
                      aria-label={`Quitar franja del ${label.toLowerCase()}`}
                      onClick={() => onChange(value.filter((_, k) => k !== i))}
                    >
                      <X size={15} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={ui.iconBtnGhost}
                      aria-label={`Agregar otra franja el ${label.toLowerCase()}`}
                      title="Agregar franja (ej. después del almuerzo)"
                      onClick={() => onChange([...value, { dayOfWeek: day, startTime: "14:00", endTime: "18:00" }])}
                    >
                      <Plus size={15} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
