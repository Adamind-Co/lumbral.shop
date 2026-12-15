"use client";

import React, { useState, useRef, useTransition } from "react";
import { Camera, Check, Loader2, RotateCcw, Store, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { updateStoreGeneralAction } from "@/app/actions/settings";
import { uploadImageAction } from "@/app/actions/storage";
import styles from "./StoreHeaderPreviewCard.module.css";

interface StoreGeneralCardProps {
  name: string;
  description: string | null;
  logoUrl: string | null;
}

export function StoreGeneralCard({
  name: initialName,
  description: initialDescription,
  logoUrl: initialLogoUrl,
}: StoreGeneralCardProps) {
  const [isPending, startTransition] = useTransition();
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const [draft, setDraft] = useState({
    name: initialName,
    description: initialDescription ?? "",
    logoUrl: initialLogoUrl ?? "",
  });
  const [savedState, setSavedState] = useState({ ...draft });

  const hasChanges =
    draft.name.trim() !== savedState.name.trim() ||
    draft.description.trim() !== savedState.description.trim() ||
    draft.logoUrl !== savedState.logoUrl;

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast.error("La imagen no debe superar los 5 MB");
      return;
    }

    setIsUploadingLogo(true);
    const formData = new FormData();
    formData.append("file", file);

    const res = await uploadImageAction(formData, "logos");
    if (res.publicUrl) {
      const updatedUrl = res.publicUrl;
      const saveRes = await updateStoreGeneralAction({
        name: draft.name,
        description: draft.description,
        logoUrl: updatedUrl,
      });
      setIsUploadingLogo(false);

      if (saveRes.success) {
        setDraft((prev) => ({ ...prev, logoUrl: updatedUrl }));
        setSavedState((prev) => ({ ...prev, logoUrl: updatedUrl }));
        toast.success("Logo actualizado");
      } else {
        toast.error(saveRes.message);
      }
    } else {
      setIsUploadingLogo(false);
      toast.error(res.error || "No se pudo subir el logo");
    }

    if (logoInputRef.current) logoInputRef.current.value = "";
  }

  async function handleRemoveLogo() {
    setIsUploadingLogo(true);
    const saveRes = await updateStoreGeneralAction({
      name: draft.name,
      description: draft.description,
      logoUrl: "",
    });
    setIsUploadingLogo(false);

    if (saveRes.success) {
      setDraft((prev) => ({ ...prev, logoUrl: "" }));
      setSavedState((prev) => ({ ...prev, logoUrl: "" }));
      toast.success("Logo eliminado");
    } else {
      toast.error(saveRes.message);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.name.trim()) {
      toast.error("El nombre de tu tienda es obligatorio");
      return;
    }

    startTransition(async () => {
      const res = await updateStoreGeneralAction(draft);
      if (res.success) {
        const normalized = {
          name: draft.name.trim(),
          description: draft.description.trim(),
          logoUrl: draft.logoUrl,
        };
        setDraft(normalized);
        setSavedState(normalized);
        toast.success(res.message);
      } else {
        toast.error(res.message);
      }
    });
  }

  return (
    <form className={styles.card} onSubmit={handleSubmit}>
      <div className={styles.cardHeader}>
        <div className={styles.headerTitleGroup}>
          <div className={styles.headerIcon}>
            <Store size={20} strokeWidth={1.8} />
          </div>
          <div>
            <h2 className={styles.cardTitle}>Identidad de tu tienda</h2>
            <p className={styles.cardSubtitle}>
              El nombre, logo y descripción que verán tus clientes al entrar.
            </p>
          </div>
        </div>
      </div>

      <div className={styles.section}>
        {/* Logo */}
        <div className={styles.logoRow}>
          <div className={styles.logoPreview}>
            {draft.logoUrl ? (
              <img src={draft.logoUrl} alt={draft.name} className={styles.logoImage} />
            ) : (
              <div className={styles.logoPlaceholder}>
                {(draft.name || "L").charAt(0).toUpperCase()}
              </div>
            )}
          </div>
          <div className={styles.logoActions}>
            <div className={styles.logoLabel}>Logo del negocio</div>
            <p className={styles.fieldHint}>PNG o JPG cuadrado (máx. 5 MB).</p>
            <div className={styles.logoButtons}>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                onChange={handleLogoUpload}
                className={styles.hiddenInput}
              />
              <button
                type="button"
                className={styles.secondaryBtn}
                disabled={isUploadingLogo || isPending}
                onClick={() => logoInputRef.current?.click()}
              >
                {isUploadingLogo ? <Loader2 size={15} className={styles.spin} /> : <Camera size={15} />}
                <span>{draft.logoUrl ? "Cambiar logo" : "Subir logo"}</span>
              </button>
              {draft.logoUrl && (
                <button
                  type="button"
                  className={styles.ghostDangerBtn}
                  disabled={isUploadingLogo || isPending}
                  onClick={handleRemoveLogo}
                  aria-label="Quitar logo"
                >
                  <Trash2 size={15} />
                </button>
              )}
            </div>
          </div>
        </div>

        <div className={styles.divider} />

        {/* Fields */}
        <div className={styles.fieldGrid}>
          <div className={styles.fieldGroup}>
            <label htmlFor="store-name" className={styles.label}>
              Nombre del negocio
            </label>
            <input
              id="store-name"
              type="text"
              className={styles.input}
              value={draft.name}
              onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
              placeholder="Ej. Tienda Aurora"
              required
            />
          </div>

          <div className={styles.fieldGroup}>
            <label htmlFor="store-description" className={styles.label}>
              Descripción corta
            </label>
            <textarea
              id="store-description"
              rows={3}
              className={styles.textarea}
              value={draft.description}
              onChange={(e) => setDraft((p) => ({ ...p, description: e.target.value }))}
              placeholder="Ej. Ropa cómoda y accesorios hechos en Colombia. Envíos a todo el país."
            />
          </div>
        </div>
      </div>

      <div className={styles.footerBar}>
        <span className={styles.saveStatus}>
          {hasChanges ? "Tienes cambios sin guardar" : "Todo guardado"}
        </span>
        <div className={styles.footerButtons}>
          {hasChanges && (
            <button
              type="button"
              className={styles.secondaryBtn}
              disabled={isPending}
              onClick={() => {
                setDraft({ ...savedState });
                toast.info("Cambios descartados");
              }}
            >
              <RotateCcw size={15} />
              <span>Descartar</span>
            </button>
          )}
          <button
            type="submit"
            className={styles.primaryBtn}
            disabled={!hasChanges || isPending}
          >
            {isPending ? <Loader2 size={16} className={styles.spin} /> : <Check size={16} />}
            <span>Guardar cambios</span>
          </button>
        </div>
      </div>
    </form>
  );
}
