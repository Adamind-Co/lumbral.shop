"use client";

import React, { useState, useRef, useTransition } from "react";
import {
  Camera,
  Check,
  Loader2,
  Phone,
  MapPin,
  Building2,
  Globe,
  RotateCcw,
  Trash2,
  MessageCircle,
  Store,
} from "lucide-react";
import { toast } from "sonner";
import {
  updateLocalDataAction,
  updateCommercialProfileAction,
} from "@/app/actions/settings";
import { uploadImageAction } from "@/app/actions/storage";
import { PhoneCountryInput } from "./PhoneCountryInput";
import styles from "./StoreHeaderPreviewCard.module.css";

interface StoreHeaderPreviewCardProps {
  tenantId: string;
  name: string;
  description: string | null;
  phone: string | null;
  whatsappNumber?: string | null;
  address: string | null;
  city: string | null;
  logoUrl: string | null;
  brandColor?: string;
  instagramUrl: string | null;
  facebookUrl: string | null;
  tiktokUrl: string | null;
  websiteUrl: string | null;
}

export function StoreHeaderPreviewCard({
  name: initialName,
  description: initialDescription,
  phone: initialPhone,
  whatsappNumber: initialWhatsapp,
  address: initialAddress,
  city: initialCity,
  logoUrl: initialLogoUrl,
  brandColor = "#4F46E5",
  instagramUrl: initialInstagram,
  facebookUrl: initialFacebook,
  tiktokUrl: initialTiktok,
  websiteUrl: initialWebsite,
}: StoreHeaderPreviewCardProps) {
  const [isPending, startTransition] = useTransition();
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const [draft, setDraft] = useState({
    name: initialName,
    description: initialDescription ?? "",
    whatsappNumber: initialWhatsapp ?? initialPhone ?? "",
    phone: initialPhone ?? "",
    address: initialAddress ?? "",
    city: initialCity ?? "",
    logoUrl: initialLogoUrl ?? "",
    instagramUrl: initialInstagram ?? "",
    facebookUrl: initialFacebook ?? "",
    tiktokUrl: initialTiktok ?? "",
    websiteUrl: initialWebsite ?? "",
  });

  const [savedState, setSavedState] = useState({ ...draft });
  const hasUnsavedChanges = JSON.stringify(draft) !== JSON.stringify(savedState);

  function handleResetChanges() {
    setDraft({ ...savedState });
    toast.info("Cambios descartados");
  }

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
      setDraft((prev) => ({ ...prev, logoUrl: updatedUrl }));

      const fdProfile = new FormData();
      fdProfile.append("logoUrl", updatedUrl);
      fdProfile.append("coverUrl", "");
      fdProfile.append("brandColor", brandColor);
      fdProfile.append("instagramUrl", draft.instagramUrl);
      fdProfile.append("facebookUrl", draft.facebookUrl);
      fdProfile.append("tiktokUrl", draft.tiktokUrl);
      fdProfile.append("websiteUrl", draft.websiteUrl);

      const saveRes = await updateCommercialProfileAction(fdProfile);
      setIsUploadingLogo(false);

      if (saveRes.success) {
        setSavedState((prev) => ({ ...prev, logoUrl: updatedUrl }));
        toast.success("Logo actualizado correctamente");
      } else {
        toast.error(saveRes.message || "Error al guardar el logo");
      }
    } else {
      setIsUploadingLogo(false);
      toast.error(res.error || "Error al subir el logo");
    }

    if (logoInputRef.current) logoInputRef.current.value = "";
  }

  async function handleRemoveLogo() {
    setIsUploadingLogo(true);
    const fdProfile = new FormData();
    fdProfile.append("logoUrl", "");
    fdProfile.append("coverUrl", "");
    fdProfile.append("brandColor", brandColor);
    fdProfile.append("instagramUrl", draft.instagramUrl);
    fdProfile.append("facebookUrl", draft.facebookUrl);
    fdProfile.append("tiktokUrl", draft.tiktokUrl);
    fdProfile.append("websiteUrl", draft.websiteUrl);

    const saveRes = await updateCommercialProfileAction(fdProfile);
    setIsUploadingLogo(false);

    if (saveRes.success) {
      setDraft((prev) => ({ ...prev, logoUrl: "" }));
      setSavedState((prev) => ({ ...prev, logoUrl: "" }));
      toast.success("Logo eliminado");
    } else {
      toast.error(saveRes.message || "No se pudo eliminar el logo");
    }
  }

  function handleSaveAll(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.name.trim()) {
      toast.error("El nombre del negocio es obligatorio");
      return;
    }

    startTransition(async () => {
      const fdLocal = new FormData();
      fdLocal.append("name", draft.name.trim());
      fdLocal.append("description", draft.description.trim());
      fdLocal.append("whatsappNumber", draft.whatsappNumber.trim());
      fdLocal.append("phone", draft.phone.trim());
      fdLocal.append("address", draft.address.trim());
      fdLocal.append("city", draft.city.trim());

      const fdProfile = new FormData();
      fdProfile.append("logoUrl", draft.logoUrl);
      fdProfile.append("coverUrl", "");
      fdProfile.append("brandColor", brandColor);
      fdProfile.append("instagramUrl", draft.instagramUrl.trim());
      fdProfile.append("facebookUrl", draft.facebookUrl.trim());
      fdProfile.append("tiktokUrl", draft.tiktokUrl.trim());
      fdProfile.append("websiteUrl", draft.websiteUrl.trim());

      const [resLocal, resProfile] = await Promise.all([
        updateLocalDataAction(fdLocal),
        updateCommercialProfileAction(fdProfile),
      ]);

      if (resLocal.success && resProfile.success) {
        setSavedState({ ...draft });
        toast.success("Información del negocio guardada");
      } else {
        toast.error(resLocal.message || resProfile.message || "Error al guardar los cambios");
      }
    });
  }

  return (
    <form className={styles.card} onSubmit={handleSaveAll}>
      <div className={styles.cardHeader}>
        <div className={styles.headerTitleGroup}>
          <div className={styles.headerIcon}>
            <Store size={20} strokeWidth={1.8} />
          </div>
          <div>
            <h2 className={styles.cardTitle}>Información de tu Negocio</h2>
            <p className={styles.cardSubtitle}>
              Estos datos aparecen en tu tienda y permiten que tus clientes te contacten.
            </p>
          </div>
        </div>
      </div>

      {/* ── Sección 1: Logo e Identidad ───────────────────────── */}
      <div className={styles.section}>
        <div className={styles.logoRow}>
          <div className={styles.logoPreview}>
            {draft.logoUrl ? (
              <img
                src={draft.logoUrl}
                alt={`Logo de ${draft.name || "tu negocio"}`}
                className={styles.logoImage}
              />
            ) : (
              <div className={styles.logoPlaceholder}>
                {(draft.name || "L").charAt(0).toUpperCase()}
              </div>
            )}
          </div>

          <div className={styles.logoActions}>
            <div className={styles.logoLabel}>Logo del negocio</div>
            <p className={styles.fieldHint}>
              Imagen cuadrada recomendada (PNG o JPG, máximo 5 MB).
            </p>
            <div className={styles.logoButtons}>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleLogoUpload}
                className={styles.hiddenInput}
                id="business-logo-upload"
              />
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                disabled={isUploadingLogo}
                className={styles.secondaryBtn}
              >
                {isUploadingLogo ? (
                  <Loader2 size={16} className={styles.spin} />
                ) : (
                  <Camera size={16} />
                )}
                <span>{draft.logoUrl ? "Cambiar logo" : "Subir logo"}</span>
              </button>

              {draft.logoUrl && (
                <button
                  type="button"
                  onClick={handleRemoveLogo}
                  disabled={isUploadingLogo}
                  className={styles.ghostDangerBtn}
                  aria-label="Quitar logo"
                >
                  <Trash2 size={16} />
                  <span>Quitar</span>
                </button>
              )}
            </div>
          </div>
        </div>

        <div className={styles.fieldGrid}>
          <div className={styles.fieldGroup}>
            <label htmlFor="biz-name" className={styles.label}>
              Nombre del negocio <span className={styles.required}>*</span>
            </label>
            <input
              id="biz-name"
              type="text"
              required
              value={draft.name}
              onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="Ej. Tienda Aurora"
              className={styles.input}
            />
          </div>

          <div className={styles.fieldGroup}>
            <label htmlFor="biz-description" className={styles.label}>
              Descripción corta
            </label>
            <textarea
              id="biz-description"
              rows={2}
              value={draft.description}
              onChange={(e) => setDraft((prev) => ({ ...prev, description: e.target.value }))}
              placeholder="Ej. Ropa cómoda y accesorios hechos en Colombia. Envíos a todo el país."
              className={styles.textarea}
            />
            <span className={styles.fieldHint}>
              Se muestra como presentación debajo del nombre de tu tienda.
            </span>
          </div>
        </div>
      </div>

      <div className={styles.divider} />

      {/* ── Sección 2: WhatsApp y Ubicación ───────────────────── */}
      <div className={styles.section}>
        <h3 className={styles.sectionHeading}>Contacto y Ubicación</h3>
        <div className={styles.twoColGrid}>
          <div className={styles.fieldGroup}>
            <label htmlFor="biz-whatsapp" className={styles.label}>
              <MessageCircle size={15} className={styles.labelIconWa} />
              WhatsApp para pedidos
            </label>
            <PhoneCountryInput
              id="biz-whatsapp"
              value={draft.whatsappNumber}
              onChange={(val) => setDraft((prev) => ({ ...prev, whatsappNumber: val }))}
              ariaLabel="WhatsApp para pedidos"
            />
            <span className={styles.fieldHint}>
              Elige el país y escribe solo tu número celular. Aquí llegan los pedidos del carrito.
            </span>
          </div>

          <div className={styles.fieldGroup}>
            <label htmlFor="biz-phone" className={styles.label}>
              <Phone size={15} className={styles.labelIcon} />
              Teléfono de contacto (opcional)
            </label>
            <PhoneCountryInput
              id="biz-phone"
              value={draft.phone}
              onChange={(val) => setDraft((prev) => ({ ...prev, phone: val }))}
              ariaLabel="Teléfono de contacto"
            />
          </div>

          <div className={styles.fieldGroup}>
            <label htmlFor="biz-city" className={styles.label}>
              <Building2 size={15} className={styles.labelIcon} />
              Ciudad
            </label>
            <input
              id="biz-city"
              type="text"
              value={draft.city}
              onChange={(e) => setDraft((prev) => ({ ...prev, city: e.target.value }))}
              placeholder="Ej. Medellín"
              className={styles.input}
            />
          </div>

          <div className={styles.fieldGroup}>
            <label htmlFor="biz-address" className={styles.label}>
              <MapPin size={15} className={styles.labelIcon} />
              Dirección (opcional)
            </label>
            <input
              id="biz-address"
              type="text"
              value={draft.address}
              onChange={(e) => setDraft((prev) => ({ ...prev, address: e.target.value }))}
              placeholder="Ej. Calle 10 # 42-15"
              className={styles.input}
            />
          </div>
        </div>
      </div>

      <div className={styles.divider} />

      {/* ── Sección 3: Redes Sociales ─────────────────────────── */}
      <div className={styles.section}>
        <h3 className={styles.sectionHeading}>Redes Sociales (opcional)</h3>
        <div className={styles.twoColGrid}>
          <div className={styles.fieldGroup}>
            <label htmlFor="biz-instagram" className={styles.label}>
              Instagram
            </label>
            <input
              id="biz-instagram"
              type="url"
              value={draft.instagramUrl}
              onChange={(e) => setDraft((prev) => ({ ...prev, instagramUrl: e.target.value }))}
              placeholder="https://instagram.com/tunegocio"
              className={styles.input}
            />
          </div>

          <div className={styles.fieldGroup}>
            <label htmlFor="biz-facebook" className={styles.label}>
              Facebook
            </label>
            <input
              id="biz-facebook"
              type="url"
              value={draft.facebookUrl}
              onChange={(e) => setDraft((prev) => ({ ...prev, facebookUrl: e.target.value }))}
              placeholder="https://facebook.com/tunegocio"
              className={styles.input}
            />
          </div>

          <div className={styles.fieldGroup}>
            <label htmlFor="biz-tiktok" className={styles.label}>
              TikTok
            </label>
            <input
              id="biz-tiktok"
              type="url"
              value={draft.tiktokUrl}
              onChange={(e) => setDraft((prev) => ({ ...prev, tiktokUrl: e.target.value }))}
              placeholder="https://tiktok.com/@tunegocio"
              className={styles.input}
            />
          </div>

          <div className={styles.fieldGroup}>
            <label htmlFor="biz-website" className={styles.label}>
              <Globe size={15} className={styles.labelIcon} />
              Sitio web adicional
            </label>
            <input
              id="biz-website"
              type="url"
              value={draft.websiteUrl}
              onChange={(e) => setDraft((prev) => ({ ...prev, websiteUrl: e.target.value }))}
              placeholder="https://tunegocio.com"
              className={styles.input}
            />
          </div>
        </div>
      </div>

      {/* ── Barra de acciones ─────────────────────────────────── */}
      <div className={styles.footerBar}>
        <span className={styles.saveStatus}>
          {hasUnsavedChanges ? "Tienes cambios sin guardar" : "Todos los cambios están guardados"}
        </span>
        <div className={styles.footerButtons}>
          {hasUnsavedChanges && (
            <button
              type="button"
              onClick={handleResetChanges}
              disabled={isPending}
              className={styles.secondaryBtn}
            >
              <RotateCcw size={16} />
              <span>Descartar</span>
            </button>
          )}
          <button
            type="submit"
            disabled={!hasUnsavedChanges || isPending}
            className={styles.primaryBtn}
          >
            {isPending ? (
              <Loader2 size={16} className={styles.spin} />
            ) : (
              <Check size={16} />
            )}
            <span>{isPending ? "Guardando..." : "Guardar cambios"}</span>
          </button>
        </div>
      </div>
    </form>
  );
}
