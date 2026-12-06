import React from "react";
import { Flower2 } from "lucide-react";
import styles from "./FloralCatalogTemplate.module.css";

interface FloralEmptyStateProps {
  title?: string;
  description?: string;
}

export function FloralEmptyState({
  title = "Aún no hay arreglos publicados",
  description = "Cuando la tienda agregue sus productos al catálogo aparecerán aquí.",
}: FloralEmptyStateProps) {
  return (
    <div className={styles.emptyState}>
      <Flower2 size={24} strokeWidth={1.5} aria-hidden="true" className={styles.emptyIcon} />
      <p className={styles.emptyTitle}>{title}</p>
      <p className={styles.emptyDesc}>{description}</p>
    </div>
  );
}
