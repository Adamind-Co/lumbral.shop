"use client";

import React, { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight, ExternalLink, Plus, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { getAgendaRangeAction, rescheduleAppointmentAction, setAppointmentStatusAction } from "@/app/actions/scheduling";
import {
  addDays,
  formatDateKeyLong,
  formatInZone,
  formatTimeLabel,
  minutesToTime,
  startOfWeek,
  timeToMinutes,
  toDateKey,
  weekdayOf,
  zonedTimeToUtc,
  type DateKey,
} from "@/lib/time/zoned";
import {
  APPOINTMENT_STATUS_LABELS,
  type AppointmentView,
  type ResourceSummary,
  type ServiceOption,
  type WeeklyWindow,
} from "@/lib/modules/scheduling/domain/scheduling.types";
import { SchedulingShell, ThemeToggle } from "../SchedulingShell";
import ui from "../scheduling.module.css";
import styles from "./agenda.module.css";
import { TimeGrid, dayHeader, type GridBlock, type GridColumn } from "./TimeGrid";
import { NewAppointmentDrawer } from "./NewAppointmentDrawer";
import { AppointmentDrawer } from "./AppointmentDrawer";
import { PendingDrawer } from "./PendingDrawer";

export interface AgendaInitialData {
  storeName: string;
  timeZone: string;
  today: DateKey;
  resources: ResourceSummary[];
  services: ServiceOption[];
  windowsByResource: Record<string, WeeklyWindow[]>;
  subjectLabel: string | null;
  canManage: boolean;
  canSettings: boolean;
  canCreateCustomers: boolean;
  publicUrl: string | null;
  initialFrom: DateKey;
  initialTo: DateKey;
  appointments: AppointmentView[];
  /** Upcoming requests waiting for approval */
  pending: AppointmentView[];
  blocks: GridBlock[];
  startHour: number;
  endHour: number;
}

type View = "day" | "week" | "list";

const MOBILE_QUERY = "(max-width: 720px)";

function subscribeMobile(listener: () => void) {
  const media = window.matchMedia(MOBILE_QUERY);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

function rangeFor(view: View, anchor: DateKey): { from: DateKey; to: DateKey; days: DateKey[] } {
  if (view === "day") return { from: anchor, to: anchor, days: [anchor] };
  const from = startOfWeek(anchor);
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  return { from, to: days[6], days };
}

export function AgendaClient(props: AgendaInitialData) {
  return (
    <SchedulingShell>
      <AgendaInner {...props} />
    </SchedulingShell>
  );
}

function AgendaInner(props: AgendaInitialData) {
  const { timeZone, today, resources, canManage } = props;
  const isMobile = useSyncExternalStore(subscribeMobile, () => window.matchMedia(MOBILE_QUERY).matches, () => false);
  const [chosenView, setView] = useState<View | null>(null);
  const view: View = chosenView ?? (isMobile ? "list" : resources.length > 1 ? "day" : "week");
  const [anchor, setAnchor] = useState<DateKey>(today);
  const [appointments, setAppointments] = useState<AppointmentView[]>(props.appointments);
  const [blocks, setBlocks] = useState<GridBlock[]>(props.blocks);
  const [loaded, setLoaded] = useState<{ from: DateKey; to: DateKey }>({ from: props.initialFrom, to: props.initialTo });
  const [selected, setSelected] = useState<AppointmentView | null>(null);
  const [pending, setPending] = useState<AppointmentView[]>(props.pending);
  const [showPending, setShowPending] = useState(false);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [creating, setCreating] = useState<{ day: DateKey; time: string | null; resourceId: string | null } | null>(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const range = useMemo(() => rangeFor(view, anchor), [view, anchor]);

  // Load when the visible range leaves what we have
  const rangeKey = `${range.from}:${range.to}`;
  const inLoaded = range.from >= loaded.from && range.to <= loaded.to;
  const loading = !inLoaded && failedKey !== rangeKey;
  useEffect(() => {
    if (inLoaded || failedKey === rangeKey) return;
    const from = startOfWeek(range.from);
    const to = addDays(startOfWeek(range.to), 6);
    let cancelled = false;
    getAgendaRangeAction(from, to).then((res) => {
      if (cancelled) return;
      if (!res.success) {
        toast.error(res.message);
        setFailedKey(rangeKey);
        return;
      }
      setAppointments(res.data.appointments);
      setBlocks(res.data.blocks);
      setLoaded({ from, to });
    });
    return () => {
      cancelled = true;
    };
  }, [range.from, range.to, inLoaded, failedKey, rangeKey]);

  const step = view === "day" ? 1 : 7;
  const go = (dir: -1 | 1) => setAnchor((a) => addDays(a, dir * step));

  const rangeLabel = useMemo(() => {
    if (view === "day") return formatDateKeyLong(anchor);
    const a = zonedTimeToUtc(range.from, "12:00", timeZone);
    const b = zonedTimeToUtc(range.to, "12:00", timeZone);
    const sameMonth = range.from.slice(0, 7) === range.to.slice(0, 7);
    const left = formatInZone(a, sameMonth ? { day: "numeric" } : { day: "numeric", month: "short" }, timeZone);
    const right = formatInZone(b, { day: "numeric", month: "long", year: "numeric" }, timeZone);
    return `${left} – ${right}`;
  }, [view, anchor, range, timeZone]);

  const openWindowsFor = useCallback(
    (day: DateKey, resourceIds: string[]): [number, number][] => {
      const weekday = weekdayOf(day);
      return resourceIds.flatMap((id) =>
        (props.windowsByResource[id] ?? [])
          .filter((w) => w.dayOfWeek === weekday)
          .map((w) => [timeToMinutes(w.startTime), timeToMinutes(w.endTime)] as [number, number])
      );
    },
    [props.windowsByResource]
  );

  const columns: GridColumn[] = useMemo(() => {
    if (view === "day") {
      const { weekday, rest } = dayHeader(anchor);
      return resources.map((r) => ({
        key: `${anchor}:${r.id}`,
        day: anchor,
        resourceId: r.id,
        top: resources.length > 1 ? `${weekday} ${rest}` : weekday,
        main: resources.length > 1 ? r.name : rest,
        color: resources.length > 1 ? r.color : undefined,
        isToday: anchor === today,
      }));
    }
    return range.days.map((d) => {
      const date = zonedTimeToUtc(d, "12:00", timeZone);
      return {
        key: d,
        day: d,
        resourceId: null,
        top: formatInZone(date, { weekday: "short" }, timeZone).replace(".", ""),
        main: formatInZone(date, { day: "numeric" }, timeZone),
        isToday: d === today,
        mainIsDate: true,
        onHeaderClick: () => {
          setAnchor(d);
          setView("day");
        },
      };
    });
  }, [view, anchor, resources, range.days, today, timeZone]);

  const openWindows = useMemo(() => {
    const map: Record<string, [number, number][]> = {};
    for (const col of columns) {
      map[col.key] = openWindowsFor(col.day, col.resourceId ? [col.resourceId] : resources.map((r) => r.id));
    }
    return map;
  }, [columns, openWindowsFor, resources]);

  const visible = useMemo(() => {
    const start = zonedTimeToUtc(range.from, "00:00", timeZone).getTime();
    const end = zonedTimeToUtc(addDays(range.to, 1), "00:00", timeZone).getTime();
    // Cancelled appointments leave the agenda; they stay in the customer's history
    return appointments.filter(
      (a) => a.status !== "CANCELLED" && new Date(a.startsAt).getTime() < end && new Date(a.endsAt).getTime() > start
    );
  }, [appointments, range, timeZone]);

  const activeCount = visible.filter((a) => a.status === "PENDING" || a.status === "CONFIRMED").length;

  const onCancelled = (appointment: AppointmentView) => {
    upsert(appointment);
    setSelected(null);
    toast("Cita cancelada", {
      action: {
        label: "Deshacer",
        onClick: async () => {
          const res = await setAppointmentStatusAction(appointment.id, "CONFIRMED");
          if (res.success) upsert(res.data);
          else toast.error(res.message);
        },
      },
    });
  };

  const upsert = (appointment: AppointmentView) => {
    setPending((prev) => {
      const rest = prev.filter((a) => a.id !== appointment.id);
      if (appointment.status !== "PENDING") return rest;
      return [...rest, appointment].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    });
    setAppointments((prev) => {
      const idx = prev.findIndex((a) => a.id === appointment.id);
      if (idx === -1) return [...prev, appointment];
      const next = [...prev];
      next[idx] = appointment;
      return next;
    });
  };

  const onMove = async (appt: AppointmentView, startsAt: Date, endsAt: Date, resourceId: string | null) => {
    const previous = appt;
    upsert({ ...appt, startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), resourceId: resourceId ?? appt.resourceId });
    const res = await rescheduleAppointmentAction({
      id: appt.id,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      resourceId,
    });
    if (res.success) {
      upsert(res.data);
      toast.success(`Movida a las ${formatTimeLabel(startsAt, timeZone)}`);
    } else {
      upsert(previous);
      toast.error(res.message);
    }
  };

  return (
    <div className={ui.page}>
      <header className={ui.pageHeader}>
        <div>
          <h1 className={ui.title}>Agenda</h1>
          <p className={`${ui.subtitle} ${ui.num}`} aria-live="polite">
            {loading
              ? "Cargando…"
              : activeCount === 0
                ? view === "day"
                  ? "Sin citas este día"
                  : "Sin citas esta semana"
                : `${activeCount} cita${activeCount === 1 ? "" : "s"} ${view === "day" ? "este día" : "esta semana"}`}
          </p>
          {pending.length > 0 && (
            <button type="button" className={styles.pendingChip} onClick={() => setShowPending(true)}>
              <span className={styles.pendingDot} aria-hidden="true" />
              {pending.length} por confirmar
            </button>
          )}
        </div>
        <div className={ui.headerActions}>
          <ThemeToggle />
          {props.publicUrl && (
            <a className={ui.iconBtnGhost} href={props.publicUrl} target="_blank" rel="noopener noreferrer" aria-label="Ver página de reservas" title="Ver página de reservas">
              <ExternalLink size={17} strokeWidth={1.8} />
            </a>
          )}
          {props.canSettings && (
            <Link className={ui.btn} href="/dashboard/agenda/configuracion">
              <Settings2 size={16} aria-hidden="true" /> Configurar
            </Link>
          )}
          {canManage && (
            <button
              type="button"
              className={ui.btnPrimary}
              onClick={() => setCreating({ day: anchor < today ? today : anchor, time: null, resourceId: null })}
            >
              <Plus size={16} aria-hidden="true" /> Nueva cita
            </button>
          )}
        </div>
      </header>

      <div className={ui.controlBar}>
        <div className={ui.controlGroup}>
          <button type="button" className={ui.iconBtnGhost} onClick={() => go(-1)} aria-label={view === "day" ? "Día anterior" : "Semana anterior"}>
            <ChevronLeft size={18} />
          </button>
          <button type="button" className={ui.btnGhost} onClick={() => setAnchor(today)} disabled={anchor === today}>
            Hoy
          </button>
          <button type="button" className={ui.iconBtnGhost} onClick={() => go(1)} aria-label={view === "day" ? "Día siguiente" : "Semana siguiente"}>
            <ChevronRight size={18} />
          </button>
          <span className={ui.rangeLabel} aria-live="polite">
            {rangeLabel}
          </span>
        </div>
        <div className={ui.segment} role="group" aria-label="Vista">
          {(["day", "week", "list"] as View[]).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>
              {v === "day" ? "Día" : v === "week" ? "Semana" : "Lista"}
            </button>
          ))}
        </div>
      </div>

      {resources.length > 1 && view === "week" && (
        <div className={styles.legend} aria-label="Profesionales">
          {resources.map((r) => (
            <span key={r.id} className={styles.legendItem}>
              <span className={styles.dot} style={{ background: r.color }} aria-hidden="true" />
              {r.name}
            </span>
          ))}
        </div>
      )}

      {failedKey === rangeKey && !inLoaded ? (
        <div className={ui.card}>
          <div className={ui.empty}>
            No se pudo cargar la agenda.
            <button type="button" className={ui.btn} onClick={() => setFailedKey(null)}>
              Reintentar
            </button>
          </div>
        </div>
      ) : view === "list" ? (
        loading ? (
          <div className={styles.listSkeleton} aria-busy="true" aria-label="Cargando citas">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className={styles.skeletonBar} style={{ height: 56 }} />
            ))}
          </div>
        ) : (
          <AgendaList
            days={range.days}
            appointments={visible}
            resources={resources}
            timeZone={timeZone}
            today={today}
            onSelect={setSelected}
          />
        )
      ) : (
        <div className={styles.gridShell} aria-busy={loading}>
          <TimeGrid
            columns={columns}
            appointments={loading ? [] : visible}
            blocks={loading ? [] : blocks}
            resources={resources}
            timeZone={timeZone}
            startHour={props.startHour}
            endHour={props.endHour}
            openWindows={openWindows}
            canManage={canManage && !loading}
            now={now}
            onSelect={setSelected}
            onCreateAt={(day, minutes, resourceId) => setCreating({ day, time: minutesToTime(minutes), resourceId })}
            onMove={onMove}
          />
          {loading && (
            <div className={styles.skeletonOverlay} style={{ ["--cols" as string]: columns.length }} aria-hidden="true">
              {columns.map((c) => (
                <div key={c.key} className={styles.skeletonCol}>
                  <div className={styles.skeletonBar} />
                  <div className={styles.skeletonBar} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {showPending && (
        <PendingDrawer
          pending={pending}
          timeZone={timeZone}
          canManage={canManage}
          onClose={() => setShowPending(false)}
          onOpen={(appointment) => {
            setShowPending(false);
            setSelected(appointment);
          }}
          onConfirmed={(appointment) => {
            upsert(appointment);
            if (pending.length <= 1) setShowPending(false);
          }}
        />
      )}

      {creating && (
        <NewAppointmentDrawer
          timeZone={timeZone}
          today={today}
          resources={resources}
          services={props.services}
          subjectLabel={props.subjectLabel}
          canCreateCustomers={props.canCreateCustomers}
          initialDay={creating.day}
          initialTime={creating.time}
          initialResourceId={creating.resourceId}
          onClose={() => setCreating(null)}
          onCreated={(appointment) => {
            upsert(appointment);
            setCreating(null);
            setAnchor(toDateKey(new Date(appointment.startsAt), timeZone));
          }}
        />
      )}

      {selected && (
        <AppointmentDrawer
          key={selected.id + selected.status + selected.startsAt}
          appointment={selected}
          resources={resources}
          timeZone={timeZone}
          storeName={props.storeName}
          subjectLabel={props.subjectLabel}
          canManage={canManage}
          onClose={() => setSelected(null)}
          onChanged={(appointment) => {
            if (appointment.status === "CANCELLED") return onCancelled(appointment);
            upsert(appointment);
            setSelected(appointment);
          }}
        />
      )}
    </div>
  );
}

function AgendaList({
  days,
  appointments,
  resources,
  timeZone,
  today,
  onSelect,
}: {
  days: DateKey[];
  appointments: AppointmentView[];
  resources: ResourceSummary[];
  timeZone: string;
  today: DateKey;
  onSelect: (a: AppointmentView) => void;
}) {
  const colorOf = new Map(resources.map((r) => [r.id, r.color]));
  const byDay = days.map((day) => ({
    day,
    items: appointments
      .filter((a) => toDateKey(new Date(a.startsAt), timeZone) === day)
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
  }));
  const total = byDay.reduce((n, d) => n + d.items.length, 0);

  if (total === 0) {
    return (
      <div className={ui.card}>
        <div className={ui.empty}>
          <CalendarDays size={28} strokeWidth={1.5} aria-hidden="true" />
          No hay citas en estos días.
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {byDay
        .filter((d) => d.items.length > 0)
        .map(({ day, items }) => (
          <section key={day} className={styles.listDay} aria-label={formatDateKeyLong(day)}>
            <h2 className={styles.listDayTitle}>
              {formatDateKeyLong(day)}
              {day === today && <span className={ui.badge}>Hoy</span>}
            </h2>
            <div className={ui.list}>
              {items.map((a) => (
                <button key={a.id} type="button" className={ui.listRow} onClick={() => onSelect(a)}>
                  <span className={styles.listColor} style={{ background: colorOf.get(a.resourceId) ?? "var(--sc-primary)" }} aria-hidden="true" />
                  <span className={styles.listTime}>{formatTimeLabel(new Date(a.startsAt), timeZone)}</span>
                  <span className={ui.listMain}>
                    <span className={ui.listTitle}>
                      {a.subject ? `${a.subject.name} · ${a.customer.name}` : a.customer.name}
                    </span>
                    <span className={ui.listMeta}>{a.items.map((i) => i.name).join(", ") || "Sin servicio"}</span>
                  </span>
                  <span className={ui[`badge${a.status}`]}>{APPOINTMENT_STATUS_LABELS[a.status]}</span>
                </button>
              ))}
            </div>
          </section>
        ))}
    </div>
  );
}
