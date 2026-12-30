"use client";

import React, { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Copy, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  createBlockAction,
  deleteBlockAction,
  saveAvailabilityRulesAction,
  saveResourceAction,
  saveSchedulingSettingsAction,
  saveServiceProfileAction,
} from "@/app/actions/scheduling";
import { formatDateKeyLong, formatTimeLabel, minutesOfDay, toDateKey, type DateKey } from "@/lib/time/zoned";
import type {
  ResourceSummary,
  SchedulingSettingsData,
  ServiceOption,
  WeeklyWindow,
} from "@/lib/modules/scheduling/domain/scheduling.types";
import { SchedulingShell } from "../SchedulingShell";
import ui from "../scheduling.module.css";
import styles from "./settings.module.css";
import { firstTemplateError, MessageTemplatesEditor } from "./MessageTemplatesEditor";
import { WeeklyHoursEditor } from "./WeeklyHoursEditor";

export interface AgendaSettingsProps {
  settings: SchedulingSettingsData & { subjectKind: string | null };
  storeRules: WeeklyWindow[];
  businessHours: WeeklyWindow[];
  rulesByResource: Record<string, WeeklyWindow[]>;
  resources: ResourceSummary[];
  services: ServiceOption[];
  blocks: { id: string; resourceId: string | null; startsAt: string; endsAt: string; reason: string | null }[];
  timeZone: string;
  today: DateKey;
  publicUrl: string;
  whatsappEnabled: boolean;
  storeWhatsapp: string | null;
  storeName: string;
  storeAddress: string | null;
  /** The store keeps files of what it serves (pets) */
  hasSubject: boolean;
}

type Tab = "booking" | "hours" | "team" | "services" | "blocks" | "reminders";

const TABS: { id: Tab; label: string }[] = [
  { id: "booking", label: "Reservas" },
  { id: "hours", label: "Horarios" },
  { id: "blocks", label: "Bloqueos" },
  { id: "services", label: "Servicios" },
  { id: "team", label: "Equipo" },
  { id: "reminders", label: "WhatsApp" },
];

export function AgendaSettingsClient(props: AgendaSettingsProps) {
  return (
    <SchedulingShell>
      <SettingsInner {...props} />
    </SchedulingShell>
  );
}

function SettingsInner(props: AgendaSettingsProps) {
  const [tab, setTab] = useState<Tab>("booking");
  const [dirty, setDirty] = useState(false);

  // Leaving the page with unsaved changes asks the browser to confirm
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const openTab = (next: Tab) => {
    if (next === tab) return;
    if (dirty) {
      toast.warning("Guarda o descarta los cambios antes de cambiar de sección");
      return;
    }
    setTab(next);
  };

  return (
    <div className={ui.pageNarrow}>
      <header className={ui.pageHeader}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Link href="/dashboard/agenda" className={ui.iconBtnGhost} aria-label="Volver a la agenda">
            <ArrowLeft size={18} />
          </Link>
          <h1 className={ui.title}>Configurar agenda</h1>
        </div>
      </header>

      <div className={styles.tabs} role="tablist" aria-label="Secciones">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            className={styles.tab}
            onClick={() => openTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === "booking" && <BookingSection {...props} onDirty={setDirty} />}
        {tab === "hours" && <HoursSection {...props} onDirty={setDirty} />}
        {tab === "blocks" && <BlocksSection {...props} />}
        {tab === "services" && <ServicesSection {...props} />}
        {tab === "team" && <TeamSection {...props} />}
        {tab === "reminders" && <RemindersSection {...props} onDirty={setDirty} />}
      </div>
    </div>
  );
}

type DirtyProps = { onDirty: (dirty: boolean) => void };

/** Draft state with a saved baseline, so the save bar shows only real changes. */
function useDraft<T extends object>(initial: T, onDirty: (dirty: boolean) => void) {
  const [baseline, setBaseline] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const dirty = JSON.stringify(draft) !== JSON.stringify(baseline);
  useEffect(() => onDirty(dirty), [dirty, onDirty]);
  useEffect(() => () => onDirty(false), [onDirty]);
  return {
    draft,
    dirty,
    set: <K extends keyof T>(key: K, value: T[K]) => setDraft((d) => ({ ...d, [key]: value })),
    discard: () => setDraft(baseline),
    commit: () => setBaseline(draft),
    reset: (value: T) => {
      setBaseline(value);
      setDraft(value);
    },
  };
}

function SaveBar({ dirty, pending, onSave, onDiscard }: { dirty: boolean; pending: boolean; onSave: () => void; onDiscard: () => void }) {
  if (!dirty) return null;
  return (
    <div className={styles.saveBar} role="region" aria-label="Cambios sin guardar">
      <span>Tienes cambios sin guardar</span>
      <div className={styles.saveBarActions}>
        <button type="button" className={ui.btnGhost} onClick={onDiscard} disabled={pending}>
          Descartar
        </button>
        <button type="button" className={ui.btnPrimary} onClick={onSave} disabled={pending}>
          {pending ? "Guardando…" : "Guardar cambios"}
        </button>
      </div>
    </div>
  );
}

function useSave() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const save = (fn: () => Promise<{ success: boolean; message?: string }>, ok = "Cambios guardados", after?: () => void) =>
    startTransition(async () => {
      const res = await fn();
      if (res.success) {
        toast.success(ok);
        after?.();
        router.refresh();
      } else {
        toast.error(("message" in res && res.message) || "No se pudo guardar");
      }
    });
  return { isPending, save };
}

// ─── Booking ─────────────────────────────────────────────────────────────────

const NOTICE_OPTIONS = [
  { value: 0, label: "Sin mínimo" },
  { value: 60, label: "1 hora" },
  { value: 120, label: "2 horas" },
  { value: 240, label: "4 horas" },
  { value: 720, label: "12 horas" },
  { value: 1440, label: "1 día" },
  { value: 2880, label: "2 días" },
];

function BookingSection({ settings, publicUrl, onDirty }: AgendaSettingsProps & DirtyProps) {
  const { draft, set, dirty, discard, commit } = useDraft(
    {
      mode: settings.bookingMode,
      confirmation: settings.publicConfirmation,
      notice: settings.minNoticeMinutes,
      advance: settings.maxAdvanceDays,
      step: settings.slotStepMin,
      note: settings.publicNote ?? "",
      isPet: settings.subjectKind === "PET",
    },
    onDirty
  );
  const { isPending, save } = useSave();
  const { mode, confirmation, notice, advance, step, note, isPet } = draft;

  return (
    <div className={ui.card} style={{ marginTop: 16 }}>
      <div className={ui.section}>
        <h2 className={ui.cardTitle}>¿Quién agenda?</h2>
        <div className={styles.optionCards} role="radiogroup" aria-label="Modo de reserva">
          <label className={styles.optionCard}>
            <input type="radio" name="mode" checked={mode === "INTERNAL"} onChange={() => set("mode", "INTERNAL")} />
            <span>
              <span className={styles.optionTitle}>Solo mi equipo</span>
              <span className={styles.optionDesc}>Las citas se crean desde el panel. Tus clientes siguen escribiendo por WhatsApp.</span>
            </span>
          </label>
          <label className={styles.optionCard}>
            <input type="radio" name="mode" checked={mode === "PUBLIC"} onChange={() => set("mode", "PUBLIC")} />
            <span>
              <span className={styles.optionTitle}>También mis clientes</span>
              <span className={styles.optionDesc}>Reservan en tu página eligiendo servicio, día y hora libre.</span>
            </span>
          </label>
        </div>
      </div>

      {mode === "PUBLIC" && (
        <>
          <div className={ui.section}>
            <span className={ui.label}>Enlace de reservas</span>
            <div className={styles.linkBox}>
              <code>{publicUrl}</code>
              <button
                type="button"
                className={ui.btnGhost}
                onClick={() => navigator.clipboard.writeText(publicUrl).then(() => toast.success("Enlace copiado"))}
              >
                <Copy size={15} aria-hidden="true" /> Copiar
              </button>
            </div>
          </div>

          <div className={ui.section}>
            <span className={ui.label}>Cuando un cliente reserva</span>
            <div className={styles.optionCards} role="radiogroup" aria-label="Confirmación">
              <label className={styles.optionCard}>
                <input type="radio" name="confirm" checked={confirmation === "REQUEST"} onChange={() => set("confirmation", "REQUEST")} />
                <span>
                  <span className={styles.optionTitle}>Yo la apruebo</span>
                  <span className={styles.optionDesc}>Queda «por confirmar» y aparece en tu agenda para aprobarla.</span>
                </span>
              </label>
              <label className={styles.optionCard}>
                <input type="radio" name="confirm" checked={confirmation === "INSTANT"} onChange={() => set("confirmation", "INSTANT")} />
                <span>
                  <span className={styles.optionTitle}>Se confirma sola</span>
                  <span className={styles.optionDesc}>Si la hora está libre, queda confirmada de inmediato.</span>
                </span>
              </label>
            </div>
          </div>

          <div className={ui.row}>
            <label className={ui.field}>
              <span className={ui.label}>Anticipación mínima</span>
              <select className={ui.select} value={notice} onChange={(e) => set("notice", Number(e.target.value))}>
                {NOTICE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            <label className={ui.field}>
              <span className={ui.label}>Reservas hasta</span>
              <select className={ui.select} value={advance} onChange={(e) => set("advance", Number(e.target.value))}>
                {[7, 14, 21, 30, 60, 90].map((d) => (
                  <option key={d} value={d}>
                    {d} días adelante
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className={ui.field}>
            <span className={ui.label}>Mensaje para tus clientes (opcional)</span>
            <textarea
              className={ui.textarea}
              value={note}
              maxLength={300}
              onChange={(e) => set("note", e.target.value)}
              placeholder="Ej. Llega 10 minutos antes. Si tu mascota es nerviosa, cuéntanos."
            />
          </label>
        </>
      )}

      <label className={ui.field}>
        <span className={ui.label}>Intervalo entre horas</span>
        <select className={ui.select} value={step} onChange={(e) => set("step", Number(e.target.value))} style={{ maxWidth: 240 }}>
          {[15, 20, 30, 45, 60].map((m) => (
            <option key={m} value={m}>
              Cada {m} minutos
            </option>
          ))}
        </select>
        <span className={ui.hint}>Define qué horas se ofrecen: 9:00, 9:30, 10:00…</span>
      </label>

      <label className={ui.checkRow}>
        <input type="checkbox" checked={isPet} onChange={(e) => set("isPet", e.target.checked)} />
        <span>
          Atiendo mascotas
          <span className={ui.hint} style={{ display: "block" }}>
            Cada cliente tendrá fichas de sus mascotas (especie, raza, tamaño, cuidados).
          </span>
        </span>
      </label>

      <SaveBar
        dirty={dirty}
        pending={isPending}
        onDiscard={discard}
        onSave={() =>
          save(
            () =>
              saveSchedulingSettingsAction({
                bookingMode: mode,
                publicConfirmation: confirmation,
                minNoticeMinutes: notice,
                maxAdvanceDays: advance,
                slotStepMin: step,
                publicNote: note,
                subjectKind: isPet ? "PET" : null,
              }),
            "Cambios guardados",
            commit
          )
        }
      />
    </div>
  );
}

// ─── Hours ───────────────────────────────────────────────────────────────────

function HoursSection({ storeRules, businessHours, resources, rulesByResource, onDirty }: AgendaSettingsProps & DirtyProps) {
  const [target, setTarget] = useState<string>("store");
  const initialFor = (key: string) =>
    key === "store" ? (storeRules.length ? storeRules : businessHours) : rulesByResource[key] ?? [];
  const { draft, set, dirty, discard, commit, reset } = useDraft({ windows: initialFor("store") }, onDirty);
  const { isPending, save } = useSave();
  const resourceTarget = target !== "store";

  return (
    <div className={ui.card} style={{ marginTop: 16 }}>
      <div className={ui.cardHeader}>
        <div>
          <h2 className={ui.cardTitle}>Horario de atención</h2>
          <p className={ui.subtitle}>
            {resourceTarget
              ? "Horario propio de este profesional. Déjalo vacío para usar el horario general."
              : "Horas en las que se pueden agendar citas. Usa dos franjas para cerrar al almuerzo."}
          </p>
        </div>
      </div>

      {resources.length > 1 && (
        <label className={ui.field} style={{ maxWidth: 320 }}>
          <span className={ui.label}>Aplicar a</span>
          <select
            className={ui.select}
            value={target}
            disabled={dirty}
            title={dirty ? "Guarda o descarta los cambios primero" : undefined}
            onChange={(e) => {
              setTarget(e.target.value);
              reset({ windows: initialFor(e.target.value) });
            }}
          >
            <option value="store">Horario general</option>
            {resources.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
      )}

      {!resourceTarget && storeRules.length === 0 && businessHours.length > 0 && (
        <p className={ui.hint}>Mostrando el horario de tu tienda. Al guardar quedará como horario de la agenda.</p>
      )}

      <WeeklyHoursEditor value={draft.windows} onChange={(windows) => set("windows", windows)} />

      <SaveBar
        dirty={dirty}
        pending={isPending}
        onDiscard={discard}
        onSave={() => save(() => saveAvailabilityRulesAction(resourceTarget ? target : null, draft.windows), "Horario guardado", commit)}
      />
    </div>
  );
}

// ─── Blocks ──────────────────────────────────────────────────────────────────

function BlocksSection({ blocks, resources, timeZone, today }: AgendaSettingsProps) {
  const [kind, setKind] = useState<"days" | "hours">("days");
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [startTime, setStartTime] = useState("12:00");
  const [endTime, setEndTime] = useState("14:00");
  const [resourceId, setResourceId] = useState("");
  const [reason, setReason] = useState("");
  const { isPending, save } = useSave();
  const nameOf = new Map(resources.map((r) => [r.id, r.name]));

  const describe = (b: AgendaSettingsProps["blocks"][number]) => {
    const s = new Date(b.startsAt);
    const e = new Date(b.endsAt);
    const sDay = toDateKey(s, timeZone);
    const eDay = toDateKey(new Date(e.getTime() - 1), timeZone);
    const allDay = minutesOfDay(s, timeZone) === 0 && minutesOfDay(e, timeZone) === 0;
    if (allDay) return sDay === eDay ? formatDateKeyLong(sDay) : `${formatDateKeyLong(sDay)} al ${formatDateKeyLong(eDay)}`;
    return `${formatDateKeyLong(sDay)}, ${formatTimeLabel(s, timeZone)} – ${formatTimeLabel(e, timeZone)}`;
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, marginTop: 16 }}>
      <div className={ui.card}>
        <div>
          <h2 className={ui.cardTitle}>Bloquear tiempo</h2>
          <p className={ui.subtitle}>Festivos, vacaciones o una franja puntual. Nadie podrá reservar en ese tiempo.</p>
        </div>
        <div className={ui.segment} role="group" aria-label="Tipo de bloqueo" style={{ alignSelf: "flex-start" }}>
          <button type="button" aria-pressed={kind === "days"} onClick={() => setKind("days")}>
            Días completos
          </button>
          <button type="button" aria-pressed={kind === "hours"} onClick={() => setKind("hours")}>
            Unas horas
          </button>
        </div>
        <div className={ui.row}>
          <label className={ui.field}>
            <span className={ui.label}>{kind === "days" ? "Desde" : "Día"}</span>
            <input className={ui.input} type="date" min={today} value={fromDate} onChange={(e) => {
              setFromDate(e.target.value);
              if (toDate < e.target.value) setToDate(e.target.value);
            }} />
          </label>
          {kind === "days" ? (
            <label className={ui.field}>
              <span className={ui.label}>Hasta</span>
              <input className={ui.input} type="date" min={fromDate} value={toDate} onChange={(e) => setToDate(e.target.value)} />
            </label>
          ) : (
            <>
              <label className={ui.field}>
                <span className={ui.label}>De</span>
                <input className={ui.input} type="time" step={900} value={startTime} onChange={(e) => setStartTime(e.target.value)} />
              </label>
              <label className={ui.field}>
                <span className={ui.label}>A</span>
                <input className={ui.input} type="time" step={900} value={endTime} onChange={(e) => setEndTime(e.target.value)} />
              </label>
            </>
          )}
        </div>
        <div className={ui.row}>
          {resources.length > 1 && (
            <label className={ui.field}>
              <span className={ui.label}>Aplica a</span>
              <select className={ui.select} value={resourceId} onChange={(e) => setResourceId(e.target.value)}>
                <option value="">Todo el negocio</option>
                {resources.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className={ui.field}>
            <span className={ui.label}>Motivo (opcional)</span>
            <input className={ui.input} value={reason} maxLength={120} onChange={(e) => setReason(e.target.value)} placeholder="Ej. Festivo" />
          </label>
        </div>
        <button
          type="button"
          className={ui.btnPrimary}
          style={{ alignSelf: "flex-start" }}
          disabled={isPending}
          onClick={() =>
            save(
              () =>
                createBlockAction({
                  resourceId: resourceId || null,
                  fromDate,
                  toDate: kind === "days" ? toDate : fromDate,
                  startTime: kind === "hours" ? startTime : null,
                  endTime: kind === "hours" ? endTime : null,
                  reason,
                }),
              "Tiempo bloqueado",
              () => setReason("")
            )
          }
        >
          Bloquear
        </button>
      </div>

      <div className={ui.card}>
        <h2 className={ui.cardTitle}>Próximos bloqueos</h2>
        {blocks.length === 0 ? (
          <p className={ui.hint}>No hay bloqueos programados.</p>
        ) : (
          <div className={ui.list}>
            {blocks.map((b) => (
              <div key={b.id} className={styles.blockRow}>
                <div className={ui.listMain}>
                  <span className={`${ui.listTitle} ${ui.sentence}`}>
                    {describe(b)}
                  </span>
                  <span className={ui.listMeta}>
                    {[b.reason, b.resourceId ? nameOf.get(b.resourceId) : resources.length > 1 ? "Todo el negocio" : null]
                      .filter(Boolean)
                      .join(" · ") || "Bloqueado"}
                  </span>
                </div>
                <button
                  type="button"
                  className={ui.iconBtnGhost}
                  aria-label="Eliminar bloqueo"
                  disabled={isPending}
                  onClick={() => save(() => deleteBlockAction(b.id), "Bloqueo eliminado")}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Services ────────────────────────────────────────────────────────────────

function ServicesSection({ services, resources }: AgendaSettingsProps) {
  if (services.length === 0) {
    return (
      <div className={ui.card} style={{ marginTop: 16 }}>
        <div className={ui.empty}>
          No tienes servicios todavía. En Productos, crea un producto y marca su tipo como «Servicio» para poder agendarlo.
          <Link className={ui.btn} href="/dashboard/productos">
            Ir a productos
          </Link>
        </div>
      </div>
    );
  }
  return (
    <div className={ui.card} style={{ marginTop: 16 }}>
      <div>
        <h2 className={ui.cardTitle}>Duración de los servicios</h2>
        <p className={ui.subtitle}>Cuánto tiempo bloquea cada servicio en la agenda.</p>
      </div>
      {services.map((s) => (
        <ServiceEditor key={s.productId} service={s} resources={resources} />
      ))}
    </div>
  );
}

function ServiceEditor({ service, resources }: { service: ServiceOption; resources: ResourceSummary[] }) {
  const [duration, setDuration] = useState(service.durationMin);
  const [buffer, setBuffer] = useState(service.bufferAfterMin);
  const [online, setOnline] = useState(service.bookableOnline);
  const [allowed, setAllowed] = useState<string[]>(service.resourceIds);
  const [variantDurations, setVariantDurations] = useState<Record<string, number>>(service.variantDurations);
  const { isPending, save } = useSave();

  return (
    <div className={styles.serviceCard}>
      <strong>{service.name}</strong>
      <div className={styles.serviceGrid}>
        <label className={ui.field}>
          <span className={ui.label}>Duración (min)</span>
          <input className={ui.input} type="number" min={5} max={720} step={5} value={duration} onChange={(e) => setDuration(Number(e.target.value))} />
        </label>
        <label className={ui.field}>
          <span className={ui.label}>Descanso después</span>
          <input className={ui.input} type="number" min={0} max={240} step={5} value={buffer} onChange={(e) => setBuffer(Number(e.target.value))} />
        </label>
        {service.variants.map((v) => (
          <label key={v.id} className={ui.field}>
            <span className={ui.label}>{v.name} (min)</span>
            <input
              className={ui.input}
              type="number"
              min={5}
              max={720}
              step={5}
              placeholder={String(duration)}
              value={variantDurations[v.id] ?? ""}
              onChange={(e) => setVariantDurations((p) => ({ ...p, [v.id]: Number(e.target.value) }))}
            />
          </label>
        ))}
      </div>
      {resources.length > 1 && (
        <div className={ui.field}>
          <span className={ui.label}>Quién lo presta</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {resources.map((r) => (
              <button
                key={r.id}
                type="button"
                className={ui.chip}
                aria-pressed={allowed.length === 0 || allowed.includes(r.id)}
                onClick={() => {
                  const base = allowed.length === 0 ? resources.map((x) => x.id) : allowed;
                  const next = base.includes(r.id) ? base.filter((id) => id !== r.id) : [...base, r.id];
                  setAllowed(next.length === resources.length ? [] : next);
                }}
              >
                {r.name}
              </button>
            ))}
          </div>
        </div>
      )}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <label className={ui.checkRow}>
          <input type="checkbox" checked={online} onChange={(e) => setOnline(e.target.checked)} />
          <span>Se puede reservar en línea</span>
        </label>
        <button
          type="button"
          className={ui.btn}
          disabled={isPending}
          onClick={() =>
            save(
              () =>
                saveServiceProfileAction({
                  productId: service.productId,
                  durationMin: duration,
                  bufferAfterMin: buffer,
                  bookableOnline: online,
                  resourceIds: allowed,
                  variantDurations,
                }),
              "Servicio guardado"
            )
          }
        >
          {isPending ? "Guardando…" : "Guardar"}
        </button>
      </div>
    </div>
  );
}

// ─── Team ────────────────────────────────────────────────────────────────────

function TeamSection({ resources }: AgendaSettingsProps) {
  const [adding, setAdding] = useState(false);
  return (
    <div className={ui.card} style={{ marginTop: 16 }}>
      <div className={ui.cardHeader}>
        <div>
          <h2 className={ui.cardTitle}>Profesionales y espacios</h2>
          <p className={ui.subtitle}>Cada profesional tiene su propia columna en la agenda.</p>
        </div>
        {!adding && (
          <button type="button" className={ui.btn} onClick={() => setAdding(true)}>
            <Plus size={15} aria-hidden="true" /> Agregar
          </button>
        )}
      </div>
      {resources.map((r) => (
        <ResourceEditor key={r.id} resource={r} />
      ))}
      {adding && <ResourceEditor resource={null} onDone={() => setAdding(false)} />}
    </div>
  );
}

const PALETTE = ["#4F46E5", "#0284C7", "#0D9488", "#D97706", "#E11D48", "#16A34A", "#475569"];

function ResourceEditor({ resource, onDone }: { resource: ResourceSummary | null; onDone?: () => void }) {
  const [name, setName] = useState(resource?.name ?? "");
  const [color, setColor] = useState(resource?.color ?? PALETTE[1]);
  const [active, setActive] = useState(resource?.isActive ?? true);
  const { isPending, save } = useSave();
  return (
    <div className={styles.resourceRow}>
      <input className={styles.colorInput} type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Color" />
      <input className={ui.input} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Ana (groomer) o Sala 1" aria-label="Nombre" />
      <label className={ui.checkRow} style={{ alignItems: "center" }}>
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
        <span>Activo</span>
      </label>
      <button
        type="button"
        className={resource ? ui.btn : ui.btnPrimary}
        disabled={isPending || name.trim().length < 2}
        onClick={() =>
          save(
            () => saveResourceAction({ id: resource?.id, name, color, isActive: active, sortOrder: resource?.sortOrder ?? 0 }),
            resource ? "Guardado" : "Agregado",
            onDone
          )
        }
      >
        {resource ? "Guardar" : "Agregar"}
      </button>
    </div>
  );
}

// ─── Reminders ───────────────────────────────────────────────────────────────

function RemindersSection({
  settings,
  whatsappEnabled,
  storeWhatsapp,
  storeName,
  storeAddress,
  hasSubject,
  publicUrl,
  timeZone,
  today,
  onDirty,
}: AgendaSettingsProps & DirtyProps) {
  const { draft, set, dirty, discard, commit } = useDraft(
    {
      notifyOnRequest: settings.notifyOnRequest,
      notifyOnConfirm: settings.notifyOnConfirm,
      notifyOnCancel: settings.notifyOnCancel,
      customerReminder: settings.customerReminder,
      digest: settings.businessDigest,
      hour: settings.reminderHour,
      digestPhone: settings.digestPhone ?? "",
      messageTemplates: settings.messageTemplates,
    },
    onDirty
  );
  const { isPending, save } = useSave();

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, marginTop: 16 }}>
      {!whatsappEnabled && (
        <p className={styles.notice}>
          Los mensajes automáticos aún no están activos para tu tienda. Puedes dejarlos configurados; empezarán a
          enviarse cuando se active el módulo de WhatsApp.
        </p>
      )}

      <div className={ui.card}>
        <div>
          <h2 className={ui.cardTitle}>Mensajes al instante</h2>
          <p className={ui.subtitle}>Tu cliente recibe un WhatsApp corto en cada paso de su cita.</p>
        </div>
        <label className={ui.checkRow}>
          <input type="checkbox" checked={draft.notifyOnRequest} onChange={(e) => set("notifyOnRequest", e.target.checked)} />
          <span>
            Cuando reserva en línea y la cita queda por confirmar
            <span className={ui.hint} style={{ display: "block" }}>
              «Recibimos tu solicitud… te escribimos apenas la confirmemos».
            </span>
          </span>
        </label>
        <label className={ui.checkRow}>
          <input type="checkbox" checked={draft.notifyOnConfirm} onChange={(e) => set("notifyOnConfirm", e.target.checked)} />
          <span>
            Cuando confirmas su cita
            <span className={ui.hint} style={{ display: "block" }}>
              Recibe el mensaje y, enseguida, un evento para añadir la cita a su calendario. También al reservar, si las
              citas en línea se confirman solas.
            </span>
          </span>
        </label>
        <label className={ui.checkRow}>
          <input type="checkbox" checked={draft.notifyOnCancel} onChange={(e) => set("notifyOnCancel", e.target.checked)} />
          <span>Cuando cancelas su cita</span>
        </label>
      </div>

      <div className={ui.card}>
        <div>
          <h2 className={ui.cardTitle}>Recordatorios</h2>
          <p className={ui.subtitle}>Cada cliente recibe uno solo por cita, siempre entre las 7:00 a. m. y las 9:00 p. m.</p>
        </div>
        <div className={ui.row}>
          <label className={ui.field}>
            <span className={ui.label}>A cada cliente</span>
            <select
              className={ui.select}
              value={draft.customerReminder}
              onChange={(e) => set("customerReminder", e.target.value as typeof draft.customerReminder)}
            >
              <option value="DAY_BEFORE">24 horas antes de su cita</option>
              <option value="SAME_DAY">2 horas antes de su cita</option>
              <option value="NONE">No enviar</option>
            </select>
          </label>
          <label className={ui.field}>
            <span className={ui.label}>Resumen para el negocio</span>
            <select className={ui.select} value={draft.digest} onChange={(e) => set("digest", e.target.value as typeof draft.digest)}>
              <option value="NEXT_DAY">Cada día, las citas de mañana</option>
              <option value="TODAY">Cada día, las citas de hoy</option>
              <option value="WEEK">Los lunes, las citas de la semana</option>
              <option value="NONE">No enviar</option>
            </select>
          </label>
        </div>
        <div className={ui.row}>
          <label className={ui.field}>
            <span className={ui.label}>Hora del resumen</span>
            <select className={ui.select} value={draft.hour} onChange={(e) => set("hour", Number(e.target.value))}>
              {Array.from({ length: 17 }, (_, i) => i + 5).map((h) => (
                <option key={h} value={h}>
                  {h === 12 ? "12:00 m." : h < 12 ? `${h}:00 a. m.` : `${h - 12}:00 p. m.`}
                </option>
              ))}
            </select>
          </label>
          <label className={ui.field}>
            <span className={ui.label}>WhatsApp para el resumen</span>
            <input
              className={ui.input}
              inputMode="tel"
              value={draft.digestPhone}
              onChange={(e) => set("digestPhone", e.target.value)}
              placeholder={storeWhatsapp ? `+${storeWhatsapp} (el de la tienda)` : "300 123 4567"}
            />
          </label>
        </div>
        <p className={ui.hint}>
          {draft.customerReminder === "DAY_BEFORE" &&
            "Si reserva con menos de 24 horas de anticipación, se le recuerda 2 horas antes. "}
          Solo reciben mensajes los clientes que aceptaron WhatsApp en su ficha.
        </p>
      </div>

      <MessageTemplatesEditor
        value={draft.messageTemplates}
        onChange={(templates) => set("messageTemplates", templates)}
        storeName={storeName}
        storeAddress={storeAddress}
        hasSubject={hasSubject}
        sampleManageUrl={settings.bookingMode === "PUBLIC" ? publicUrl.replace(/\/agendar$/, "/cita/a1b2c3") : null}
        timeZone={timeZone}
        today={today}
      />

      <SaveBar
        dirty={dirty}
        pending={isPending}
        onDiscard={discard}
        onSave={() => {
          const templateProblem = firstTemplateError(draft.messageTemplates);
          if (templateProblem) {
            toast.error(templateProblem);
            return;
          }
          save(
            () =>
              saveSchedulingSettingsAction({
                notifyOnRequest: draft.notifyOnRequest,
                notifyOnConfirm: draft.notifyOnConfirm,
                notifyOnCancel: draft.notifyOnCancel,
                customerReminder: draft.customerReminder,
                businessDigest: draft.digest,
                reminderHour: draft.hour,
                digestPhone: draft.digestPhone.trim() || null,
                messageTemplates: draft.messageTemplates,
              }),
            "Cambios guardados",
            commit
          );
        }}
      />
    </div>
  );
}
