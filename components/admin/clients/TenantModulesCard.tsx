"use client";

import React, { useEffect, useState } from "react";
import { Blocks, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { getTenantModulesAction, setTenantModuleAction } from "@/app/actions/access";
import { MODULES, MODULE_DEPENDENCIES, MODULE_KEYS, type ModuleKey } from "@/lib/access/registry";
import styles from "./ClientDetailDrawer.module.css";

const OPTIONAL_MODULES = MODULE_KEYS.filter((key) => !MODULES[key].core);

/** Superadmin switches for the optional modules of one store. Mount with key={tenantId}. */
export function TenantModulesCard({ tenantId }: { tenantId: string }) {
  const [enabled, setEnabled] = useState<ModuleKey[] | null>(null);
  const [busyKey, setBusyKey] = useState<ModuleKey | null>(null);

  useEffect(() => {
    let cancelled = false;
    getTenantModulesAction(tenantId).then((res) => {
      if (cancelled) return;
      if (res.success) setEnabled(res.data.enabled);
      else toast.error(res.message);
    });
    return () => {
      cancelled = true;
    };
  }, [tenantId]);

  const toggle = async (key: ModuleKey, next: boolean) => {
    setBusyKey(key);
    const res = await setTenantModuleAction(tenantId, key, next);
    setBusyKey(null);
    if (res.success) {
      setEnabled(res.data.enabled);
      if (res.message) toast.success(res.message);
    } else {
      toast.error(res.message);
    }
  };

  return (
    <div className={styles.sectionCard}>
      <h4 className={styles.sectionTitle}>
        <Blocks size={14} aria-hidden="true" />
        Módulos
      </h4>
      {enabled === null ? (
        <div className={styles.infoRows}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Loader2 size={14} className={styles.spinner} aria-hidden="true" /> Cargando…
          </span>
        </div>
      ) : (
        <div className={styles.infoRows}>
          {OPTIONAL_MODULES.map((key) => {
            const isOn = enabled.includes(key);
            const deps = MODULE_DEPENDENCIES[key] ?? [];
            return (
              <label
                key={key}
                style={{ display: "flex", alignItems: "flex-start", gap: 10, cursor: "pointer" }}
              >
                <input
                  type="checkbox"
                  checked={isOn}
                  disabled={busyKey !== null}
                  onChange={(e) => toggle(key, e.target.checked)}
                  style={{ marginTop: 3 }}
                />
                <span>
                  <strong>{MODULES[key].label}</strong>
                  {busyKey === key && " · guardando…"}
                  <br />
                  <span>{MODULES[key].description}</span>
                  {deps.length > 0 && (
                    <>
                      <br />
                      <span>Requiere: {deps.map((d) => MODULES[d].label).join(", ")}</span>
                    </>
                  )}
                </span>
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}
