"use client";

import React, { useState } from "react";
import {
  Check,
  CreditCard,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { FloatingInput } from "@/components/ui/FloatingField";
import { ConfirmationModal } from "@/components/ui/ConfirmationModal";
import { compressImageForUpload } from "@/lib/client-image";
import { uploadImageAction } from "@/app/actions/storage";
import {
  createPaymentMethodAction,
  deletePaymentMethodAction,
  updatePaymentMethodAction,
} from "@/app/actions/payment-methods";
import { PaymentMethodLogo } from "@/luma_templates/shared/PaymentMethodLogo";
import type { PaymentMethodDefinition } from "@/lib/types/landing";

interface PaymentMethodsManagerProps {
  initialMethods: PaymentMethodDefinition[];
}

function slugifyId(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);
}

export function PaymentMethodsManager({
  initialMethods,
}: PaymentMethodsManagerProps) {
  const [methods, setMethods] = useState<PaymentMethodDefinition[]>(initialMethods);
  const [newLabel, setNewLabel] = useState("");
  const [newId, setNewId] = useState("");
  const [idTouched, setIdTouched] = useState(false);
  const [newLogoUrl, setNewLogoUrl] = useState<string | null>(null);
  const [isUploadingNew, setIsUploadingNew] = useState(false);
  const [isCreating, setIsCreating] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<PaymentMethodDefinition | null>(null);

  const activeCount = methods.filter((m) => m.isActive !== false).length;

  const handleNewLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    e.target.value = "";
    if (!rawFile) return;

    setIsUploadingNew(true);
    try {
      const compressed = await compressImageForUpload(rawFile, {
        maxWidth: 1000,
        quality: 0.92,
      });
      const fd = new FormData();
      fd.append("file", compressed);

      const uploadRes = await uploadImageAction(fd, "payment-methods");
      if (uploadRes.error || !uploadRes.publicUrl) {
        toast.error(uploadRes.error || "No se pudo subir el logo");
        return;
      }

      setNewLogoUrl(uploadRes.publicUrl);
      toast.success("Logo cargado");
    } finally {
      setIsUploadingNew(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim()) {
      toast.error("Ingresa el nombre del medio de pago");
      return;
    }

    setIsCreating(true);
    try {
      const res = await createPaymentMethodAction({
        id: (idTouched ? newId : slugifyId(newLabel)) || undefined,
        label: newLabel.trim(),
        logoUrl: newLogoUrl,
      });

      if (res.success && res.method) {
        setMethods((prev) => [...prev, res.method!]);
        setNewLabel("");
        setNewId("");
        setIdTouched(false);
        setNewLogoUrl(null);
        toast.success(res.message);
      } else {
        toast.error(res.message);
      }
    } finally {
      setIsCreating(false);
    }
  };

  const handleUploadMethodLogo = async (
    id: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const rawFile = e.target.files?.[0];
    e.target.value = "";
    if (!rawFile) return;

    setBusyId(id);
    try {
      const compressed = await compressImageForUpload(rawFile, {
        maxWidth: 1000,
        quality: 0.92,
      });
      const fd = new FormData();
      fd.append("file", compressed);

      const uploadRes = await uploadImageAction(fd, "payment-methods");
      if (uploadRes.error || !uploadRes.publicUrl) {
        toast.error(uploadRes.error || "No se pudo subir el logo");
        return;
      }

      const saveRes = await updatePaymentMethodAction(id, {
        logoUrl: uploadRes.publicUrl,
      });
      if (saveRes.success && saveRes.method) {
        setMethods((prev) => prev.map((m) => (m.id === id ? saveRes.method! : m)));
        toast.success("Logo actualizado");
      } else {
        toast.error(saveRes.message);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleClearLogo = async (id: string) => {
    setBusyId(id);
    try {
      const res = await updatePaymentMethodAction(id, { logoUrl: null });
      if (res.success && res.method) {
        setMethods((prev) => prev.map((m) => (m.id === id ? res.method! : m)));
        toast.success("Logo personalizado quitado (usará el respaldo por defecto)");
      } else {
        toast.error(res.message);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleActive = async (method: PaymentMethodDefinition) => {
    const currentlyActive = method.isActive !== false;
    setBusyId(method.id);
    try {
      const res = await updatePaymentMethodAction(method.id, {
        isActive: !currentlyActive,
      });
      if (res.success && res.method) {
        setMethods((prev) =>
          prev.map((m) => (m.id === method.id ? res.method! : m))
        );
        toast.success(
          res.method.isActive
            ? `"${res.method.label}" habilitado para las tiendas`
            : `"${res.method.label}" ocultado`
        );
      } else {
        toast.error(res.message);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveRename = async (id: string) => {
    if (!editLabel.trim()) return;
    setBusyId(id);
    try {
      const res = await updatePaymentMethodAction(id, { label: editLabel.trim() });
      if (res.success && res.method) {
        setMethods((prev) => prev.map((m) => (m.id === id ? res.method! : m)));
        setEditingId(null);
        toast.success("Nombre actualizado");
      } else {
        toast.error(res.message);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    const method = deleteTarget;
    setBusyId(method.id);
    try {
      const res = await deletePaymentMethodAction(method.id);
      if (res.success) {
        setMethods((prev) => prev.filter((m) => m.id !== method.id));
        setDeleteTarget(null);
        toast.success(res.message);
      } else {
        toast.error(res.message);
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
      {/* Header */}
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
            Catálogo de Medios de Pago
          </h2>
          <p style={{ margin: "4px 0 0", fontSize: "0.875rem", color: "#64748B" }}>
            Agrega medios de pago especiales para tus clientes o sube sus logos oficiales (PNG, WEBP, JPG o SVG). Todos aparecen automáticamente en <strong>Mi Página → Catálogo y Pie</strong>.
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
          {activeCount} de {methods.length} activos
        </span>
      </div>

      {/* Create Form */}
      <form
        onSubmit={handleCreate}
        style={{
          border: "1px solid #E2E8F0",
          borderRadius: 16,
          background: "#FFFFFF",
          padding: 18,
          display: "flex",
          flexDirection: "column",
          gap: 14,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <CreditCard size={18} color="#0B3B2E" />
          <strong style={{ fontSize: "0.95rem", color: "#0F172A" }}>
            Agregar nuevo medio de pago
          </strong>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
            gap: 12,
            alignItems: "center",
          }}
        >
          <FloatingInput
            label="Nombre del medio de pago *"
            value={newLabel}
            maxLength={60}
            onChange={(e) => {
              const val = e.target.value;
              setNewLabel(val);
              if (!idTouched) {
                setNewId(slugifyId(val));
              }
            }}
          />

          <FloatingInput
            label="Código único (slug)"
            value={newId}
            maxLength={48}
            onChange={(e) => {
              setIdTouched(true);
              setNewId(slugifyId(e.target.value));
            }}
          />

          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <label
              style={{
                flex: 1,
                minHeight: 46,
                borderRadius: 10,
                border: "1px dashed #0B3B2E",
                background: "#E6F4EA",
                color: "#0B3B2E",
                fontWeight: 600,
                fontSize: "0.82rem",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                padding: "0 12px",
                cursor: isUploadingNew ? "wait" : "pointer",
              }}
            >
              {isUploadingNew ? (
                <Loader2 size={15} />
              ) : (
                <Upload size={15} />
              )}
              <span>{newLogoUrl ? "Logo listo (cambiar)" : "Subir logo (opcional)"}</span>
              <input
                type="file"
                hidden
                accept="image/*"
                disabled={isUploadingNew}
                onChange={handleNewLogoUpload}
              />
            </label>

            {newLogoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={newLogoUrl}
                alt="Vista previa nuevo logo"
                style={{
                  height: 36,
                  maxWidth: 64,
                  objectFit: "contain",
                  display: "block",
                }}
              />
            )}
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button
            type="submit"
            disabled={isCreating || isUploadingNew || !newLabel.trim()}
            style={{
              minHeight: 40,
              padding: "0 18px",
              borderRadius: 10,
              border: "none",
              background: "#0F172A",
              color: "#FFFFFF",
              fontWeight: 600,
              fontSize: "0.85rem",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              cursor: isCreating || !newLabel.trim() ? "not-allowed" : "pointer",
              opacity: isCreating || !newLabel.trim() ? 0.55 : 1,
            }}
          >
            {isCreating ? <Loader2 size={15} /> : <Plus size={15} />}
            <span>Crear medio de pago</span>
          </button>
        </div>
      </form>

      {/* Existing Payment Methods Grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
          gap: 14,
        }}
      >
        {methods.map((method) => {
          const isBusy = busyId === method.id;
          const isActive = method.isActive !== false;
          const isEditing = editingId === method.id;

          return (
            <div
              key={method.id}
              style={{
                border: isActive ? "1px solid #E2E8F0" : "1px dashed #CBD5E1",
                borderRadius: 16,
                background: isActive ? "#FFFFFF" : "#F8FAFC",
                padding: 16,
                display: "flex",
                flexDirection: "column",
                gap: 12,
                opacity: isActive ? 1 : 0.72,
              }}
            >
              {/* Preview Area */}
              <div
                style={{
                  height: 76,
                  borderRadius: 12,
                  background: "#F8FAFC",
                  border: "1px solid #E2E8F0",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  position: "relative",
                  padding: 12,
                }}
              >
                <PaymentMethodLogo
                  key={`${method.id}-${method.logoUrl ?? "default"}`}
                  method={method}
                  width={110}
                  height={48}
                />

                <span
                  style={{
                    position: "absolute",
                    top: 8,
                    right: 8,
                    fontSize: 10.5,
                    fontWeight: 700,
                    padding: "2px 8px",
                    borderRadius: 9999,
                    background: isActive ? "#DCFCE7" : "#FEE2E2",
                    color: isActive ? "#166534" : "#991B1B",
                  }}
                >
                  {isActive ? "Activo" : "Oculto"}
                </span>
              </div>

              {/* Name & Code */}
              <div>
                {isEditing ? (
                  <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    <input
                      type="text"
                      value={editLabel}
                      maxLength={60}
                      onChange={(e) => setEditLabel(e.target.value)}
                      aria-label="Editar nombre"
                      style={{
                        flex: 1,
                        height: 34,
                        padding: "0 10px",
                        borderRadius: 8,
                        border: "1px solid #CBD5E1",
                        fontSize: "0.85rem",
                      }}
                    />
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleSaveRename(method.id)}
                      aria-label="Guardar nombre"
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 8,
                        border: "none",
                        background: "#16A34A",
                        color: "#FFFFFF",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        cursor: "pointer",
                      }}
                    >
                      <Check size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      aria-label="Cancelar edición"
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 8,
                        border: "1px solid #E2E8F0",
                        background: "#FFFFFF",
                        color: "#475569",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        cursor: "pointer",
                      }}
                    >
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <strong style={{ fontSize: "0.92rem", color: "#0F172A" }}>
                        {method.label}
                      </strong>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(method.id);
                          setEditLabel(method.label);
                        }}
                        aria-label={`Renombrar ${method.label}`}
                        style={{
                          border: "none",
                          background: "transparent",
                          color: "#64748B",
                          cursor: "pointer",
                          padding: 2,
                          display: "inline-flex",
                        }}
                      >
                        <Pencil size={13} />
                      </button>
                    </div>

                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        color: "#475569",
                        background: "#F1F5F9",
                        padding: "2px 7px",
                        borderRadius: 9999,
                      }}
                    >
                      {method.id}
                    </span>
                  </div>
                )}
              </div>

              {/* Actions */}
              <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: "auto" }}>
                <div style={{ display: "flex", gap: 6 }}>
                  <label
                    style={{
                      flex: 1,
                      minHeight: 36,
                      borderRadius: 9,
                      border: "1px dashed #0B3B2E",
                      background: "#E6F4EA",
                      color: "#0B3B2E",
                      fontWeight: 600,
                      fontSize: "0.78rem",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 6,
                      cursor: isBusy ? "wait" : "pointer",
                    }}
                  >
                    {isBusy ? <Loader2 size={14} /> : <Upload size={14} />}
                    <span>{method.logoUrl ? "Cambiar logo" : "Subir logo"}</span>
                    <input
                      type="file"
                      hidden
                      accept="image/*"
                      disabled={isBusy}
                      onChange={(e) => handleUploadMethodLogo(method.id, e)}
                    />
                  </label>

                  {method.logoUrl && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleClearLogo(method.id)}
                      title="Quitar logo en la nube y volver al respaldo"
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: 9,
                        border: "1px solid #FECACA",
                        background: "#FEF2F2",
                        color: "#DC2626",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        cursor: "pointer",
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>

                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleToggleActive(method)}
                    style={{
                      flex: 1,
                      minHeight: 34,
                      borderRadius: 9,
                      border: isActive ? "1px solid #E2E8F0" : "1px solid #BBF7D0",
                      background: isActive ? "#F8FAFC" : "#F0FDF4",
                      color: isActive ? "#475569" : "#15803D",
                      fontWeight: 600,
                      fontSize: "0.78rem",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 5,
                      cursor: "pointer",
                    }}
                  >
                    {isActive ? <EyeOff size={14} /> : <Eye size={14} />}
                    <span>{isActive ? "Ocultar" : "Habilitar"}</span>
                  </button>

                  {!method.isSystem && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setDeleteTarget(method)}
                      aria-label={`Eliminar ${method.label}`}
                      style={{
                        minHeight: 34,
                        padding: "0 10px",
                        borderRadius: 9,
                        border: "1px solid #FECACA",
                        background: "#FEF2F2",
                        color: "#DC2626",
                        fontWeight: 600,
                        fontSize: "0.78rem",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                        cursor: "pointer",
                      }}
                    >
                      <Trash2 size={13} />
                      <span>Eliminar</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {deleteTarget && (
        <ConfirmationModal
          isOpen
          onClose={() => !busyId && setDeleteTarget(null)}
          onConfirm={handleDeleteConfirm}
          title="Eliminar medio de pago"
          variant="danger"
          confirmText="Eliminar medio"
          isLoading={Boolean(busyId)}
          message={`¿Eliminar "${deleteTarget.label}" del catálogo de medios de pago?`}
        />
      )}
    </div>
  );
}
