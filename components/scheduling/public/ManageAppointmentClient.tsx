"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { cancelPublicAppointmentAction, withdrawFollowUpAction } from "@/app/actions/public-booking";
import { formatDateKeyLong, formatTimeLabel, toDateKey } from "@/lib/time/zoned";
import { APPOINTMENT_STATUS_LABELS, type AppointmentStatus } from "@/lib/modules/scheduling/domain/scheduling.types";
import ui from "../scheduling.module.css";
import styles from "./public-booking.module.css";

interface Props {
  slug: string;
  token: string;
  storeName: string;
  timeZone: string;
  whatsappNumber: string | null;
  /** Computed on the server so render stays pure */
  isUpcoming: boolean;
  /** The customer accepted "time to come back" notices */
  followUp: boolean;
  appointment: { status: AppointmentStatus; startsAt: string; endsAt: string; services: string[]; subjectName: string | null };
}

/** Customer view of their appointment, reached from the booking confirmation or reminder link. */
export function ManageAppointmentClient({ slug, token, storeName, timeZone, whatsappNumber, isUpcoming, followUp, appointment }: Props) {
  const [status, setStatus] = useState<AppointmentStatus>(appointment.status);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receivesFollowUp, setReceivesFollowUp] = useState(followUp);
  const [isPending, startTransition] = useTransition();
  const start = new Date(appointment.startsAt);
  const cancellable = (status === "PENDING" || status === "CONFIRMED") && isUpcoming;

  return (
    <div className={ui.root} data-theme="light" data-clarity-mask="true">
      <main className={styles.shell}>
        <header className={styles.brand}>
          <div>
            <h1 className={styles.storeName}>{storeName}</h1>
            <p className={ui.hint}>Tu cita</p>
          </div>
        </header>
        <div className={styles.panel}>
          <section className={ui.section}>
            <span className={ui[`badge${status}`]} style={{ alignSelf: "flex-start" }}>
              {APPOINTMENT_STATUS_LABELS[status]}
            </span>
            <div className={styles.summary}>
              <strong className={ui.sentence}>
                {formatDateKeyLong(toDateKey(start, timeZone))}, {formatTimeLabel(start, timeZone)}
              </strong>
              {appointment.services.length > 0 && <span>{appointment.services.join(", ")}</span>}
              {appointment.subjectName && <span>{appointment.subjectName}</span>}
            </div>
            {error && (
              <p className={styles.error} role="alert">
                {error}
              </p>
            )}
            {cancellable &&
              (confirming ? (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className={ui.btnDanger}
                    disabled={isPending}
                    onClick={() =>
                      startTransition(async () => {
                        const res = await cancelPublicAppointmentAction(slug, token);
                        if (res.success) setStatus("CANCELLED");
                        else setError(res.message);
                        setConfirming(false);
                      })
                    }
                  >
                    {isPending ? "Cancelando…" : "Sí, cancelar mi cita"}
                  </button>
                  <button type="button" className={ui.btnGhost} onClick={() => setConfirming(false)}>
                    No
                  </button>
                </div>
              ) : (
                <button type="button" className={ui.btn} onClick={() => setConfirming(true)} style={{ alignSelf: "flex-start" }}>
                  Cancelar cita
                </button>
              ))}
            {status === "CANCELLED" && (
              <Link className={ui.btnPrimary} href={`/${slug}/agendar`} style={{ alignSelf: "flex-start" }}>
                Reservar otra hora
              </Link>
            )}
            {whatsappNumber && (
              <a
                className={ui.btnGhost}
                href={`https://wa.me/${whatsappNumber.replace(/\D/g, "")}`}
                target="_blank"
                rel="noopener noreferrer"
                style={{ alignSelf: "flex-start" }}
              >
                <MessageCircle size={16} aria-hidden="true" /> Escribir al negocio
              </a>
            )}
          </section>
        </div>
        <section className={styles.privacy} aria-labelledby="ma-privacy">
          <h2 id="ma-privacy">Tus datos</h2>
          {receivesFollowUp ? (
            <p>
              Aceptaste recibir avisos cuando sea momento de una próxima cita.{" "}
              <button
                type="button"
                disabled={isPending}
                onClick={() =>
                  startTransition(async () => {
                    const res = await withdrawFollowUpAction(slug, token);
                    if (res.success) setReceivesFollowUp(false);
                    else setError(res.message);
                  })
                }
              >
                Dejar de recibirlos
              </button>
            </p>
          ) : (
            followUp && <p role="status">Listo, no recibirás más avisos de próximas citas.</p>
          )}
          <p>
            <Link href={`/${slug}/datos-personales`}>Cómo se tratan tus datos y cómo eliminarlos</Link>
          </p>
        </section>
      </main>
    </div>
  );
}
