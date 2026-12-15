import React from "react";
import { MessageCircle } from "lucide-react";
import styles from "./FloralCatalogTemplate.module.css";

interface FloralPromoBandProps {
  text: string;
  whatsappUrl?: string;
  isPreview?: boolean;
}

/**
 * Banda intermedia discreta cada 2 filas para captar clientes indecisos hacia WhatsApp.
 */
export function FloralPromoBand({
  text,
  whatsappUrl,
  isPreview = false,
}: FloralPromoBandProps) {
  if (!text) return null;

  return (
    <aside className={styles.promoBand} aria-label="Asesoría personalizada">
      <p className={styles.promoBandText}>{text}</p>
      {whatsappUrl && !isPreview ? (
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.promoBandBtn}
        >
          <MessageCircle size={15} strokeWidth={1.5} aria-hidden="true" />
          <span>Escribir por WhatsApp</span>
        </a>
      ) : (
        <span className={styles.promoBandBtnPreview}>
          <MessageCircle size={15} strokeWidth={1.5} aria-hidden="true" />
          <span>Escribir por WhatsApp</span>
        </span>
      )}
    </aside>
  );
}
