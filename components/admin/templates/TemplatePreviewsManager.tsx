"use client";

import React, { useState } from "react";
import { Image as ImageIcon, Loader2, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { LUMA_TEMPLATES } from "@/lib/templates/registry";
import { compressImageForUpload } from "@/lib/client-image";
import { uploadImageAction } from "@/app/actions/storage";
import { updateTemplatePreviewImageAction } from "@/app/actions/template-assets";

interface TemplatePreviewsManagerProps {
  initialPreviewImages: Record<string, string>;
}

export function TemplatePreviewsManager({
  initialPreviewImages,
}: TemplatePreviewsManagerProps) {
  const [previews, setPreviews] = useState<Record<string, string>>(initialPreviewImages);
  const [busyId, setBusyId] = useState<string | null>(null);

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
        maxWidth: 1400,
        quality: 0.85,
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
      <div>
        <h2 style={{ margin: 0, fontSize: "1.25rem", fontWeight: 700, color: "#0F172A" }}>
          Imágenes de Muestra de Plantillas
        </h2>
        <p style={{ margin: "4px 0 0", fontSize: "0.875rem", color: "#64748B" }}>
          Sube capturas reales para que los clientes vean cómo luce cada plantilla al elegirla en <strong>Mi Página</strong>, sin necesidad de abrir la vista previa interactiva.
        </p>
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
          return (
            <div
              key={tpl.id}
              style={{
                border: "1px solid #E2E8F0",
                borderRadius: 16,
                background: "#FFFFFF",
                padding: 16,
                display: "flex",
                flexDirection: "column",
                gap: 12,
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
              </div>

              <div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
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

              <div style={{ display: "flex", gap: 8, marginTop: "auto" }}>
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
            </div>
          );
        })}
      </div>
    </div>
  );
}
