"use client";

import React, { useState, useTransition } from "react";
import { MessageCircle } from "lucide-react";
import { toast } from "sonner";
import {
  rescheduleAppointmentAction,
  setAppointmentStatusAction,
  updateAppointmentNotesAction,
} from "@/app/actions/scheduling";
import {
  formatDateKeyLong,
  formatTimeLabel,
  isTimeOfDay,
  minutesOfDay,
  minutesToTime,
  toDateKey,
  zonedTimeToUtc,
} from "@/lib/time/zoned";
import {
  APPOINTMENT_STATUS_LABELS,
  type AppointmentStatus,
  type AppointmentView,
  type ResourceSummary,
} from "@/lib/modules/scheduling/domain/scheduling.types";
import { canTransition } from "@/lib/modules/scheduling/domain/appointment.rules";
import { formatCOP } from "@/lib/storefront/core/whatsapp-message";
import { Drawer } from "../Drawer";
import ui from "../scheduling.module.css";
import styles from "./agenda.module.css";

interface Props {
  appointment: AppointmentView;
  resources: ResourceSummary[];
  timeZone: string;
  storeName: string;
  subjectLabel: string | null;
  canManage: boolean;
  onClose: () => void;
  onChanged: (appointment: AppointmentView) => void;
}

const STATUS_ACTIONS: { status: AppointmentStatus; label: string }[] = [
  { status: "CONFIRMED", label: "Confirmar" },
  { status: "COMPLETED", label: "Marcar atendida" },
  { status: "NO_SHOW", label: "No asistió" },
];

export function AppointmentDrawer({
  appointment,
  resources,
  timeZone,
  storeName,
  subjectLabel,
  canManage,
  onClose,
  onChanged,
}: Props) {
  const start = new Date(appointment.startsAt);
  const end = new Date(appointment.endsAt);
  const [notes, setNotes] = useState(appointment.internalNotes ?? "");
  const [editing, setEditing] = useState(false);
  const [day, setDay] = useState(toDateKey(start, timeZone));
  const [time, setTime] = useState(minutesToTime(minutesOfDay(start, timeZone)));
  const [resourceId, setResourceId] = useState(appointment.resourceId);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [isPending, startTransition] = useTransition();

  const resource = resources.find((r) => r.id === appointment.resourceId);
  const durationMin = Math.round((end.getTime() - start.getTime()) / 60000);
  const status = appointment.status;

  const run = (action: () => Promise<{ success: true; data: AppointmentView } | { success: false; message: string }>, ok: string) =>
    startTransition(async () => {
      const res = await action();
      if (res.success) {
        // The agenda shows its own "Cita cancelada · Deshacer" toast
        if (res.data.status !== "CANCELLED") toast.success(ok);
        onChanged(res.data);
      } else {
        toast.error(res.message);
      }
    });

  const whatsappText = encodeURIComponent(
    `Hola ${appointment.customer.name.split(" ")[0]}, te escribimos de ${storeName} sobre tu cita del ${formatDateKeyLong(
      toDateKey(start, timeZone)
    )} a las ${formatTimeLabel(start, timeZone)}.`
  );

  return (
    <Drawer
      title={appointment.subject ? appointment.subject.name : appointment.customer.name}
      onClose={onClose}
      footer={
        canManage && status !== "CANCELLED" ? (
          confirmCancel ? (
            <>
              <span className={ui.hint} style={{ marginRight: "auto", alignSelf: "center" }}>
                ¿Cancelar esta cita?
              </span>
              <button type="button" className={ui.btnGhost} onClick={() => setConfirmCancel(false)}>
                No
              </button>
              <button
                type="button"
                className={ui.btnDanger}
                disabled={isPending}
                onClick={() => run(() => setAppointmentStatusAction(appointment.id, "CANCELLED"), "Cita cancelada")}
              >
                Sí, cancelar
              </button>
            </>
          ) : (
            <button type="button" className={ui.btnDanger} onClick={() => setConfirmCancel(true)} style={{ marginRight: "auto" }}>
              Cancelar cita
            </button>
          )
        ) : undefined
      }
    >
      <div className={styles.actionsRow}>
        <span className={ui[`badge${status}`]}>{APPOINTMENT_STATUS_LABELS[status]}</span>
        {appointment.source === "PUBLIC" && <span className={ui.badge}>Reservada en línea</span>}
      </div>

      <dl className={styles.detailGrid}>
        <dt>Fecha</dt>
        <dd style={{ textTransform: "capitalize" }}>{formatDateKeyLong(toDateKey(start, timeZone))}</dd>
        <dt>Hora</dt>
        <dd className={ui.num}>
          {formatTimeLabel(start, timeZone)} – {formatTimeLabel(end, timeZone)} ({durationMin} min)
        </dd>
        {resources.length > 1 && (
          <>
            <dt>Profesional</dt>
            <dd>{resource?.name ?? "—"}</dd>
          </>
        )}
        <dt>Cliente</dt>
        <dd>
          {appointment.customer.name}
          <br />
          <span className={`${ui.muted} ${ui.num}`}>+{appointment.customer.phone}</span>
        </dd>
        {subjectLabel && appointment.subject && (
          <>
            <dt>{subjectLabel}</dt>
            <dd>{appointment.subject.name}</dd>
          </>
        )}
        <dt>Servicios</dt>
        <dd>
          {appointment.items.length ? appointment.items.map((i) => i.name).join(", ") : "—"}
          <br />
          <span className={`${ui.muted} ${ui.num}`}>{formatCOP(appointment.totalPrice)}</span>
        </dd>
        {appointment.customerNotes && (
          <>
            <dt>Nota del cliente</dt>
            <dd>{appointment.customerNotes}</dd>
          </>
        )}
      </dl>

      <a
        className={ui.btn}
        href={`https://wa.me/${appointment.customer.phone}?text=${whatsappText}`}
        target="_blank"
        rel="noopener noreferrer"
        style={{ alignSelf: "flex-start" }}
      >
        <MessageCircle size={16} aria-hidden="true" /> Escribir por WhatsApp
      </a>

      {canManage && (
        <>
          <hr className={ui.divider} />
          <section className={ui.section} aria-label="Estado">
            <div className={styles.actionsRow}>
              {STATUS_ACTIONS.filter((a) => a.status !== status && canTransition(status, a.status)).map((a) => (
                <button
                  key={a.status}
                  type="button"
                  className={a.status === "CONFIRMED" ? ui.btnPrimary : ui.btn}
                  disabled={isPending}
                  onClick={() => run(() => setAppointmentStatusAction(appointment.id, a.status), APPOINTMENT_STATUS_LABELS[a.status])}
                >
                  {a.label}
                </button>
              ))}
              {status === "CANCELLED" && (
                <button
                  type="button"
                  className={ui.btn}
                  disabled={isPending}
                  onClick={() => run(() => setAppointmentStatusAction(appointment.id, "CONFIRMED"), "Cita reactivada")}
                >
                  Reactivar
                </button>
              )}
            </div>
          </section>

          {status !== "CANCELLED" && (
            <section className={ui.section} aria-labelledby="ad-move">
              <div className={ui.cardHeader}>
                <h3 id="ad-move" className={ui.sectionTitle}>
                  Reprogramar
                </h3>
                {!editing && (
                  <button type="button" className={ui.btnGhost} onClick={() => setEditing(true)}>
                    Cambiar fecha
                  </button>
                )}
              </div>
              {editing ? (
                <>
                  <div className={ui.row}>
                    <label className={ui.field}>
                      <span className={ui.label}>Fecha</span>
                      <input className={ui.input} type="date" value={day} onChange={(e) => setDay(e.target.value)} />
                    </label>
                    <label className={ui.field}>
                      <span className={ui.label}>Hora</span>
                      <input className={ui.input} type="time" step={300} value={time} onChange={(e) => setTime(e.target.value)} />
                    </label>
                  </div>
                  {resources.length > 1 && (
                    <label className={ui.field}>
                      <span className={ui.label}>Profesional</span>
                      <select className={ui.select} value={resourceId} onChange={(e) => setResourceId(e.target.value)}>
                        {resources.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <div className={styles.actionsRow}>
                    <button
                      type="button"
                      className={ui.btnPrimary}
                      disabled={isPending || !isTimeOfDay(time) || !day}
                      onClick={() =>
                        run(
                          () =>
                            rescheduleAppointmentAction({
                              id: appointment.id,
                              startsAt: zonedTimeToUtc(day, time, timeZone).toISOString(),
                              resourceId,
                            }),
                          "Cita reprogramada"
                        )
                      }
                    >
                      Guardar cambio
                    </button>
                    <button type="button" className={ui.btnGhost} onClick={() => setEditing(false)}>
                      Cancelar
                    </button>
                  </div>
                </>
              ) : (
                <p className={ui.hint}>También puedes arrastrar la cita en la agenda.</p>
              )}
            </section>
          )}

          <label className={ui.field}>
            <span className={ui.label}>Notas internas</span>
            <textarea
              className={ui.textarea}
              value={notes}
              maxLength={1000}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={() => {
                if (notes !== (appointment.internalNotes ?? "")) {
                  run(() => updateAppointmentNotesAction(appointment.id, notes), "Notas guardadas");
                }
              }}
            />
          </label>
        </>
      )}
    </Drawer>
  );
}
