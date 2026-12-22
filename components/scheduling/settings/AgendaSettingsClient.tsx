"use client";

import React, { useState, useTransition } from "react";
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
import { SchedulingShell, ThemeToggle } from "../SchedulingShell";
import ui from "../scheduling.module.css";
import styles from "./settings.module.css";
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
}

type Tab = "booking" | "hours" | "team" | "services" | "blocks" | "reminders";

const TABS: { id: Tab; label: string }[] = [
  { id: "booking", label: "Reservas" },
  { id: "hours", label: "Horarios" },
  { id: "blocks", label: "Bloqueos" },
  { id: "services", label: "Servicios" },
  { id: "team", label: "Equipo" },
  { id: "reminders", label: "Recordatorios" },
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
  return (
    <div className={ui.pageNarrow}>
      <header className={ui.pageHeader}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Link href="/dashboard/agenda" className={ui.iconBtnGhost} aria-label="Volver a la agenda">
            <ArrowLeft size={18} />
          </Link>
          <div>
            <h1 className={ui.title}>Configurar agenda</h1>
          </div>
        </div>
        <ThemeToggle />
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
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === "booking" && <BookingSection {...props} />}
        {tab === "hours" && <HoursSection {...props} />}
        {tab === "blocks" && <BlocksSection {...props} />}
        {tab === "services" && <ServicesSection {...props} />}
        {tab === "team" && <TeamSection {...props} />}
        {tab === "reminders" && <RemindersSection {...props} />}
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

function BookingSection({ settings, publicUrl }: AgendaSettingsProps) {
  const [mode, setMode] = useState(settings.bookingMode);
  const [confirmation, setConfirmation] = useState(settings.publicConfirmation);
  const [notice, setNotice] = useState(settings.minNoticeMinutes);
  const [advance, setAdvance] = useState(settings.maxAdvanceDays);
  const [step, setStep] = useState(settings.slotStepMin);
  const [note, setNote] = useState(settings.publicNote ?? "");
  const [isPet, setIsPet] = useState(settings.subjectKind === "PET");
  const { isPending, save } = useSave();

  return (
    <div className={ui.card} style={{ marginTop: 16 }}>
      <div className={ui.section}>
        <h2 className={ui.cardTitle}>¿Quién agenda?</h2>
        <div className={styles.optionCards} role="radiogroup" aria-label="Modo de reserva">
          <label className={styles.optionCard}>
            <input type="radio" name="mode" checked={mode === "INTERNAL"} onChange={() => setMode("INTERNAL")} />
            <span>
              <span className={styles.optionTitle}>Solo mi equipo</span>
              <span className={styles.optionDesc}>Las citas se crean desde el panel. Tus clientes siguen escribiendo por WhatsApp.</span>
            </span>
          </label>
          <label className={styles.optionCard}>
            <input type="radio" name="mode" checked={mode === "PUBLIC"} onChange={() => setMode("PUBLIC")} />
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
                <input type="radio" name="confirm" checked={confirmation === "REQUEST"} onChange={() => setConfirmation("REQUEST")} />
                <span>
                  <span className={styles.optionTitle}>Yo la apruebo</span>
                  <span className={styles.optionDesc}>Queda «por confirmar» y aparece en tu agenda para aprobarla.</span>
                </span>
              </label>
              <label className={styles.optionCard}>
                <input type="radio" name="confirm" checked={confirmation === "INSTANT"} onChange={() => setConfirmation("INSTANT")} />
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
              <select className={ui.select} value={notice} onChange={(e) => setNotice(Number(e.target.value))}>
                {NOTICE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            <label className={ui.field}>
              <span className={ui.label}>Reservas hasta</span>
              <select className={ui.select} value={advance} onChange={(e) => setAdvance(Number(e.target.value))}>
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
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ej. Llega 10 minutos antes. Si tu mascota es nerviosa, cuéntanos."
            />
          </label>
        </>
      )}

      <label className={ui.field}>
        <span className={ui.label}>Intervalo entre horas</span>
        <select className={ui.select} value={step} onChange={(e) => setStep(Number(e.target.value))} style={{ maxWidth: 240 }}>
          {[15, 20, 30, 45, 60].map((m) => (
            <option key={m} value={m}>
              Cada {m} minutos
            </option>
          ))}
        </select>
        <span className={ui.hint}>Define qué horas se ofrecen: 9:00, 9:30, 10:00…</span>
      </label>

      <label className={ui.checkRow}>
        <input type="checkbox" checked={isPet} onChange={(e) => setIsPet(e.target.checked)} />
        <span>
          Atiendo mascotas
          <span className={ui.hint} style={{ display: "block" }}>
            Cada cliente tendrá fichas de sus mascotas (especie, raza, tamaño, cuidados).
          </span>
        </span>
      </label>

      <div className={styles.stickySave}>
        <button
          type="button"
          className={ui.btnPrimary}
          disabled={isPending}
          onClick={() =>
            save(() =>
              saveSchedulingSettingsAction({
                bookingMode: mode,
                publicConfirmation: confirmation,
                minNoticeMinutes: notice,
                maxAdvanceDays: advance,
                slotStepMin: step,
                publicNote: note,
                subjectKind: isPet ? "PET" : null,
              })
            )
          }
        >
          {isPending ? "Guardando…" : "Guardar"}
        </button>
      </div>
    </div>
  );
}

// ─── Hours ───────────────────────────────────────────────────────────────────

function HoursSection({ storeRules, businessHours, resources, rulesByResource }: AgendaSettingsProps) {
  const [target, setTarget] = useState<string>("store");
  const initialFor = (key: string) =>
    key === "store" ? (storeRules.length ? storeRules : businessHours) : rulesByResource[key] ?? [];
  const [windows, setWindows] = useState<WeeklyWindow[]>(initialFor("store"));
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
            onChange={(e) => {
              setTarget(e.target.value);
              setWindows(initialFor(e.target.value));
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

      <WeeklyHoursEditor value={windows} onChange={setWindows} />

      <div className={styles.stickySave}>
        <button
          type="button"
          className={ui.btnPrimary}
          disabled={isPending}
          onClick={() => save(() => saveAvailabilityRulesAction(resourceTarget ? target : null, windows), "Horario guardado")}
        >
          {isPending ? "Guardando…" : "Guardar horario"}
        </button>
      </div>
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
                  <span className={ui.listTitle} style={{ textTransform: "capitalize" }}>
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
        <p className={ui.subtitle}>Cuánto ocupa cada servicio en la agenda y si tus clientes pueden reservarlo en línea.</p>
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
          <p className={ui.subtitle}>Cada uno tiene su columna en la agenda; dos citas pueden ir a la misma hora si son de personas distintas.</p>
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

const PALETTE = ["#0F3D24", "#F25C19", "#0369A1", "#7C3AED", "#B45309", "#BE185D", "#15803D"];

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

function RemindersSection({ settings, whatsappEnabled, storeWhatsapp }: AgendaSettingsProps) {
  const [customerReminder, setCustomerReminder] = useState(settings.customerReminder);
  const [digest, setDigest] = useState(settings.businessDigest);
  const [hour, setHour] = useState(settings.reminderHour);
  const [digestPhone, setDigestPhone] = useState(settings.digestPhone ?? "");
  const { isPending, save } = useSave();

  return (
    <div className={ui.card} style={{ marginTop: 16 }}>
      <div>
        <h2 className={ui.cardTitle}>Recordatorios por WhatsApp</h2>
        <p className={ui.subtitle}>Se envían una vez al día, a la hora que elijas (hora de Colombia).</p>
      </div>
      {!whatsappEnabled && (
        <p className={styles.notice}>
          Los recordatorios automáticos aún no están activos para tu tienda. Puedes dejarlos configurados; empezarán a
          enviarse cuando se active el módulo de WhatsApp.
        </p>
      )}
      <div className={ui.row}>
        <label className={ui.field}>
          <span className={ui.label}>A cada cliente</span>
          <select className={ui.select} value={customerReminder} onChange={(e) => setCustomerReminder(e.target.value as typeof customerReminder)}>
            <option value="DAY_BEFORE">El día anterior a su cita</option>
            <option value="SAME_DAY">El mismo día de la cita</option>
            <option value="NONE">No enviar</option>
          </select>
        </label>
        <label className={ui.field}>
          <span className={ui.label}>Resumen para el negocio</span>
          <select className={ui.select} value={digest} onChange={(e) => setDigest(e.target.value as typeof digest)}>
            <option value="NEXT_DAY">Cada día, las citas de mañana</option>
            <option value="TODAY">Cada día, las citas de hoy</option>
            <option value="WEEK">Los lunes, las citas de la semana</option>
            <option value="NONE">No enviar</option>
          </select>
        </label>
      </div>
      <div className={ui.row}>
        <label className={ui.field}>
          <span className={ui.label}>Hora de envío</span>
          <select className={ui.select} value={hour} onChange={(e) => setHour(Number(e.target.value))}>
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
            value={digestPhone}
            onChange={(e) => setDigestPhone(e.target.value)}
            placeholder={storeWhatsapp ? `+${storeWhatsapp} (el de la tienda)` : "300 123 4567"}
          />
        </label>
      </div>
      <p className={ui.hint}>Solo reciben recordatorio los clientes que aceptaron mensajes por WhatsApp.</p>
      <div className={styles.stickySave}>
        <button
          type="button"
          className={ui.btnPrimary}
          disabled={isPending}
          onClick={() =>
            save(() =>
              saveSchedulingSettingsAction({
                customerReminder,
                businessDigest: digest,
                reminderHour: hour,
                digestPhone: digestPhone.trim() || null,
              })
            )
          }
        >
          {isPending ? "Guardando…" : "Guardar"}
        </button>
      </div>
    </div>
  );
}
