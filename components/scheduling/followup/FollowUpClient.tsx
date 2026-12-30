"use client";

import React, { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Clock, HeartHandshake, MessageCircle, Settings2, X } from "lucide-react";
import { toast } from "sonner";
import { recordFollowUpAction, saveFollowUpSettingsAction } from "@/app/actions/followup";
import type { FollowUpBoard, FollowUpSettings, FollowUpView } from "@/lib/modules/followup/followup.repository";
import type { ContactBlock, FollowUpKind, FollowUpStatus } from "@/lib/modules/followup/domain/follow-up.rules";
import { formatCOP } from "@/lib/storefront/core/whatsapp-message";
import { formatDateKeyLong, formatInZone } from "@/lib/time/zoned";
import { SchedulingShell } from "../SchedulingShell";
import { Drawer } from "../Drawer";
import ui from "../scheduling.module.css";
import styles from "./followup.module.css";

const KIND_LABELS: Record<FollowUpKind, string> = {
  WAITLIST: "Lista de espera",
  NO_SHOW: "No asistió",
  DUE: "Ya le toca",
  CARE: "Cuidados",
  INACTIVE: "Sin volver",
  THANKS: "Agradecer",
};

const BLOCK_LABELS: Record<ContactBlock, string> = {
  NO_DATA_CONSENT: "Sin autorización de datos",
  NO_FOLLOW_UP_CONSENT: "No autorizó estos avisos",
  WHATSAPP_OFF: "No acepta WhatsApp",
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function reason(item: FollowUpView): string {
  const ago = item.daysSinceVisit === 0 ? "hoy" : `hace ${plural(item.daysSinceVisit ?? 0, "día", "días")}`;
  switch (item.kind) {
    case "WAITLIST":
      return `${item.serviceName}, ${formatDateKeyLong(item.date!)}. ${item.urgent ? "Se liberó tiempo ese día: revisa la agenda." : "Aún sin cancelaciones ese día."}`;
    case "NO_SHOW":
      return `Faltó a ${item.serviceName ?? "su cita"} y no ha reservado otra.`;
    case "DUE":
      return `${item.serviceName ?? "Última visita"} ${ago}. ${item.isOwnRhythm ? "Suele volver" : "Se recomienda"} cada ${plural(item.intervalDays ?? 0, "día", "días")}.`;
    case "CARE":
      return `${item.careLabel}: ${formatDateKeyLong(item.date!)}${item.urgent ? " (vencida)" : ""}.`;
    case "INACTIVE":
      return `Última visita ${ago}${item.serviceName ? `, ${item.serviceName}` : ""}.`;
    case "THANKS":
      return `${item.serviceName ?? "Visita"} ${ago}.`;
  }
}

export function FollowUpClient(props: { board: FollowUpBoard; canManage: boolean; canViewCustomers: boolean }) {
  return (
    <SchedulingShell>
      <FollowUpInner {...props} />
    </SchedulingShell>
  );
}

function FollowUpInner({ board, canManage, canViewCustomers }: { board: FollowUpBoard; canManage: boolean; canViewCustomers: boolean }) {
  const router = useRouter();
  const [filter, setFilter] = useState<FollowUpKind | null>(null);
  const [configuring, setConfiguring] = useState(false);
  /** Handled here and not yet gone from the server list */
  const [handled, setHandled] = useState<ReadonlySet<string>>(new Set());
  const { metrics, timeZone } = board;

  const items = useMemo(() => board.items.filter((i) => !handled.has(i.key)), [board.items, handled]);
  const counts = useMemo(() => {
    const map = new Map<FollowUpKind, number>();
    for (const i of items) map.set(i.kind, (map.get(i.kind) ?? 0) + 1);
    return map;
  }, [items]);
  // The last item of a category was handled: show everything again
  const activeFilter = filter && counts.has(filter) ? filter : null;
  const visible = activeFilter ? items.filter((i) => i.kind === activeFilter) : items;

  const act = async (item: FollowUpView, status: FollowUpStatus) => {
    setHandled((prev) => new Set(prev).add(item.key));
    const res = await recordFollowUpAction({
      key: item.key,
      kind: item.kind,
      status,
      customerId: item.customerId,
      subjectName: item.subjectName,
    }).catch(() => ({ success: false as const, message: "No se pudo guardar el seguimiento" }));
    if (res.success) {
      toast.success(status === "CONTACTED" ? "Contacto registrado" : status === "SNOOZED" ? "Te lo recordaremos en 7 días" : "Sugerencia descartada");
      router.refresh();
    } else {
      setHandled((prev) => {
        const next = new Set(prev);
        next.delete(item.key);
        return next;
      });
      toast.error(res.message);
    }
  };

  return (
    <div className={ui.pageNarrow}>
      <header className={ui.pageHeader}>
        <div>
          <h1 className={ui.title}>Seguimiento</h1>
          <p className={ui.subtitle}>A quién conviene escribirle hoy y quién ha vuelto.</p>
        </div>
        {canManage && (
          <div className={ui.headerActions}>
            <button type="button" className={ui.btn} onClick={() => setConfiguring(true)}>
              <Settings2 size={16} aria-hidden="true" /> Configurar
            </button>
          </div>
        )}
      </header>

      <dl className={styles.metrics}>
        <Metric label="Clientes activos" value={String(metrics.activeCustomers)} note={`${metrics.inactiveCustomers} sin volver`} />
        <Metric label="Vuelven" value={metrics.returningRate === null ? "Sin datos" : `${metrics.returningRate} %`} note="con dos visitas o más" />
        <Metric label="Inasistencias" value={metrics.noShowRate === null ? "Sin datos" : `${metrics.noShowRate} %`} note="últimos 90 días" />
        <Metric
          label="Reservaron tras escribirles"
          value={`${metrics.recovered} de ${metrics.contacted}`}
          note={`${formatCOP(metrics.recoveredValue)} en citas, últimos 30 días`}
        />
      </dl>

      {board.customersWithoutConsent > 0 && (
        <p className={styles.notice}>
          {plural(board.customersWithoutConsent, "cliente no tiene", "clientes no tienen")} registrada la autorización de datos, así que no se
          habilita el mensaje. Se les pedirá al reservar en línea{canViewCustomers ? <>, o puedes registrarla en <Link href="/dashboard/clientes">Clientes</Link></> : null}.
        </p>
      )}

      {items.length > 0 && (
        <div className={styles.filters} role="group" aria-label="Filtrar sugerencias">
          <button type="button" className={ui.chip} aria-pressed={activeFilter === null} onClick={() => setFilter(null)}>
            Todas {items.length}
          </button>
          {(Object.keys(KIND_LABELS) as FollowUpKind[])
            .filter((k) => counts.has(k))
            .map((k) => (
              <button key={k} type="button" className={ui.chip} aria-pressed={activeFilter === k} onClick={() => setFilter(k)}>
                {KIND_LABELS[k]} {counts.get(k)}
              </button>
            ))}
        </div>
      )}

      {visible.length === 0 ? (
        <div className={ui.card}>
          <div className={ui.empty}>
            <HeartHandshake size={28} strokeWidth={1.5} aria-hidden="true" />
            No hay nadie por contactar. Las sugerencias aparecen a medida que atiendes citas.
          </div>
        </div>
      ) : (
        <ul className={styles.list}>
          {visible.map((item) => (
            <li key={item.key} className={styles.item}>
              <div className={styles.itemMain}>
                <span className={styles.itemHead}>
                  {canViewCustomers ? (
                    <Link href={`/dashboard/clientes?q=${item.phone}`} className={ui.listTitle}>
                      {item.customerName}
                    </Link>
                  ) : (
                    <span className={ui.listTitle}>{item.customerName}</span>
                  )}
                  {item.subjectName && <span>{item.subjectName}</span>}
                  <span className={styles.kind} data-urgent={item.urgent || undefined}>
                    {KIND_LABELS[item.kind]}
                  </span>
                </span>
                <span className={styles.reason}>{reason(item)}</span>
              </div>
              <div className={styles.itemActions}>
                {item.blocked && <span className={ui.hint}>{BLOCK_LABELS[item.blocked]}</span>}
                {canManage && item.whatsappUrl && (
                  // A real link: opening the chat is never blocked by the browser
                  <a className={ui.btn} href={item.whatsappUrl} target="_blank" rel="noopener noreferrer" onClick={() => void act(item, "CONTACTED")}>
                    <MessageCircle size={16} aria-hidden="true" /> Escribir
                  </a>
                )}
                {canManage && (
                  <>
                    <button type="button" className={ui.iconBtnGhost} aria-label={`Recordar en 7 días: ${item.customerName}`} title="Recordar en 7 días" onClick={() => void act(item, "SNOOZED")}>
                      <Clock size={16} />
                    </button>
                    <button type="button" className={ui.iconBtnGhost} aria-label={`Descartar: ${item.customerName}`} title="Descartar" onClick={() => void act(item, "DISMISSED")}>
                      <X size={16} />
                    </button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {board.history.length > 0 && (
        <section className={ui.section} aria-labelledby="fu-history">
          <h2 id="fu-history" className={ui.sectionTitle}>
            Últimos contactos
          </h2>
          <ul className={styles.list}>
            {board.history.map((h) => (
              <li key={h.id} className={styles.item}>
                <div className={styles.itemMain}>
                  <span className={styles.itemHead}>
                    <span className={ui.listTitle}>{h.customerName}</span>
                    {h.subjectName && <span>{h.subjectName}</span>}
                  </span>
                  <span className={styles.reason}>
                    {KIND_LABELS[h.kind as FollowUpKind] ?? h.kind}, {formatInZone(new Date(h.createdAt), { day: "numeric", month: "long" }, timeZone)}
                  </span>
                </div>
                {h.bookedFor && (
                  <span className={styles.booked}>
                    <Check size={14} aria-hidden="true" /> Reservó para el {formatInZone(new Date(h.bookedFor), { day: "numeric", month: "long" }, timeZone)}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {configuring && <SettingsDrawer settings={board.settings} onClose={() => setConfiguring(false)} />}
    </div>
  );
}

function Metric({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className={styles.metric}>
      <dt>{label}</dt>
      <dd>
        <strong>{value}</strong>
        <span>{note}</span>
      </dd>
    </div>
  );
}

function SettingsDrawer({ settings, onClose }: { settings: FollowUpSettings; onClose: () => void }) {
  const router = useRouter();
  const [defaultDays, setDefaultDays] = useState(String(settings.defaultDays));
  const [inactive, setInactive] = useState(String(settings.inactiveAfterDays));
  const [reviewUrl, setReviewUrl] = useState(settings.reviewUrl ?? "");
  const [serviceDays, setServiceDays] = useState<Record<string, string>>(() =>
    Object.fromEntries(settings.services.map((s) => [s.productId, s.days === null ? "" : String(s.days)]))
  );
  const [isPending, startTransition] = useTransition();

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    startTransition(async () => {
      const res = await saveFollowUpSettingsAction({
        defaultDays: Number(defaultDays),
        inactiveAfterDays: Number(inactive),
        reviewUrl: reviewUrl.trim() || null,
        services: settings.services.map((s) => ({ ...s, days: serviceDays[s.productId] ? Number(serviceDays[s.productId]) : null })),
      });
      if (res.success) {
        toast.success("Seguimiento actualizado");
        router.refresh();
        onClose();
      } else toast.error(res.message);
    });
  };

  return (
    <Drawer
      title="Configurar seguimiento"
      onClose={onClose}
      footer={
        <>
          <button type="button" className={ui.btnGhost} onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" form="followup-settings" className={ui.btnPrimary} disabled={isPending}>
            {isPending ? "Guardando…" : "Guardar"}
          </button>
        </>
      }
    >
      <form id="followup-settings" onSubmit={submit} className={styles.form}>
        <label className={ui.field}>
          <span className={ui.label}>Días recomendados entre visitas</span>
          <input className={ui.input} type="number" min={1} max={365} required value={defaultDays} onChange={(e) => setDefaultDays(e.target.value)} />
          <span className={ui.hint}>Con tres visitas o más usamos la frecuencia real de cada cliente.</span>
        </label>
        {settings.services.length > 0 && (
          <fieldset className={styles.services}>
            <legend className={ui.label}>Por servicio (opcional)</legend>
            {settings.services.map((s) => (
              <label key={s.productId}>
                <span>{s.name}</span>
                <input
                  className={ui.input}
                  type="number"
                  min={1}
                  max={365}
                  placeholder={defaultDays}
                  value={serviceDays[s.productId]}
                  onChange={(e) => setServiceDays((prev) => ({ ...prev, [s.productId]: e.target.value }))}
                />
                <span>días</span>
              </label>
            ))}
          </fieldset>
        )}
        <label className={ui.field}>
          <span className={ui.label}>Días sin visitas para considerarlo sin volver</span>
          <input className={ui.input} type="number" min={7} max={730} required value={inactive} onChange={(e) => setInactive(e.target.value)} />
        </label>
        <label className={ui.field}>
          <span className={ui.label}>Enlace para dejar reseñas (opcional)</span>
          <input className={ui.input} type="url" value={reviewUrl} onChange={(e) => setReviewUrl(e.target.value)} placeholder="https://g.page/r/…" />
          <span className={ui.hint}>Se incluye en el mensaje de agradecimiento.</span>
        </label>
      </form>
    </Drawer>
  );
}
