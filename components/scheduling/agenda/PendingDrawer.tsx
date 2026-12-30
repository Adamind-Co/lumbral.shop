"use client";

import React, { useState } from "react";
import { Check, Inbox } from "lucide-react";
import { toast } from "sonner";
import { setAppointmentStatusAction } from "@/app/actions/scheduling";
import { formatDateKeyLong, formatTimeLabel, toDateKey } from "@/lib/time/zoned";
import type { AppointmentView } from "@/lib/modules/scheduling/domain/scheduling.types";
import { Drawer } from "../Drawer";
import { willNotify, type CustomerNotices } from "./customer-notice";
import ui from "../scheduling.module.css";
import styles from "./agenda.module.css";

interface Props {
  pending: AppointmentView[];
  timeZone: string;
  canManage: boolean;
  now: Date;
  notices: CustomerNotices;
  onClose: () => void;
  onOpen: (appointment: AppointmentView) => void;
  onConfirmed: (appointment: AppointmentView) => void;
}

/** Requests waiting for approval, confirmable in one tap. */
export function PendingDrawer({ pending, timeZone, canManage, now, notices, onClose, onOpen, onConfirmed }: Props) {
  const [busyId, setBusyId] = useState<string | null>(null);

  const confirm = async (appointment: AppointmentView) => {
    setBusyId(appointment.id);
    const res = await setAppointmentStatusAction(appointment.id, "CONFIRMED");
    setBusyId(null);
    if (res.success) {
      onConfirmed(res.data);
      toast.success(`Cita de ${appointment.subject?.name ?? appointment.customer.name} confirmada`, {
        description: willNotify(res.data, "confirm", notices, now)
          ? "Se le avisará al cliente por WhatsApp."
          : "No se le avisará al cliente.",
      });
    } else {
      toast.error(res.message);
    }
  };

  return (
    <Drawer title="Por confirmar" onClose={onClose}>
      {pending.length === 0 ? (
        <div className={ui.empty}>
          <Inbox size={28} strokeWidth={1.5} aria-hidden="true" />
          No hay solicitudes pendientes.
        </div>
      ) : (
        <>
        {canManage && (
          <p className={styles.noticeHint}>
            {notices.confirm
              ? "Al confirmar, el cliente recibe un aviso por WhatsApp."
              : "Al confirmar no se le avisa al cliente. Abre la cita para escribirle."}
          </p>
        )}
        <ul className={styles.pendingList}>
          {pending.map((a) => {
            const start = new Date(a.startsAt);
            return (
              <li key={a.id} className={styles.pendingItem}>
                <button type="button" className={styles.pendingMain} onClick={() => onOpen(a)}>
                  <span className={styles.pendingWhen}>
                    <span className={ui.sentence}>{formatDateKeyLong(toDateKey(start, timeZone))}</span>
                    <span className={ui.num}>{formatTimeLabel(start, timeZone)}</span>
                  </span>
                  <span className={ui.listTitle}>{a.subject ? `${a.subject.name} · ${a.customer.name}` : a.customer.name}</span>
                  <span className={ui.listMeta}>{a.items.map((i) => i.name).join(", ") || "Sin servicio"}</span>
                  {canManage && notices.confirm && !willNotify(a, "confirm", notices, now) && (
                    <span className={ui.listMeta}>A este cliente no se le avisará</span>
                  )}
                </button>
                {canManage && (
                  <button
                    type="button"
                    className={ui.btnPrimary}
                    disabled={busyId !== null}
                    onClick={() => confirm(a)}
                    aria-label={`Confirmar cita de ${a.subject?.name ?? a.customer.name}`}
                  >
                    <Check size={16} aria-hidden="true" />
                    {busyId === a.id ? "Confirmando…" : "Confirmar"}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        </>
      )}
    </Drawer>
  );
}
