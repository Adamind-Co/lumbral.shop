"use client";

import React, { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";
import type { PopupConfig } from "@/lib/types/landing";
import styles from "./LumaWelcomePopup.module.css";

interface LumaWelcomePopupProps {
  tenantId: string;
  tenantSlug?: string;
  popup?: PopupConfig | null;
  primaryColor?: string;
  isPreview?: boolean;
}

export function getWelcomePopupStorageKey(storeKey: string): string {
  const normalized = storeKey.trim().toLowerCase() || "default";
  return `luma_welcome_popup_closed_${normalized}`;
}

/**
 * Pop-up de inicio transversal para todas las plantillas de Luma.
 * Guarda el cierre por sesión del navegador y por tienda (tienda-uno vs tienda-dos)
 * para no volver a mostrarse al recargar la misma tienda, pero sí aparecer al visitar otra tienda.
 */
export function LumaWelcomePopup({
  tenantId,
  tenantSlug,
  popup,
  primaryColor = "#0F3D24",
  isPreview = false,
}: LumaWelcomePopupProps) {
  const [open, setOpen] = useState(false);

  const hasContent = Boolean(popup?.enabled && (popup.imageUrl || popup.title?.trim()));
  const storeScopeKey = tenantSlug?.trim() || tenantId;
  const storageKey = getWelcomePopupStorageKey(storeScopeKey);

  const handleDismiss = useCallback(() => {
    if (!isPreview && typeof window !== "undefined") {
      try {
        sessionStorage.setItem(storageKey, "1");
      } catch {
        // sessionStorage unavailable
      }
    }
    setOpen(false);
  }, [isPreview, storageKey]);

  useEffect(() => {
    if (isPreview || !hasContent || !popup) return;
    if (typeof window === "undefined") return;

    try {
      if (sessionStorage.getItem(storageKey) === "1") {
        return;
      }
    } catch {
      // sessionStorage unavailable
    }

    const delay = Math.max(0, popup.delayMs ?? 550);
    const timer = setTimeout(() => {
      setOpen(true);
    }, delay);

    return () => clearTimeout(timer);
  }, [storageKey, hasContent, popup, isPreview]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        handleDismiss();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, handleDismiss]);

  if (!open || !popup || !hasContent) return null;

  const hasBody = Boolean(
    popup.title.trim() || popup.subtitle.trim() || popup.ctaLabel.trim()
  );

  return (
    <div
      className={styles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-label={popup.title.trim() || "Anuncio de bienvenida"}
      onClick={handleDismiss}
    >
      <div className={styles.dialog} onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className={styles.closeBtn}
          aria-label="Cerrar anuncio"
          onClick={handleDismiss}
        >
          <X size={18} />
        </button>

        {popup.imageUrl && (
          <div className={styles.mediaBox}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={popup.imageUrl}
              alt={popup.title.trim() || "Promoción de bienvenida"}
              className={styles.mediaImg}
            />
          </div>
        )}

        {hasBody && (
          <div className={styles.body}>
            {popup.title.trim() && <h2 className={styles.title}>{popup.title}</h2>}
            {popup.subtitle.trim() && <p className={styles.subtitle}>{popup.subtitle}</p>}
            {popup.ctaLabel.trim() &&
              (popup.ctaUrl ? (
                <a
                  href={popup.ctaUrl}
                  target={popup.ctaUrl.startsWith("http") ? "_blank" : undefined}
                  rel={popup.ctaUrl.startsWith("http") ? "noopener noreferrer" : undefined}
                  className={styles.ctaBtn}
                  style={{ backgroundColor: primaryColor }}
                  onClick={handleDismiss}
                >
                  {popup.ctaLabel}
                </a>
              ) : (
                <button
                  type="button"
                  className={styles.ctaBtn}
                  style={{ backgroundColor: primaryColor }}
                  onClick={handleDismiss}
                >
                  {popup.ctaLabel}
                </button>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}
