"use client";

import React, { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight, ExternalLink, Plus, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { useNow } from "@/hooks/useNow";
import { isPastDay, needsClosing, PAST_DAY_MESSAGE } from "@/lib/modules/scheduling/domain/appointment.rules";
import { getAgendaRangeAction, rescheduleAppointmentAction, undoCancellationAction } from "@/app/actions/scheduling";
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
import { visibleHours } from "@/lib/modules/scheduling/domain/visible-hours";
import { SchedulingShell, ThemeToggle } from "../SchedulingShell";
import ui from "../scheduling.module.css";
import styles from "./agenda.module.css";
import { TimeGrid, dayHeader, type GridBlock, type GridColumn } from "./TimeGrid";
import { NewAppointmentDrawer } from "./NewAppointmentDrawer";
import { AppointmentDrawer } from "./AppointmentDrawer";
import { PendingDrawer } from "./PendingDrawer";
import { isUpcoming, openCustomerWhatsApp, willNotify, type CustomerNotices } from "./customer-notice";

export interface AgendaInitialData {
  storeName: string;
  timeZone: string;
  resources: ResourceSummary[];
  services: ServiceOption[];
  windowsByResource: Record<string, WeeklyWindow[]>;
  subjectLabel: string | null;
  canManage: boolean;
  canSettings: boolean;
  canCreateCustomers: boolean;
  publicUrl: string | null;
  /** Status changes that message the customer automatically */
  customerNotices: CustomerNotices;
  initialFrom: DateKey;
  initialTo: DateKey;
  appointments: AppointmentView[];
  /** Upcoming requests waiting for approval */
  pending: AppointmentView[];
  blocks: GridBlock[];
  startHour: number;
  endHour: number;
  /** What a link from another screen asked to show on arrival */
  open?: AgendaOpenRequest;
}

export interface AgendaOpenRequest {
  appointmentId?: string;
  view?: "pending" | "list" | "new";
}

/** The cancellation notice waits longer than this on the server */
const UNDO_CANCEL_MS = 8_000;
const UNDO_MOVE_MS = 10_000;
/** Away from the drawer's buttons, which sit at the bottom right */
const TOAST_POSITION = "top-center" as const;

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
  const { timeZone, resources, canManage, open } = props;
  // "Today" comes from the live clock, not from when the page was loaded
  const now = useNow();
  const today = toDateKey(now, timeZone);
  const isMobile = useSyncExternalStore(subscribeMobile, () => window.matchMedia(MOBILE_QUERY).matches, () => false);
  const [chosenView, setView] = useState<View | null>(open?.view === "list" ? "list" : null);
  const view: View = chosenView ?? (isMobile ? "list" : resources.length > 1 ? "day" : "week");
  const [anchor, setAnchor] = useState<DateKey>(today);
  const [appointments, setAppointments] = useState<AppointmentView[]>(props.appointments);
  const [blocks, setBlocks] = useState<GridBlock[]>(props.blocks);
  const [loaded, setLoaded] = useState<{ from: DateKey; to: DateKey }>({ from: props.initialFrom, to: props.initialTo });
  const [selected, setSelected] = useState<AppointmentView | null>(
    () => (open?.appointmentId && props.appointments.find((a) => a.id === open.appointmentId)) || null
  );
  const [movedId, setMovedId] = useState<string | null>(null);
  const [pending, setPending] = useState<AppointmentView[]>(props.pending);
  const [showPending, setShowPending] = useState(open?.view === "pending" && props.pending.length > 0);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [creating, setCreating] = useState<{ day: DateKey; time: string | null; resourceId: string | null } | null>(
    open?.view === "new" && canManage ? { day: today, time: null, resourceId: null } : null
  );
  const [knownToday, setKnownToday] = useState<DateKey>(today);

  // The link's request is served once: reloading or coming back must not reopen it
  useEffect(() => {
    if (open) window.history.replaceState(null, "", window.location.pathname);
  }, [open]);

  // Midnight passed with the agenda open: follow the new day and reload the data
  if (today !== knownToday) {
    setKnownToday(today);
    if (anchor === knownToday) setAnchor(today);
    setLoaded({ from: "", to: "" });
    setFailedKey(null);
  }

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

  const hours = useMemo(
    () => visibleHours(visible, timeZone, { startHour: props.startHour, endHour: props.endHour }),
    [visible, timeZone, props.startHour, props.endHour]
  );

  // Requests whose time is over can no longer be approved in advance
  const livePending = pending.filter((a) => new Date(a.endsAt).getTime() > now.getTime());
  const toCloseCount = visible.filter((a) => needsClosing(a, now)).length;
  const activeCount = visible.filter((a) => a.status === "PENDING" || a.status === "CONFIRMED").length;

  const messageContext = { storeName: props.storeName, timeZone };

  const onCancelled = (previous: AppointmentView, appointment: AppointmentView) => {
    upsert(appointment);
    setSelected(null);
    const notified = willNotify(appointment, "cancel", props.customerNotices, now);
    const canTell = !notified && isUpcoming(appointment, now);
    toast("Cita cancelada", {
      position: TOAST_POSITION,
      duration: UNDO_CANCEL_MS,
      description: notified
        ? "Se le avisará al cliente por WhatsApp en unos segundos."
        : canTell
          ? "No se le avisó al cliente."
          : undefined,
      cancel: canTell
        ? { label: "Avisar", onClick: () => openCustomerWhatsApp(appointment, "cancelled", messageContext) }
        : undefined,
      action: { label: "Deshacer", onClick: () => undoCancel(previous) },
    });
  };

  const undoCancel = async (previous: AppointmentView) => {
    const res = await undoCancellationAction(previous.id, previous.status);
    if (!res.success) {
      toast.error(res.message);
      return;
    }
    const { appointment, customerNotified } = res.data;
    upsert(appointment);
    if (customerNotified) {
      toast.warning("La cita volvió a la agenda, pero el cliente ya recibió el aviso de cancelación.", {
        position: TOAST_POSITION,
        duration: Infinity,
        action: {
          label: "Escribirle",
          onClick: () => openCustomerWhatsApp(appointment, "appointment", messageContext),
        },
      });
    } else {
      toast.success(appointment.status === "PENDING" ? "La solicitud sigue por confirmar" : "La cita sigue en pie", {
        position: TOAST_POSITION,
      });
    }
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
    const sameDay = toDateKey(new Date(appt.startsAt), timeZone) === toDateKey(startsAt, timeZone);
    if (!sameDay && isPastDay(startsAt, now, timeZone)) {
      toast.error(PAST_DAY_MESSAGE);
      return;
    }
    upsert({ ...appt, startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), resourceId: resourceId ?? appt.resourceId });
    const res = await rescheduleAppointmentAction({
      id: appt.id,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      resourceId,
    });
    if (res.success) {
      upsert(res.data);
      announceMove(previous, res.data);
    } else {
      upsert(previous);
      toast.error(res.message);
    }
  };

  const announceMove = (previous: AppointmentView, moved: AppointmentView) => {
    const from = new Date(previous.startsAt);
    const to = new Date(moved.startsAt);
    const sameDay = toDateKey(from, timeZone) === toDateKey(to, timeZone);
    const newTime = from.getTime() !== to.getTime();
    const canTell = newTime && isUpcoming(moved, now);
    const time = formatTimeLabel(to, timeZone);
    toast.success(
      !newTime ? "Cita actualizada" : sameDay ? `Movida a las ${time}` : `Movida al ${formatDateKeyLong(toDateKey(to, timeZone))}, ${time}`,
      {
        position: TOAST_POSITION,
        duration: UNDO_MOVE_MS,
        description: canTell ? "No se le avisó al cliente." : undefined,
        cancel: canTell ? { label: "Avisar", onClick: () => openCustomerWhatsApp(moved, "moved", messageContext) } : undefined,
        // The server does not accept moves to another past day
        action:
          sameDay || !isPastDay(from, now, timeZone) ? { label: "Deshacer", onClick: () => undoMove(previous) } : undefined,
      }
    );
  };

  const undoMove = async (previous: AppointmentView) => {
    const res = await rescheduleAppointmentAction({
      id: previous.id,
      startsAt: previous.startsAt,
      endsAt: previous.endsAt,
      resourceId: previous.resourceId,
    });
    if (!res.success) {
      toast.error(res.message);
      return;
    }
    upsert(res.data);
    setSelected((current) => (current?.id === res.data.id ? res.data : current));
    toast.success("La cita volvió a su lugar", { position: TOAST_POSITION });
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
            {!loading && toCloseCount > 0 && ` · ${toCloseCount} por cerrar`}
          </p>
          {livePending.length > 0 && (
            <button type="button" className={styles.pendingChip} onClick={() => setShowPending(true)}>
              <span className={styles.pendingDot} aria-hidden="true" />
              {livePending.length} por confirmar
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
            key={range.from}
            startToday={isMobile && open?.view !== "list"}
            days={range.days}
            appointments={visible}
            resources={resources}
            timeZone={timeZone}
            today={today}
            now={now}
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
            startHour={hours.startHour}
            endHour={hours.endHour}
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
          pending={livePending}
          timeZone={timeZone}
          canManage={canManage}
          now={now}
          notices={props.customerNotices}
          onClose={() => setShowPending(false)}
          onOpen={(appointment) => {
            setShowPending(false);
            setSelected(appointment);
          }}
          onConfirmed={(appointment) => {
            upsert(appointment);
            if (livePending.length <= 1) setShowPending(false);
          }}
        />
      )}

      {creating && (
        <NewAppointmentDrawer
          timeZone={timeZone}
          today={today}
          now={now}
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
          now={now}
          storeName={props.storeName}
          subjectLabel={props.subjectLabel}
          canManage={canManage}
          notices={props.customerNotices}
          justMoved={movedId === selected.id}
          onClose={() => {
            setSelected(null);
            setMovedId(null);
          }}
          onChanged={(appointment) => {
            if (appointment.status === "CANCELLED") return onCancelled(selected, appointment);
            if (appointment.startsAt !== selected.startsAt) setMovedId(appointment.id);
            upsert(appointment);
            setSelected(appointment);
          }}
        />
      )}
    </div>
  );
}

function AgendaList({
  startToday,
  days,
  appointments,
  resources,
  timeZone,
  today,
  now,
  onSelect,
}: {
  /** Phones open on today; earlier days of the week wait behind a button */
  startToday: boolean;
  days: DateKey[];
  appointments: AppointmentView[];
  resources: ResourceSummary[];
  timeZone: string;
  today: DateKey;
  now: Date;
  onSelect: (a: AppointmentView) => void;
}) {
  const colorOf = new Map(resources.map((r) => [r.id, r.color]));
  const byDay = days.map((day) => ({
    day,
    items: appointments
      .filter((a) => toDateKey(new Date(a.startsAt), timeZone) === day)
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
  }));
  const [showEarlier, setShowEarlier] = useState(false);
  const total = byDay.reduce((n, d) => n + d.items.length, 0);
  const earlier = startToday && days.includes(today) ? byDay.filter((d) => d.day < today).reduce((n, d) => n + d.items.length, 0) : 0;
  const hideEarlier = earlier > 0 && !showEarlier;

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
      {hideEarlier && (
        <button type="button" className={ui.btn} onClick={() => setShowEarlier(true)}>
          Ver días anteriores ({earlier} cita{earlier === 1 ? "" : "s"})
        </button>
      )}
      {hideEarlier && earlier === total && (
        <div className={ui.card}>
          <div className={ui.empty}>No hay más citas esta semana.</div>
        </div>
      )}
      {byDay
        .filter((d) => d.items.length > 0 && !(hideEarlier && d.day < today))
        .map(({ day, items }) => (
          <section key={day} className={styles.listDay} aria-label={formatDateKeyLong(day)}>
            <h2 className={styles.listDayTitle}>
              {formatDateKeyLong(day)}
              {day === today && <span className={ui.badge}>Hoy</span>}
              {day < today && <span className={ui.badge}>Ya pasó</span>}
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
                  {needsClosing(a, now) ? (
                    <span className={ui.badgePENDING}>Por cerrar</span>
                  ) : (
                    <span className={ui[`badge${a.status}`]}>{APPOINTMENT_STATUS_LABELS[a.status]}</span>
                  )}
                </button>
              ))}
            </div>
          </section>
        ))}
    </div>
  );
}
