"use client";

import React, { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, Loader2, Share2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { updateShareImageAction } from "@/app/actions/settings";
import { uploadImageAction } from "@/app/actions/storage";
import cardStyles from "./StoreHeaderPreviewCard.module.css";
import styles from "./ShareImageCard.module.css";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

interface ShareImageCardProps {
  storeName: string;
  description: string;
  /** Store link without protocol, as chat apps print it */
  displayDomain: string;
  shareImageUrl: string | null;
  /** What crawlers get today when there is no dedicated share image (hero, cover or framed logo) */
  fallbackPreviewUrl: string | null;
}

export function ShareImageCard({
  storeName,
  description,
  displayDomain,
  shareImageUrl: initialShareImageUrl,
  fallbackPreviewUrl,
}: ShareImageCardProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [shareImageUrl, setShareImageUrl] = useState(initialShareImageUrl);
  const [isUploading, setIsUploading] = useState(false);
  const [isPending, startTransition] = useTransition();
  const busy = isUploading || isPending;

  const previewUrl = shareImageUrl || fallbackPreviewUrl;

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Selecciona un archivo de imagen válido");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      toast.error("La imagen no debe superar los 5 MB");
      return;
    }

    setIsUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      // The "share" folder is cropped server-side to exactly 1200x630
      const upload = await uploadImageAction(fd, "share");
      if (!upload.publicUrl) {
        toast.error(upload.error || "No se pudo subir la imagen");
        return;
      }

      const saved = await updateShareImageAction(upload.publicUrl);
      if (!saved.success) {
        toast.error(saved.message);
        return;
      }

      setShareImageUrl(upload.publicUrl);
      toast.success(saved.message, {
        description: "WhatsApp y otras apps pueden tardar unas horas en mostrar la nueva imagen.",
      });
      router.refresh();
    } finally {
      setIsUploading(false);
    }
  }

  function handleRemove() {
    startTransition(async () => {
      const res = await updateShareImageAction("");
      if (!res.success) {
        toast.error(res.message);
        return;
      }
      setShareImageUrl(null);
      toast.success(res.message);
      router.refresh();
    });
  }

  return (
    <div className={cardStyles.card}>
      <div className={cardStyles.cardHeader}>
        <div className={cardStyles.headerTitleGroup}>
          <div className={cardStyles.headerIcon}>
            <Share2 size={20} strokeWidth={1.8} />
          </div>
          <div>
            <h2 className={cardStyles.cardTitle}>Imagen al compartir tu enlace</h2>
            <p className={cardStyles.cardSubtitle}>
              Es la imagen que aparece cuando envías tu tienda por WhatsApp, Facebook u otras
              redes.
            </p>
          </div>
        </div>
      </div>

      <div className={cardStyles.section}>
        <div className={styles.layout}>
        <div className={styles.previewColumn}>
          <span className={styles.previewLabel}>Así se verá en un chat</span>
          <div className={styles.chatBubble}>
            <div className={styles.linkCard}>
              <div className={styles.linkImageFrame}>
                {previewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={previewUrl} alt="" className={styles.linkImage} />
                ) : (
                  <span className={styles.linkImageEmpty}>Sin imagen</span>
                )}
              </div>
              <div className={styles.linkMeta}>
                <span className={styles.linkTitle}>{storeName}</span>
                <span className={styles.linkDescription}>{description}</span>
                <span className={styles.linkDomain}>{displayDomain}</span>
              </div>
            </div>
          </div>
        </div>

        <div className={styles.actionsColumn}>
          <p className={cardStyles.fieldHint}>
            {shareImageUrl
              ? "Estás usando una imagen personalizada."
              : "Ahora se usa la imagen principal de tu tienda o, si no tienes, tu logo."}
          </p>
          <p className={cardStyles.fieldHint}>
            Usa una foto horizontal (ideal 1200 × 630 px). La recortamos automáticamente a ese
            formato y conservamos la zona más importante. Máximo 5 MB.
          </p>

          <div className={cardStyles.logoButtons}>
            <input
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleFileSelected}
              className={cardStyles.hiddenInput}
              id="share-image-upload"
            />
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={busy}
              className={cardStyles.secondaryBtn}
            >
              {isUploading ? <Loader2 size={16} className={cardStyles.spin} /> : <Camera size={16} />}
              <span>{shareImageUrl ? "Cambiar imagen" : "Subir imagen"}</span>
            </button>

            {shareImageUrl && (
              <button
                type="button"
                onClick={handleRemove}
                disabled={busy}
                className={cardStyles.ghostDangerBtn}
              >
                {isPending ? <Loader2 size={16} className={cardStyles.spin} /> : <Trash2 size={16} />}
                <span>Quitar</span>
              </button>
            )}
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}
