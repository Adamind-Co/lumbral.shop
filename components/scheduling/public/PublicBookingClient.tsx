"use client";

import React, { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { ArrowLeft, BellRing, CalendarCheck, Check, Clock, MessageCircle } from "lucide-react";
import { useNow } from "@/hooks/useNow";
import { createPublicBookingAction, getPublicSlotsAction, joinWaitlistAction } from "@/app/actions/public-booking";
import {
  addDays,
  formatDateKeyLong,
  formatInZone,
  formatTimeLabel,
  minutesOfDay,
  toDateKey,
  zonedTimeToUtc,
  type DateKey,
} from "@/lib/time/zoned";
import { formatCOP } from "@/lib/storefront/core/whatsapp-message";
import type { ServiceOption } from "@/lib/modules/scheduling/domain/scheduling.types";
import { BookingIdentityStep, type BookingIdentity } from "./BookingIdentityStep";
import ui from "../scheduling.module.css";
import styles from "./public-booking.module.css";

interface Props {
  slug: string;
  storeName: string;
  logoUrl: string | null;
  brandColor: string;
  whatsappNumber: string | null;
  timeZone: string;
  maxAdvanceDays: number;
  publicNote: string | null;
  confirmation: "INSTANT" | "REQUEST";
  services: ServiceOption[];
  subjectLabel: string | null;
  initialServiceId: string | null;
  acceptsWaitlist: boolean;
}

type Step = "identity" | "service" | "time" | "details" | "done";

const STEPS: { id: Exclude<Step, "done">; label: string }[] = [
  { id: "identity", label: "Tú" },
  { id: "service", label: "Servicio" },
  { id: "time", label: "Día y hora" },
  { id: "details", label: "Confirmar" },
];

function readableOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return "#ffffff";
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? "#0f172a" : "#ffffff";
}

export function PublicBookingClient(props: Props) {
  const { slug, timeZone, services, subjectLabel } = props;
  const now = useNow();
  const today = toDateKey(now, timeZone);
  const initialService = services.find((s) => s.productId === props.initialServiceId) ?? null;
  const [step, setStep] = useState<Step>("identity");
  const [serviceId, setServiceId] = useState<string | null>(initialService?.productId ?? null);
  const [variantId, setVariantId] = useState<string | null>(initialService?.variants[0]?.id ?? null);
  const [windowStart, setWindowStart] = useState<DateKey>(today);
  const [days, setDays] = useState<{ date: string; slots: string[] }[] | null>(null);
  const [slotError, setSlotError] = useState<string | null>(null);
  const [day, setDay] = useState<DateKey | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [identity, setIdentity] = useState<BookingIdentity | null>(null);
  const [waitDay, setWaitDay] = useState<DateKey | "">("");
  const [waitSaved, setWaitSaved] = useState<DateKey | null>(null);
  const [notes, setNotes] = useState("");
  const [website, setWebsite] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ status: string; startsAt: string; token: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const service = services.find((s) => s.productId === serviceId) ?? null;
  const variant = service?.variants.find((v) => v.id === variantId) ?? null;
  const duration = service ? (variant && service.variantDurations[variant.id]) || service.durationMin : 0;
  const price = variant?.price ?? service?.price ?? 0;
  const lastDay = addDays(today, props.maxAdvanceDays);
  const WINDOW = 14;

  // The page stayed open past midnight: yesterday is no longer bookable
  if (windowStart < today) {
    setWindowStart(today);
    setDays(null);
    if (day && day < today) {
      setDay(null);
      setSlot(null);
    }
  }

  useEffect(() => {
    if (!serviceId || step !== "time") return;
    let cancelled = false;
    const to = addDays(windowStart, WINDOW - 1);
    getPublicSlotsAction(slug, {
      services: [{ productId: serviceId, variantId }],
      from: windowStart,
      to: to > lastDay ? lastDay : to,
    }).then((res) => {
      if (cancelled) return;
      if (res.success) {
        setDays(res.data.days);
        setSlotError(null);
        setDay((current) => current ?? res.data.days.find((d) => d.slots.length > 0)?.date ?? null);
      } else {
        setDays([]);
        setSlotError(res.message);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [slug, serviceId, variantId, windowStart, step, lastDay]);

  const daySlots = useMemo(
    () => (days?.find((d) => d.date === day)?.slots ?? []).filter((s) => new Date(s).getTime() > now.getTime()),
    [days, day, now]
  );
  const groups = useMemo(() => {
    const morning: string[] = [];
    const afternoon: string[] = [];
    const evening: string[] = [];
    for (const s of daySlots) {
      const m = minutesOfDay(new Date(s), timeZone);
      (m < 12 * 60 ? morning : m < 18 * 60 ? afternoon : evening).push(s);
    }
    return [
      { label: "Mañana", items: morning },
      { label: "Tarde", items: afternoon },
      { label: "Noche", items: evening },
    ].filter((g) => g.items.length > 0);
  }, [daySlots, timeZone]);

  const pickService = (id: string) => {
    const s = services.find((x) => x.productId === id);
    setServiceId(id);
    setVariantId(s?.variants[0]?.id ?? null);
    setDays(null);
    setDay(null);
    setSlot(null);
    setStep("time");
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!serviceId || !slot || !identity) return;
    setError(null);
    startTransition(async () => {
      const res = await createPublicBookingAction(slug, {
        services: [{ productId: serviceId, variantId }],
        startsAt: slot,
        ...identity,
        notes,
        website,
      });
      if (res.success) {
        setResult(res.data);
        setStep("done");
      } else {
        setError(res.message);
        if (/ocupado|disponible/i.test(res.message)) {
          setSlot(null);
          setDays(null);
          setStep("time");
        }
      }
    });
  };

  const joinWaitlist = () => {
    if (!serviceId || !waitDay || !identity) return;
    setError(null);
    startTransition(async () => {
      const res = await joinWaitlistAction(slug, { ...identity, productId: serviceId, date: waitDay, website });
      if (res.success) setWaitSaved(waitDay);
      else setError(res.message);
    });
  };
  const fullDays = (days ?? []).filter((d) => d.slots.length === 0 && d.date <= lastDay);

  const brandStyle = {
    ["--sc-primary" as string]: props.brandColor,
    ["--sc-primary-hover" as string]: props.brandColor,
    ["--sc-primary-fg" as string]: readableOn(props.brandColor),
    ["--sc-primary-soft" as string]: `color-mix(in srgb, ${props.brandColor} 12%, #ffffff)`,
  } as React.CSSProperties;

  const summary = service && (
    <div className={styles.summary}>
      <strong>{variant ? `${service.name} · ${variant.name}` : service.name}</strong>
      <span className={ui.num}>
        <Clock size={14} aria-hidden="true" /> {duration} min · {formatCOP(price)}
      </span>
      {identity?.subjectName && <span>Para {identity.subjectName}</span>}
      {slot && (
        <span className={ui.sentence}>
          <CalendarCheck size={14} aria-hidden="true" /> {formatDateKeyLong(toDateKey(new Date(slot), timeZone))},{" "}
          {formatTimeLabel(new Date(slot), timeZone)}
        </span>
      )}
    </div>
  );

  return (
    <div className={ui.root} data-theme="light" style={brandStyle} data-clarity-mask="true">
      <main className={styles.shell}>
        <header className={styles.brand}>
          {props.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={props.logoUrl} alt="" className={styles.logo} />
          ) : (
            <span className={styles.logoFallback} aria-hidden="true">
              {props.storeName.charAt(0).toUpperCase()}
            </span>
          )}
          <div>
            <h1 className={styles.storeName}>{props.storeName}</h1>
            <p className={ui.hint}>Reserva tu cita en línea</p>
          </div>
        </header>

        <div className={styles.panel}>
          {step !== "done" && (
            <ol className={styles.steps} aria-label="Pasos de la reserva">
              {STEPS.map((st, i) => {
                const current = STEPS.findIndex((x) => x.id === step);
                return (
                  <li
                    key={st.id}
                    className={styles.stepItem}
                    data-state={i < current ? "done" : i === current ? "current" : "next"}
                    aria-current={i === current ? "step" : undefined}
                  >
                    <span className={styles.stepNum} aria-hidden="true">
                      {i < current ? <Check size={12} strokeWidth={3} /> : i + 1}
                    </span>
                    <span className={styles.stepLabel}>{st.label}</span>
                  </li>
                );
              })}
            </ol>
          )}
          {/* Stays mounted so going back keeps what was typed */}
          <div hidden={step !== "identity"}>
            <BookingIdentityStep
              slug={slug}
              storeName={props.storeName}
              subjectLabel={subjectLabel}
              onContinue={(next) => {
                setIdentity(next);
                setError(null);
                setStep(serviceId ? "time" : "service");
              }}
            />
          </div>

          {step === "service" && (
            <section className={ui.section} aria-labelledby="pb-service">
              <button type="button" className={ui.btnGhost} style={{ alignSelf: "flex-start" }} onClick={() => setStep("identity")}>
                <ArrowLeft size={16} aria-hidden="true" /> Tus datos
              </button>
              <h2 id="pb-service" className={styles.stepTitle}>
                ¿Qué servicio necesitas?
              </h2>
              {props.publicNote && <p className={styles.note}>{props.publicNote}</p>}
              <div className={ui.list}>
                {services.map((s) => (
                  <button key={s.productId} type="button" className={ui.listRow} onClick={() => pickService(s.productId)}>
                    <span className={ui.listMain}>
                      <span className={ui.listTitle}>{s.name}</span>
                      <span className={`${ui.listMeta} ${ui.num}`}>
                        {s.durationMin} min · {s.variants.length > 1 ? "desde " : ""}
                        {formatCOP(Math.min(s.price, ...s.variants.map((v) => v.price)))}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {step === "time" && service && (
            <section className={ui.section} aria-labelledby="pb-time">
              <button type="button" className={ui.btnGhost} style={{ alignSelf: "flex-start" }} onClick={() => setStep("service")}>
                <ArrowLeft size={16} aria-hidden="true" /> Servicios
              </button>
              {summary}
              {service.variants.length > 0 && (
                <label className={ui.field}>
                  <span className={ui.label}>Opción</span>
                  <select
                    className={ui.select}
                    value={variantId ?? ""}
                    onChange={(e) => {
                      setVariantId(e.target.value);
                      setDays(null);
                      setSlot(null);
                    }}
                  >
                    {service.variants.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} · {formatCOP(v.price)}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <h2 id="pb-time" className={styles.stepTitle}>
                Elige día y hora
              </h2>
              <div className={styles.weekNav}>
                <button
                  type="button"
                  className={ui.btnGhost}
                  disabled={windowStart <= today}
                  onClick={() => {
                    setDays(null);
                    setWindowStart(addDays(windowStart, -WINDOW) < today ? today : addDays(windowStart, -WINDOW));
                  }}
                >
                  Anteriores
                </button>
                <button
                  type="button"
                  className={ui.btnGhost}
                  disabled={addDays(windowStart, WINDOW) > lastDay}
                  onClick={() => {
                    setDays(null);
                    setDay(null);
                    setWindowStart(addDays(windowStart, WINDOW));
                  }}
                >
                  Siguientes
                </button>
              </div>
              <div className={ui.dayStrip} role="group" aria-label="Días">
                {(days ?? Array.from({ length: WINDOW }, (_, i) => ({ date: addDays(windowStart, i), slots: [] as string[] })))
                  .filter((d) => d.date <= lastDay)
                  .map((d) => {
                    const date = zonedTimeToUtc(d.date, "12:00", timeZone);
                    const disabled = days === null || d.slots.length === 0;
                    return (
                      <button
                        key={d.date}
                        type="button"
                        className={ui.dayPill}
                        aria-pressed={d.date === day}
                        disabled={disabled}
                        aria-label={`${formatDateKeyLong(d.date)}${disabled && days ? ", sin horas libres" : ""}`}
                        onClick={() => {
                          setDay(d.date);
                          setSlot(null);
                        }}
                      >
                        <span>{formatInZone(date, { weekday: "short" }, timeZone).replace(".", "")}</span>
                        <span>{formatInZone(date, { day: "numeric" }, timeZone)}</span>
                      </button>
                    );
                  })}
              </div>

              {days === null ? (
                <p className={ui.hint} aria-live="polite">
                  Buscando horas libres…
                </p>
              ) : slotError ? (
                <p className={styles.error}>{slotError}</p>
              ) : !day ? (
                <p className={ui.hint}>No hay horas libres en estos días. Prueba con los siguientes.</p>
              ) : (
                groups.map((g) => (
                  <div key={g.label} className={ui.field}>
                    <span className={ui.label}>{g.label}</span>
                    <div className={ui.slotGrid}>
                      {g.items.map((s) => (
                        <button key={s} type="button" className={ui.slot} aria-pressed={slot === s} onClick={() => setSlot(s)}>
                          {formatTimeLabel(new Date(s), timeZone)}
                        </button>
                      ))}
                    </div>
                  </div>
                ))
              )}
              {props.acceptsWaitlist && fullDays.length > 0 && !slot && (
                <div className={styles.waitlist}>
                  {waitSaved ? (
                    <p role="status">
                      <Check size={16} aria-hidden="true" /> Listo. Si se libera un cupo el {formatDateKeyLong(waitSaved)}, {props.storeName} te
                      escribirá por WhatsApp.
                    </p>
                  ) : (
                    <>
                      <label className={ui.field}>
                        <span className={ui.label}>¿El día que quieres no tiene horas libres?</span>
                        <select className={ui.select} value={waitDay} onChange={(e) => setWaitDay(e.target.value)}>
                          <option value="">Elige el día</option>
                          {fullDays.map((d) => (
                            <option key={d.date} value={d.date}>
                              {formatDateKeyLong(d.date)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button type="button" className={ui.btn} disabled={!waitDay || isPending} onClick={joinWaitlist}>
                        <BellRing size={16} aria-hidden="true" /> {isPending ? "Guardando…" : "Avísame si se libera un cupo"}
                      </button>
                    </>
                  )}
                </div>
              )}
              {error && <p className={styles.error}>{error}</p>}
              <div className={styles.stickyAction}>
                <button type="button" className={ui.btnPrimary} disabled={!slot} onClick={() => setStep("details")}>
                  {slot ? `Continuar con las ${formatTimeLabel(new Date(slot), timeZone)}` : "Elige una hora"}
                </button>
              </div>
            </section>
          )}

          {step === "details" && service && slot && (
            <form className={ui.section} onSubmit={submit} aria-labelledby="pb-details">
              <button type="button" className={ui.btnGhost} style={{ alignSelf: "flex-start" }} onClick={() => setStep("time")}>
                <ArrowLeft size={16} aria-hidden="true" /> Cambiar hora
              </button>
              {summary}
              <h2 id="pb-details" className={styles.stepTitle}>
                Revisa tu cita
              </h2>
              {identity?.receivesWhatsApp && (
                <p className={ui.hint}>Te escribiremos al +{identity.phone} con la confirmación y un recordatorio.</p>
              )}
              <label className={ui.field}>
                <span className={ui.label}>Comentarios (opcional)</span>
                <textarea className={ui.textarea} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
              </label>
              <label className={styles.honeypot} aria-hidden="true">
                Sitio web
                <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
              </label>
              {error && (
                <p className={styles.error} role="alert">
                  {error}
                </p>
              )}
              <div className={styles.stickyAction}>
                <button type="submit" className={ui.btnPrimary} disabled={isPending}>
                  {isPending ? "Reservando…" : props.confirmation === "REQUEST" ? "Solicitar cita" : "Confirmar cita"}
                </button>
              </div>
            </form>
          )}

          {step === "done" && result && (
            <section className={styles.done} aria-live="polite">
              <span className={styles.doneIcon} aria-hidden="true">
                <Check size={28} />
              </span>
              <h2 className={styles.stepTitle}>{result.status === "PENDING" ? "¡Solicitud enviada!" : "¡Cita confirmada!"}</h2>
              <p className={ui.subtitle} style={{ textAlign: "center" }}>
                {result.status === "PENDING"
                  ? `${props.storeName} revisará tu solicitud. ${identity?.receivesWhatsApp ? "Te confirmará por WhatsApp." : "Consulta la respuesta en el enlace de tu cita."}`
                  : `Te esperamos. ${identity?.receivesWhatsApp ? "Te recordaremos tu cita por WhatsApp." : "Guarda el enlace de tu cita para consultarla."}`}
              </p>
              {summary}
              <div className={styles.doneActions}>
                {props.whatsappNumber && (
                  <a className={ui.btn} href={`https://wa.me/${props.whatsappNumber.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer">
                    <MessageCircle size={16} aria-hidden="true" /> Escribir al negocio
                  </a>
                )}
                {result.token && (
                  // Full page load: analytics already running here must not see the private address
                  <a className={ui.btnGhost} href={`/${slug}/cita/${result.token}`}>
                    Ver o cancelar mi cita
                  </a>
                )}
              </div>
            </section>
          )}
        </div>
        <Link href={`/${slug}`} className={styles.back}>
          Volver a la tienda
        </Link>
      </main>
    </div>
  );
}
