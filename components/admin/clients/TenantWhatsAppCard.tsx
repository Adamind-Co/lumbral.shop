"use client";

import React, { useEffect, useState } from "react";
import { Loader2, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import {
  getTenantWhatsAppSessionAction,
  setTenantWhatsAppSessionAction,
  type TenantWhatsAppSessionData,
} from "@/app/actions/whatsapp-session";
import { sessionStatusLabel } from "@/lib/modules/whatsapp/session";
import { Button } from "@/components/ui/Button";
import styles from "./ClientDetailDrawer.module.css";

/** Superadmin: which WAHA session (number) sends this store's messages. Mount with key={tenantId}. */
export function TenantWhatsAppCard({ tenantId }: { tenantId: string }) {
  const [data, setData] = useState<TenantWhatsAppSessionData | null>(null);
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getTenantWhatsAppSessionAction(tenantId).then((res) => {
      if (cancelled) return;
      if (res.success) {
        setData(res.data);
        setValue(res.data.session ?? "");
      } else toast.error(res.message);
    });
    return () => {
      cancelled = true;
    };
  }, [tenantId]);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    const res = await setTenantWhatsAppSessionAction(tenantId, value);
    setSaving(false);
    if (!res.success) {
      toast.error(res.message);
      return;
    }
    setData((prev) => prev && { ...prev, session: res.session });
    setValue(res.session ?? "");
    if (res.sharedWith.length) toast.warning(`Guardada. También la usa: ${res.sharedWith.join(", ")}`);
    else toast.success("Sesión de WhatsApp guardada");
  };

  const typed = value.trim();
  const effective = typed || data?.platformSession || "";
  const match = data?.available?.find((s) => s.name === effective);

  return (
    <div className={styles.sectionCard}>
      <h4 className={styles.sectionTitle}>
        <MessageCircle size={14} aria-hidden="true" />
        Sesión de WhatsApp
      </h4>
      {data === null ? (
        <div className={styles.infoRows}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Loader2 size={14} className={styles.spinner} aria-hidden="true" /> Cargando…
          </span>
        </div>
      ) : (
        <form className={styles.infoRows} onSubmit={save}>
          <label htmlFor="waha-session">Nombre de la sesión en WAHA. Define desde qué número escribe esta tienda.</label>
          <div style={{ display: "flex", gap: 8 }}>
            <input
              id="waha-session"
              list="waha-sessions"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={`${data.platformSession} (la general)`}
              maxLength={64}
              autoComplete="off"
              spellCheck={false}
              aria-describedby="waha-session-status"
              style={{ flex: 1, minWidth: 0, minHeight: 36, padding: "0 10px", border: "1px solid #E2E8F0", borderRadius: 8 }}
            />
            <datalist id="waha-sessions">
              {data.available?.map((s) => (
                <option key={s.name} value={s.name}>
                  {[sessionStatusLabel(s.status), s.phone && `+${s.phone}`].filter(Boolean).join(" · ")}
                </option>
              ))}
            </datalist>
            <Button type="submit" size="sm" disabled={saving || typed === (data.session ?? "")}>
              {saving ? "Guardando…" : "Guardar"}
            </Button>
          </div>
          <span id="waha-session-status" aria-live="polite">
            {data.available === null ? (
              "No se pudo consultar WAHA; el nombre se guarda sin comprobarlo."
            ) : match ? (
              <>
                <strong>{sessionStatusLabel(match.status)}</strong>
                {match.phone && ` · +${match.phone}`}
                {!typed && " · sesión general"}
              </>
            ) : (
              `«${effective}» no existe en WAHA. Revisa el nombre o crea la sesión.`
            )}
          </span>
        </form>
      )}
    </div>
  );
}
