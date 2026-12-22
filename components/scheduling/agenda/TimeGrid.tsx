"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  formatDateKeyLong,
  formatTimeLabel,
  minutesOfDay,
  toDateKey,
  zonedTimeToUtc,
  minutesToTime,
  type DateKey,
} from "@/lib/time/zoned";
import type { AppointmentView, ResourceSummary } from "@/lib/modules/scheduling/domain/scheduling.types";
import styles from "./agenda.module.css";

export interface GridColumn {
  key: string;
  day: DateKey;
  resourceId: string | null;
  top: string;
  main: string;
  color?: string;
  isToday?: boolean;
  /** `main` is a day number: today gets the filled circle */
  mainIsDate?: boolean;
  /** Clicking the header switches to this day */
  onHeaderClick?: () => void;
}

export interface GridBlock {
  id: string;
  resourceId: string | null;
  startsAt: string;
  endsAt: string;
  reason: string | null;
}

interface TimeGridProps {
  columns: GridColumn[];
  appointments: AppointmentView[];
  blocks: GridBlock[];
  resources: ResourceSummary[];
  timeZone: string;
  startHour: number;
  endHour: number;
  /** Local open windows per column key, as [startMin, endMin] pairs */
  openWindows: Record<string, [number, number][]>;
  canManage: boolean;
  now: Date;
  onSelect: (appointment: AppointmentView) => void;
  onCreateAt: (day: DateKey, minutes: number, resourceId: string | null) => void;
  onMove: (appointment: AppointmentView, startsAt: Date, endsAt: Date, resourceId: string | null) => void;
}

const HOUR_PX = 64;
const PX_PER_MIN = HOUR_PX / 60;
const SNAP_MIN = 15;
const DRAG_THRESHOLD = 4;

interface DragState {
  id: string;
  mode: "move" | "resize";
  pointerId: number;
  originX: number;
  originY: number;
  origStartMin: number;
  origDuration: number;
  origCol: number;
  deltaMin: number;
  colIndex: number;
  moved: boolean;
}

function snap(minutes: number, step = SNAP_MIN) {
  return Math.round(minutes / step) * step;
}

/** Assigns side-by-side lanes to overlapping appointments within one column. */
function layoutLanes(items: { id: string; start: number; end: number }[]) {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end);
  const result = new Map<string, { lane: number; lanes: number }>();
  let cluster: typeof sorted = [];
  let clusterEnd = -1;
  const flush = () => {
    const laneEnds: number[] = [];
    const lanesOf = new Map<string, number>();
    for (const item of cluster) {
      let lane = laneEnds.findIndex((end) => end <= item.start);
      if (lane === -1) {
        lane = laneEnds.length;
        laneEnds.push(item.end);
      } else {
        laneEnds[lane] = item.end;
      }
      lanesOf.set(item.id, lane);
    }
    for (const item of cluster) result.set(item.id, { lane: lanesOf.get(item.id)!, lanes: laneEnds.length });
    cluster = [];
  };
  for (const item of sorted) {
    if (cluster.length && item.start >= clusterEnd) flush();
    cluster.push(item);
    clusterEnd = Math.max(clusterEnd, item.end);
  }
  if (cluster.length) flush();
  return result;
}

export function TimeGrid({
  columns,
  appointments,
  blocks,
  resources,
  timeZone,
  startHour,
  endHour,
  openWindows,
  canManage,
  now,
  onSelect,
  onCreateAt,
  onMove,
}: TimeGridProps) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const suppressClick = useRef(false);

  const gridMin = startHour * 60;
  const totalMin = (endHour - startHour) * 60;
  const height = totalMin * PX_PER_MIN;
  const template = `56px repeat(${columns.length}, minmax(${columns.length > 4 ? 110 : 160}px, 1fr))`;
  const colorOf = useMemo(() => new Map(resources.map((r) => [r.id, r.color])), [resources]);
  const nameOf = useMemo(() => new Map(resources.map((r) => [r.id, r.name])), [resources]);

  // Scroll to the current hour (or opening) once
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const target = Math.max(0, (minutesOfDay(now, timeZone) - gridMin - 60) * PX_PER_MIN);
    el.scrollTop = Math.min(target, el.scrollHeight);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const placed = useMemo(() => {
    return columns.map((col) => {
      const items = appointments
        .filter((a) => toDateKey(new Date(a.startsAt), timeZone) === col.day)
        .filter((a) => col.resourceId === null || a.resourceId === col.resourceId)
        .map((a) => {
          const start = minutesOfDay(new Date(a.startsAt), timeZone);
          const duration = Math.max(10, (new Date(a.endsAt).getTime() - new Date(a.startsAt).getTime()) / 60000);
          return { appt: a, id: a.id, start, end: start + duration };
        });
      const lanes = layoutLanes(items.filter((i) => i.appt.status !== "CANCELLED"));
      return { col, items, lanes };
    });
  }, [columns, appointments, timeZone]);

  const columnIndexAt = (clientX: number): number => {
    const body = bodyRef.current;
    if (!body) return 0;
    const cells = body.querySelectorAll<HTMLElement>("[data-col]");
    for (let i = 0; i < cells.length; i++) {
      const rect = cells[i].getBoundingClientRect();
      if (clientX >= rect.left && clientX < rect.right) return i;
    }
    return clientX < (cells[0]?.getBoundingClientRect().left ?? 0) ? 0 : cells.length - 1;
  };

  const startDrag = (
    event: React.PointerEvent,
    appt: AppointmentView,
    colIndex: number,
    start: number,
    end: number,
    mode: "move" | "resize"
  ) => {
    if (!canManage || event.button !== 0 || appt.status === "CANCELLED") return;
    event.stopPropagation();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    const state: DragState = {
      id: appt.id,
      mode,
      pointerId: event.pointerId,
      originX: event.clientX,
      originY: event.clientY,
      origStartMin: start,
      origDuration: end - start,
      origCol: colIndex,
      deltaMin: 0,
      colIndex,
      moved: false,
    };
    dragRef.current = state;
    setDrag(state);
  };

  const onPointerMove = (event: React.PointerEvent) => {
    const state = dragRef.current;
    if (!state || event.pointerId !== state.pointerId) return;
    const dy = event.clientY - state.originY;
    const dx = event.clientX - state.originX;
    const moved = state.moved || Math.abs(dy) > DRAG_THRESHOLD || Math.abs(dx) > DRAG_THRESHOLD;
    const next: DragState = {
      ...state,
      moved,
      deltaMin: snap(dy / PX_PER_MIN),
      colIndex: state.mode === "move" ? columnIndexAt(event.clientX) : state.origCol,
    };
    dragRef.current = next;
    setDrag(next);
  };

  const onPointerUp = (event: React.PointerEvent, appt: AppointmentView) => {
    const state = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    if (!state || event.pointerId !== state.pointerId) return;
    if (!state.moved) return; // treated as a click
    suppressClick.current = true;
    const target = columns[state.colIndex];
    if (!target) return;
    let startMin = state.origStartMin;
    let duration = state.origDuration;
    if (state.mode === "move") startMin = state.origStartMin + state.deltaMin;
    else duration = Math.max(SNAP_MIN, state.origDuration + state.deltaMin);
    startMin = Math.max(0, Math.min(startMin, 24 * 60 - duration));
    if (state.mode === "move" && state.deltaMin === 0 && state.colIndex === state.origCol) return;
    if (state.mode === "resize" && duration === state.origDuration) return;
    const startsAt = zonedTimeToUtc(target.day, minutesToTime(Math.round(startMin)), timeZone);
    const endsAt = new Date(startsAt.getTime() + duration * 60000);
    onMove(appt, startsAt, endsAt, target.resourceId ?? appt.resourceId);
  };

  const onColumnClick = (event: React.MouseEvent<HTMLDivElement>, col: GridColumn) => {
    if (!canManage) return;
    if (event.target !== event.currentTarget) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const minutes = gridMin + snap((event.clientY - rect.top) / PX_PER_MIN, 30);
    onCreateAt(col.day, Math.max(0, Math.min(minutes, 24 * 60 - 30)), col.resourceId);
  };

  const nowKey = toDateKey(now, timeZone);
  const nowMin = minutesOfDay(now, timeZone);

  return (
    <div className={styles.gridWrap}>
      <div className={styles.gridScroll} ref={scrollRef}>
        <div className={styles.gridHead} style={{ gridTemplateColumns: template }}>
          <div className={styles.headCorner} />
          {columns.map((col) => {
            const content = (
              <>
                <span className={styles.headTop}>{col.top}</span>
                <span className={`${styles.headMain} ${col.isToday && col.mainIsDate ? styles.todayCircle : ""}`}>
                  {col.color && <span className={styles.dot} style={{ background: col.color }} aria-hidden="true" />}
                  {col.main}
                </span>
              </>
            );
            const className = `${styles.headCell} ${col.isToday ? styles.headToday : ""}`;
            return col.onHeaderClick ? (
              <button key={col.key} type="button" className={className} onClick={col.onHeaderClick}>
                {content}
              </button>
            ) : (
              <div key={col.key} className={className}>
                {content}
              </div>
            );
          })}
        </div>

        <div
          className={styles.gridBody}
          ref={bodyRef}
          style={{ gridTemplateColumns: template, height, ["--hour-px" as string]: `${HOUR_PX}px` }}
        >
          <div className={styles.hoursCol} aria-hidden="true">
            {Array.from({ length: endHour - startHour }, (_, i) => i + startHour)
              .slice(1)
              .map((h) => (
                <span key={h} className={styles.hourLabel} style={{ top: (h - startHour) * HOUR_PX }}>
                  {formatTimeLabel(zonedTimeToUtc(nowKey, minutesToTime(h * 60), timeZone), timeZone).replace(":00", "")}
                </span>
              ))}
          </div>

          {placed.map(({ col, items, lanes }, colIndex) => {
            const windows = openWindows[col.key] ?? [];
            const closedRanges: [number, number][] = [];
            let cursor = gridMin;
            for (const [s, e] of [...windows].sort((a, b) => a[0] - b[0])) {
              if (s > cursor) closedRanges.push([cursor, s]);
              cursor = Math.max(cursor, e);
            }
            if (cursor < gridMin + totalMin) closedRanges.push([cursor, gridMin + totalMin]);

            const colBlocks = blocks.filter((b) => {
              if (col.resourceId && b.resourceId && b.resourceId !== col.resourceId) return false;
              const dayStart = zonedTimeToUtc(col.day, "00:00", timeZone).getTime();
              const dayEnd = dayStart + 24 * 3600000;
              return new Date(b.startsAt).getTime() < dayEnd && new Date(b.endsAt).getTime() > dayStart;
            });

            return (
              <div
                key={col.key}
                data-col={colIndex}
                className={`${styles.col} ${canManage ? "" : styles.colReadOnly}`}
                onClick={(e) => onColumnClick(e, col)}
                role="presentation"
              >
                {closedRanges.map(([s, e]) => (
                  <div
                    key={`off-${s}`}
                    className={styles.offHours}
                    style={{ top: (s - gridMin) * PX_PER_MIN, height: (e - s) * PX_PER_MIN }}
                  />
                ))}

                {colBlocks.map((b) => {
                  const dayStart = zonedTimeToUtc(col.day, "00:00", timeZone).getTime();
                  const s = Math.max(0, (new Date(b.startsAt).getTime() - dayStart) / 60000);
                  const e = Math.min(24 * 60, (new Date(b.endsAt).getTime() - dayStart) / 60000);
                  const top = Math.max(0, s - gridMin);
                  const bottom = Math.min(totalMin, e - gridMin);
                  if (bottom <= top) return null;
                  return (
                    <div
                      key={b.id}
                      className={styles.block}
                      style={{ top: top * PX_PER_MIN, height: (bottom - top) * PX_PER_MIN }}
                    >
                      {b.reason || "Bloqueado"}
                    </div>
                  );
                })}

                {col.day === nowKey && nowMin >= gridMin && nowMin <= gridMin + totalMin && (
                  <div className={styles.nowLine} style={{ top: (nowMin - gridMin) * PX_PER_MIN }} aria-hidden="true" />
                )}

                {items.map(({ appt, start, end }) => {
                  const isDragging = drag?.id === appt.id && drag.moved;
                  if (isDragging && drag && drag.mode === "move" && drag.colIndex !== colIndex) return null;
                  let top = start;
                  let dur = end - start;
                  if (isDragging && drag) {
                    if (drag.mode === "move") top = start + drag.deltaMin;
                    else dur = Math.max(SNAP_MIN, dur + drag.deltaMin);
                  }
                  const lane = lanes.get(appt.id) ?? { lane: 0, lanes: 1 };
                  const widthPct = 100 / lane.lanes;
                  const color = colorOf.get(appt.resourceId) ?? "#4F46E5";
                  const muted = appt.status === "CANCELLED" || appt.status === "NO_SHOW";
                  const title = appt.subject ? `${appt.subject.name} · ${appt.customer.name}` : appt.customer.name;
                  const services = appt.items.map((i) => i.name).join(", ");
                  const startLabel = formatTimeLabel(new Date(appt.startsAt), timeZone);
                  const className = [
                    styles.appt,
                    isDragging ? styles.apptDragging : "",
                    appt.status === "PENDING" ? styles.apptPending : "",
                    muted ? styles.apptMuted : "",
                  ].join(" ");
                  return (
                    <button
                      key={appt.id}
                      type="button"
                      className={className}
                      style={{
                        top: (top - gridMin) * PX_PER_MIN,
                        height: Math.max(22, dur * PX_PER_MIN - 2),
                        left: `calc(${lane.lane * widthPct}% + 2px)`,
                        width: `calc(${widthPct}% - 4px)`,
                        ["--appt-color" as string]: color,
                      }}
                      aria-label={`${startLabel}, ${title}${services ? `, ${services}` : ""}`}
                      onPointerDown={(e) => startDrag(e, appt, colIndex, start, end, "move")}
                      onPointerMove={onPointerMove}
                      onPointerUp={(e) => onPointerUp(e, appt)}
                      onPointerCancel={() => {
                        dragRef.current = null;
                        setDrag(null);
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (suppressClick.current) {
                          suppressClick.current = false;
                          return;
                        }
                        onSelect(appt);
                      }}
                    >
                      <span className={styles.apptTime}>
                        {startLabel}
                        {col.resourceId === null && resources.length > 1 ? ` · ${nameOf.get(appt.resourceId) ?? ""}` : ""}
                      </span>
                      <span className={styles.apptTitle}>{title}</span>
                      {dur >= 45 && services && <span className={styles.apptMeta}>{services}</span>}
                      {canManage && !muted && (
                        <span
                          className={styles.resizeHandle}
                          aria-hidden="true"
                          onPointerDown={(e) => startDrag(e, appt, colIndex, start, end, "resize")}
                          onPointerMove={onPointerMove}
                          onPointerUp={(e) => onPointerUp(e, appt)}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function dayHeader(day: DateKey) {
  const long = formatDateKeyLong(day); // "martes, 22 de diciembre"
  const [weekday, rest] = long.split(", ");
  return { weekday: weekday ?? long, rest: rest ?? "" };
}
