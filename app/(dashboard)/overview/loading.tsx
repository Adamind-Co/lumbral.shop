import React from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import styles from "./page.module.css";

function PanelSkeleton({ rows }: { rows: number }) {
  return (
    <div className={styles.panel}>
      <div className={styles.panelHeader}>
        <Skeleton variant="text" width={130} height={20} />
      </div>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={styles.row}>
          <Skeleton variant="rounded" width={36} height={36} />
          <div className={styles.rowText}>
            <Skeleton variant="text" width="55%" height={16} />
            <Skeleton variant="text" width="80%" height={13} />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function OverviewLoading() {
  return (
    <div className={styles.page} role="status" aria-label="Cargando inicio">
      <div className={styles.header}>
        <div>
          <Skeleton variant="text" width={240} height={30} style={{ marginBottom: 6 }} />
          <Skeleton variant="text" width={180} height={18} />
        </div>
        <Skeleton variant="rounded" width={140} height={44} />
      </div>
      <div className={styles.columns}>
        <div className={styles.column}>
          <PanelSkeleton rows={2} />
          <PanelSkeleton rows={4} />
        </div>
        <div className={styles.column}>
          <PanelSkeleton rows={2} />
          <PanelSkeleton rows={2} />
        </div>
      </div>
    </div>
  );
}
