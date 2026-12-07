"use client";

import React, { useState, useTransition } from "react";
import { Check, Globe, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { updateStoreLinksAction } from "@/app/actions/settings";
import styles from "./StoreHeaderPreviewCard.module.css";

interface StoreLinksCardProps {
  instagramUrl: string | null;
  facebookUrl: string | null;
  tiktokUrl: string | null;
  websiteUrl: string | null;
}

export function StoreLinksCard({
  instagramUrl: initialInstagram,
  facebookUrl: initialFacebook,
  tiktokUrl: initialTiktok,
  websiteUrl: initialWebsite,
}: StoreLinksCardProps) {
  const [isPending, startTransition] = useTransition();

  const [draft, setDraft] = useState({
    instagramUrl: initialInstagram ?? "",
    facebookUrl: initialFacebook ?? "",
    tiktokUrl: initialTiktok ?? "",
    websiteUrl: initialWebsite ?? "",
  });
  const [savedState, setSavedState] = useState({ ...draft });

  const hasChanges =
    draft.instagramUrl.trim() !== savedState.instagramUrl.trim() ||
    draft.facebookUrl.trim() !== savedState.facebookUrl.trim() ||
    draft.tiktokUrl.trim() !== savedState.tiktokUrl.trim() ||
    draft.websiteUrl.trim() !== savedState.websiteUrl.trim();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await updateStoreLinksAction(draft);
      if (res.success) {
        const normalized = {
          instagramUrl: draft.instagramUrl.trim(),
          facebookUrl: draft.facebookUrl.trim(),
          tiktokUrl: draft.tiktokUrl.trim(),
          websiteUrl: draft.websiteUrl.trim(),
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
            <Globe size={20} strokeWidth={1.8} />
          </div>
          <div>
            <h2 className={styles.cardTitle}>Redes sociales</h2>
            <p className={styles.cardSubtitle}>
              Agrega tus perfiles para que aparezcan en el pie de página de tu tienda.
            </p>
          </div>
        </div>
      </div>

      <div className={styles.section}>
        <div className={styles.twoColGrid}>
          <div className={styles.fieldGroup}>
            <label htmlFor="links-instagram" className={styles.label}>
              Instagram
            </label>
            <input
              id="links-instagram"
              type="url"
              className={styles.input}
              value={draft.instagramUrl}
              onChange={(e) => setDraft((p) => ({ ...p, instagramUrl: e.target.value }))}
              placeholder="https://instagram.com/tunegocio"
            />
          </div>

          <div className={styles.fieldGroup}>
            <label htmlFor="links-facebook" className={styles.label}>
              Facebook
            </label>
            <input
              id="links-facebook"
              type="url"
              className={styles.input}
              value={draft.facebookUrl}
              onChange={(e) => setDraft((p) => ({ ...p, facebookUrl: e.target.value }))}
              placeholder="https://facebook.com/tunegocio"
            />
          </div>

          <div className={styles.fieldGroup}>
            <label htmlFor="links-tiktok" className={styles.label}>
              TikTok
            </label>
            <input
              id="links-tiktok"
              type="url"
              className={styles.input}
              value={draft.tiktokUrl}
              onChange={(e) => setDraft((p) => ({ ...p, tiktokUrl: e.target.value }))}
              placeholder="https://tiktok.com/@tunegocio"
            />
          </div>

          <div className={styles.fieldGroup}>
            <label htmlFor="links-website" className={styles.label}>
              Sitio web adicional
            </label>
            <input
              id="links-website"
              type="url"
              className={styles.input}
              value={draft.websiteUrl}
              onChange={(e) => setDraft((p) => ({ ...p, websiteUrl: e.target.value }))}
              placeholder="https://tunegocio.com"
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
