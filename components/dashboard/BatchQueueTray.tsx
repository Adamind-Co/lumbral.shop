"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Loader2,
  X,
} from "lucide-react";
import type { BatchActivityEntry } from "@/lib/client/optimistic-queue";
import styles from "./BatchQueueTray.module.css";

interface BatchQueueTrayProps {
  activities: BatchActivityEntry[];
  onFlushNow?: () => void;
  onDismiss?: () => void;
}

export function BatchQueueTray({
  activities,
  onFlushNow,
  onDismiss,
}: BatchQueueTrayProps) {
  const [collapsed, setCollapsed] = useState(false);

  if (activities.length === 0) return null;

  const queuedCount = activities.filter((a) => a.status === "queued").length;
  const savingCount = activities.filter((a) => a.status === "saving").length;
  const errorCount = activities.filter((a) => a.status === "error").length;
  const doneCount = activities.filter((a) => a.status === "done").length;

  let headerTitle = `${doneCount} ${doneCount === 1 ? "cambio guardado" : "cambios guardados"}`;
  if (savingCount > 0) {
    headerTitle = `Guardando ${savingCount + queuedCount} ${
      savingCount + queuedCount === 1 ? "cambio" : "cambios"
    }...`;
  } else if (queuedCount > 0) {
    headerTitle = `${queuedCount} ${queuedCount === 1 ? "cambio en cola" : "cambios en cola"}...`;
  } else if (errorCount > 0) {
    headerTitle = `${errorCount} ${
      errorCount === 1 ? "error al guardar" : "errores al guardar"
    }`;
  }

  return (
    <aside className={styles.tray} role="status" aria-live="polite" aria-label="Cola de cambios">
      <div className={styles.header}>
        <div className={styles.headerTitleGroup}>
          {savingCount > 0 ? (
            <Loader2 size={15} className={styles.spin} />
          ) : queuedCount > 0 ? (
            <Clock size={15} color="#cbd5e1" />
          ) : errorCount > 0 ? (
            <AlertCircle size={15} color="#fca5a5" />
          ) : (
            <CheckCircle2 size={15} color="#86efac" />
          )}
          <span className={styles.headerTitle}>{headerTitle}</span>
        </div>

        <div className={styles.headerControls}>
          {queuedCount > 0 && savingCount === 0 && onFlushNow && (
            <button type="button" className={styles.flushBtn} onClick={onFlushNow}>
              Guardar ahora
            </button>
          )}
          <button
            type="button"
            className={styles.iconBtn}
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={collapsed ? "Expandir cola de cambios" : "Minimizar cola de cambios"}
            aria-expanded={!collapsed}
          >
            {collapsed ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
          {queuedCount === 0 && savingCount === 0 && onDismiss && (
            <button
              type="button"
              className={styles.iconBtn}
              onClick={onDismiss}
              aria-label="Cerrar resumen de cambios"
            >
              <X size={15} />
            </button>
          )}
        </div>
      </div>

      {!collapsed && (
        <div className={styles.list}>
          {activities.map((entry) => (
            <div key={entry.id} className={styles.row}>
              <div className={styles.rowText}>
                <div className={styles.rowLabel}>{entry.label}</div>
                <div
                  className={`${styles.rowSub} ${
                    entry.status === "error" ? styles.rowSubError : ""
                  }`}
                >
                  {entry.status === "queued"
                    ? "En cola para guardar"
                    : entry.status === "saving"
                    ? "Guardando en el servidor..."
                    : entry.status === "done"
                    ? "Guardado"
                    : entry.error || "No se pudo guardar"}
                </div>
              </div>
              <span className={styles.statusIcon} aria-hidden="true">
                {entry.status === "queued" && <Clock size={15} color="#64748b" />}
                {entry.status === "saving" && (
                  <Loader2 size={15} color="#0f172a" className={styles.spin} />
                )}
                {entry.status === "done" && <CheckCircle2 size={16} color="#16a34a" />}
                {entry.status === "error" && <AlertCircle size={16} color="#dc2626" />}
              </span>
            </div>
          ))}
        </div>
      )}
    </aside>
  );
}
