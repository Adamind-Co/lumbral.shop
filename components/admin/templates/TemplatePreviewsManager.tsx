"use client";

import React, { useState } from "react";
import { Eye, EyeOff, Image as ImageIcon, Loader2, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { LUMA_TEMPLATES } from "@/lib/templates/registry";
import { compressImageForUpload } from "@/lib/client-image";
import { uploadImageAction } from "@/app/actions/storage";
import {
  toggleTemplateEnabledAction,
  updateTemplatePreviewImageAction,
} from "@/app/actions/template-assets";

interface TemplatePreviewsManagerProps {
  initialPreviewImages: Record<string, string>;
  initialDisabledIds?: string[];
}

export function TemplatePreviewsManager({
  initialPreviewImages,
  initialDisabledIds = [],
}: TemplatePreviewsManagerProps) {
  const [previews, setPreviews] = useState<Record<string, string>>(initialPreviewImages);
  const [disabledIds, setDisabledIds] = useState<string[]>(initialDisabledIds);
  const [busyId, setBusyId] = useState<string | null>(null);

  const enabledCount = LUMA_TEMPLATES.filter((t) => !disabledIds.includes(t.id)).length;

  const handleToggleEnabled = async (templateId: string, currentlyEnabled: boolean) => {
    setBusyId(templateId);
    try {
      const nextEnabled = !currentlyEnabled;
      const res = await toggleTemplateEnabledAction(templateId, nextEnabled);
      if (res.success) {
        setDisabledIds((prev) =>
          nextEnabled ? prev.filter((id) => id !== templateId) : [...prev, templateId]
        );
        toast.success(res.message);
      } else {
        toast.error(res.message);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleUpload = async (
    templateId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const rawFile = e.target.files?.[0];
    e.target.value = "";
    if (!rawFile) return;

    setBusyId(templateId);
    try {
      const compressed = await compressImageForUpload(rawFile, {
        maxWidth: 2000,
        quality: 0.92,
      });
      const fd = new FormData();
      fd.append("file", compressed);

      const uploadRes = await uploadImageAction(fd, "template-previews");
      if (uploadRes.error || !uploadRes.publicUrl) {
        toast.error(uploadRes.error || "No se pudo subir la imagen");
        return;
      }

      const saveRes = await updateTemplatePreviewImageAction(
        templateId,
        uploadRes.publicUrl
      );
      if (saveRes.success) {
        setPreviews((prev) => ({ ...prev, [templateId]: uploadRes.publicUrl! }));
        toast.success(saveRes.message);
      } else {
        toast.error(saveRes.message);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleClear = async (templateId: string) => {
    setBusyId(templateId);
    try {
      const res = await updateTemplatePreviewImageAction(templateId, null);
      if (res.success) {
        setPreviews((prev) => {
          const next = { ...prev };
          delete next[templateId];
          return next;
        });
        toast.success(res.message);
      } else {
        toast.error(res.message);
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: "1.25rem", fontWeight: 700, color: "#0F172A" }}>
            Gestión de Plantillas
          </h2>
          <p style={{ margin: "4px 0 0", fontSize: "0.875rem", color: "#64748B" }}>
            Habilita o deshabilita plantillas disponibles para tus clientes y sube capturas reales para <strong>Mi Página</strong>.
          </p>
        </div>

        <span
          style={{
            fontSize: "0.8rem",
            fontWeight: 600,
            color: "#0F172A",
            background: "#F1F5F9",
            border: "1px solid #E2E8F0",
            padding: "6px 12px",
            borderRadius: 9999,
            whiteSpace: "nowrap",
          }}
        >
          {enabledCount} de {LUMA_TEMPLATES.length} habilitadas
        </span>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))",
          gap: 16,
        }}
      >
        {LUMA_TEMPLATES.map((tpl) => {
          const customUrl = previews[tpl.id];
          const isBusy = busyId === tpl.id;
          const isEnabled = !disabledIds.includes(tpl.id);
          const isLastEnabled = isEnabled && enabledCount <= 1;

          return (
            <div
              key={tpl.id}
              style={{
                border: isEnabled ? "1px solid #E2E8F0" : "1px dashed #CBD5E1",
                borderRadius: 16,
                background: isEnabled ? "#FFFFFF" : "#F8FAFC",
                padding: 16,
                display: "flex",
                flexDirection: "column",
                gap: 12,
                opacity: isEnabled ? 1 : 0.78,
                transition: "opacity 0.15s ease, border-color 0.15s ease",
              }}
            >
              <div
                style={{
                  aspectRatio: "16 / 10",
                  width: "100%",
                  borderRadius: 12,
                  overflow: "hidden",
                  background: "#F8FAFC",
                  border: "1px solid #E2E8F0",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  position: "relative",
                  filter: isEnabled ? "none" : "grayscale(0.55)",
                }}
              >
                {customUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={customUrl}
                    alt={tpl.name}
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  />
                ) : (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: 6,
                      color: "#64748B",
                      fontSize: 12.5,
                      padding: 12,
                      textAlign: "center",
                    }}
                  >
                    <ImageIcon size={24} />
                    <span>
                      Sin imagen cargada (usa <code>{tpl.previewImage}</code> o sube una aquí)
                    </span>
                  </div>
                )}

                <span
                  style={{
                    position: "absolute",
                    top: 10,
                    right: 10,
                    fontSize: 11,
                    fontWeight: 700,
                    padding: "3px 9px",
                    borderRadius: 9999,
                    background: isEnabled ? "#DCFCE7" : "#FEE2E2",
                    color: isEnabled ? "#166534" : "#991B1B",
                    border: isEnabled ? "1px solid #BBF7D0" : "1px solid #FECACA",
                  }}
                >
                  {isEnabled ? "Habilitada" : "Deshabilitada"}
                </span>
              </div>

              <div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <strong style={{ fontSize: "0.95rem", color: "#0F172A" }}>{tpl.name}</strong>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 600,
                      color: "#475569",
                      background: "#F1F5F9",
                      padding: "2px 8px",
                      borderRadius: 9999,
                    }}
                  >
                    {tpl.id}
                  </span>
                </div>
                <p style={{ margin: "4px 0 0", fontSize: "0.8rem", color: "#64748B" }}>
                  {tpl.tagline}
                </p>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: "auto" }}>
                <div style={{ display: "flex", gap: 8 }}>
                  <label
                    style={{
                      flex: 1,
                      minHeight: 38,
                      borderRadius: 10,
                      border: "1px dashed #2563EB",
                      background: "#EFF6FF",
                      color: "#1D4ED8",
                      fontWeight: 600,
                      fontSize: "0.82rem",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 6,
                      cursor: isBusy ? "wait" : "pointer",
                    }}
                  >
                    {isBusy ? <Loader2 size={15} /> : <Upload size={15} />}
                    <span>{customUrl ? "Reemplazar imagen" : "Subir imagen"}</span>
                    <input
                      type="file"
                      hidden
                      accept="image/*"
                      disabled={isBusy}
                      onChange={(e) => handleUpload(tpl.id, e)}
                    />
                  </label>

                  {customUrl && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleClear(tpl.id)}
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 10,
                        border: "1px solid #FECACA",
                        background: "#FEF2F2",
                        color: "#DC2626",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        cursor: "pointer",
                      }}
                      title="Quitar imagen personalizada"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  disabled={isBusy || isLastEnabled}
                  onClick={() => handleToggleEnabled(tpl.id, isEnabled)}
                  title={
                    isLastEnabled
                      ? "Debe quedar al menos una plantilla habilitada"
                      : isEnabled
                      ? "Deshabilitar plantilla para nuevos clientes y el editor"
                      : "Habilitar plantilla nuevamente"
                  }
                  style={{
                    minHeight: 36,
                    borderRadius: 10,
                    border: isEnabled ? "1px solid #E2E8F0" : "1px solid #BBF7D0",
                    background: isEnabled ? "#F8FAFC" : "#F0FDF4",
                    color: isLastEnabled ? "#94A3B8" : isEnabled ? "#475569" : "#15803D",
                    fontWeight: 600,
                    fontSize: "0.8rem",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    cursor: isBusy || isLastEnabled ? "not-allowed" : "pointer",
                  }}
                >
                  {isEnabled ? <EyeOff size={15} /> : <Eye size={15} />}
                  <span>{isEnabled ? "Deshabilitar plantilla" : "Habilitar plantilla"}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
