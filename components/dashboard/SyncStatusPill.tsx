"use client";

import { Loader2 } from "lucide-react";

interface SyncStatusPillProps {
  pendingCount: number;
}

export function SyncStatusPill({ pendingCount }: SyncStatusPillProps) {
  if (pendingCount <= 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 7,
        minHeight: 36,
        padding: "0 12px",
        borderRadius: 999,
        border: "1px solid #cbd5e1",
        background: "#f8fafc",
        color: "#334155",
        fontSize: "0.78rem",
        fontWeight: 600,
        fontVariantNumeric: "tabular-nums",
        whiteSpace: "nowrap",
      }}
    >
      <Loader2
        size={14}
        style={{
          color: "#0f172a",
          animation: "spin 1s linear infinite",
        }}
      />
      <span>
        Guardando {pendingCount} {pendingCount === 1 ? "cambio" : "cambios"}...
      </span>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
