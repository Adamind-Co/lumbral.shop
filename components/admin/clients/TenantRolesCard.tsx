"use client";

import React, { useEffect, useState } from "react";
import { Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { getTenantUserRolesAction, setTenantUserRoleAction } from "@/app/actions/access";
import { SYSTEM_ROLE_PRESETS, type SystemRoleKey } from "@/lib/access/registry";
import styles from "./ClientDetailDrawer.module.css";

type UserRole = { id: string; name: string; email: string; role: SystemRoleKey };
const ROLE_KEYS = Object.keys(SYSTEM_ROLE_PRESETS) as SystemRoleKey[];

/** Superadmin: what each account of the store can do. Mount with key={tenantId}. */
export function TenantRolesCard({ tenantId }: { tenantId: string }) {
  const [users, setUsers] = useState<UserRole[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getTenantUserRolesAction(tenantId).then((res) => {
      if (cancelled) return;
      if (res.success) setUsers(res.data.users);
      else toast.error(res.message);
    });
    return () => {
      cancelled = true;
    };
  }, [tenantId]);

  const change = async (userId: string, role: SystemRoleKey) => {
    setBusyId(userId);
    const res = await setTenantUserRoleAction(tenantId, userId, role);
    setBusyId(null);
    if (res.success) {
      setUsers((prev) => prev?.map((u) => (u.id === userId ? { ...u, role } : u)) ?? prev);
      toast.success(res.message ?? "Rol actualizado");
    } else {
      toast.error(res.message);
    }
  };

  return (
    <div className={styles.sectionCard}>
      <h4 className={styles.sectionTitle}>
        <ShieldCheck size={14} aria-hidden="true" />
        Permisos por cuenta
      </h4>
      {users === null ? (
        <div className={styles.infoRows}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Loader2 size={14} className={styles.spinner} aria-hidden="true" /> Cargando…
          </span>
        </div>
      ) : (
        <div className={styles.infoRows}>
          {users.map((u) => (
            <label key={u.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <span>
                <strong>{u.name}</strong>
                <br />
                <span>{u.email}</span>
              </span>
              <select
                value={u.role}
                disabled={busyId !== null}
                onChange={(e) => change(u.id, e.target.value as SystemRoleKey)}
                aria-label={`Rol de ${u.name}`}
                style={{ minHeight: 36, borderRadius: 8, padding: "0 8px" }}
              >
                {ROLE_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {SYSTEM_ROLE_PRESETS[key].name}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <span>
            {ROLE_KEYS.map((key) => `${SYSTEM_ROLE_PRESETS[key].name}: ${SYSTEM_ROLE_PRESETS[key].description}`).join(" ")}
          </span>
        </div>
      )}
    </div>
  );
}
