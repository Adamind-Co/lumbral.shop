"use client";

import React, { useEffect, useMemo, useState, useTransition } from "react";
import { Search, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { searchCustomersAction } from "@/app/actions/customers";
import { createAppointmentAction, getSlotsAction } from "@/app/actions/scheduling";
import {
  addDays,
  formatDateKeyLong,
  formatInZone,
  formatTimeLabel,
  isTimeOfDay,
  zonedTimeToUtc,
  type DateKey,
} from "@/lib/time/zoned";
import type { CustomerDTO } from "@/lib/modules/customers/customer.repository";
import type { AppointmentView, ResourceSummary, ServiceOption } from "@/lib/modules/scheduling/domain/scheduling.types";
import { formatCOP } from "@/lib/storefront/core/whatsapp-message";
import { Drawer } from "../Drawer";
import { PhoneField, type PhoneValue } from "../PhoneField";
import { DEFAULT_PHONE_COUNTRY, fullPhone, isCompletePhone, readPhoneInput } from "@/lib/phone/countries";
import ui from "../scheduling.module.css";
import styles from "./agenda.module.css";

interface Props {
  timeZone: string;
  today: DateKey;
  now: Date;
  resources: ResourceSummary[];
  services: ServiceOption[];
  subjectLabel: string | null;
  canCreateCustomers: boolean;
  initialDay: DateKey;
  initialTime: string | null;
  initialResourceId: string | null;
  onClose: () => void;
  onCreated: (appointment: AppointmentView) => void;
}

interface Selection {
  productId: string;
  variantId: string | null;
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

export function NewAppointmentDrawer({
  timeZone,
  today,
  now,
  resources,
  services,
  subjectLabel,
  canCreateCustomers,
  initialDay,
  initialTime,
  initialResourceId,
  onClose,
  onCreated,
}: Props) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CustomerDTO[]>([]);
  const [searching, setSearching] = useState(false);
  const [customer, setCustomer] = useState<CustomerDTO | null>(null);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState<PhoneValue>({ country: DEFAULT_PHONE_COUNTRY, national: "" });
  const [newSubject, setNewSubject] = useState("");
  const [subjectId, setSubjectId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Selection[]>([]);
  const [day, setDay] = useState<DateKey>(initialDay);
  const [resourceId, setResourceId] = useState<string | null>(initialResourceId);
  const [slots, setSlots] = useState<{ startsAt: string; resourceIds: string[] }[] | null>(null);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [startsAt, setStartsAt] = useState<string | null>(
    initialTime ? zonedTimeToUtc(initialDay, initialTime, timeZone).toISOString() : null
  );
  const [manualTime, setManualTime] = useState(initialTime ?? "");
  const [useManual, setUseManual] = useState(Boolean(initialTime));
  const [notes, setNotes] = useState("");
  const [isPending, startTransition] = useTransition();

  // Debounced customer search
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      setSearching(true);
      searchCustomersAction(q).then((res) => {
        if (cancelled) return;
        setSearching(false);
        setResults(res.success ? res.data : []);
      });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const selectionKey = selected.map((s) => `${s.productId}:${s.variantId ?? ""}`).join("|");

  // Free slots for the chosen day and services
  useEffect(() => {
    if (selected.length === 0) return;
    let cancelled = false;
    getSlotsAction({ services: selected, from: day, to: day, resourceId }).then((res) => {
      if (cancelled) return;
      if (res.success) {
        setSlots(res.data.days[0]?.slots ?? []);
        setSlotsError(null);
      } else {
        setSlots([]);
        setSlotsError(res.message);
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectionKey, day, resourceId]);

  const toggleService = (service: ServiceOption) => {
    setSlots(null);
    setSelected((prev) =>
      prev.some((s) => s.productId === service.productId)
        ? prev.filter((s) => s.productId !== service.productId)
        : [...prev, { productId: service.productId, variantId: service.variants[0]?.id ?? null }]
    );
  };

  const setVariant = (productId: string, variantId: string) => {
    setSlots(null);
    setSelected((prev) => prev.map((s) => (s.productId === productId ? { ...s, variantId } : s)));
  };

  const summary = useMemo(() => {
    let minutes = 0;
    let total = 0;
    let buffer = 0;
    for (const sel of selected) {
      const service = services.find((s) => s.productId === sel.productId);
      if (!service) continue;
      const variant = service.variants.find((v) => v.id === sel.variantId);
      minutes += (variant && service.variantDurations[variant.id]) || service.durationMin;
      total += variant?.price ?? service.price;
      buffer = Math.max(buffer, service.bufferAfterMin);
    }
    return { minutes: minutes + (selected.length ? buffer : 0), total };
  }, [selected, services]);

  const effectiveStart = useManual
    ? isTimeOfDay(manualTime)
      ? zonedTimeToUtc(day, manualTime, timeZone).toISOString()
      : null
    : startsAt;

  const hasCustomer = Boolean(customer) || (creating && newName.trim().length >= 2 && isCompletePhone(newPhone.country, newPhone.national));
  const canSubmit = day >= today && hasCustomer && selected.length > 0 && Boolean(effectiveStart) && !isPending;

  const submit = () => {
    if (!canSubmit || !effectiveStart) return;
    startTransition(async () => {
      const res = await createAppointmentAction({
        customerId: customer?.id ?? null,
        newCustomer: customer
          ? null
          : { name: newName, phone: fullPhone(newPhone.country, newPhone.national), subjectName: subjectLabel ? newSubject : null },
        subjectId: customer ? subjectId : null,
        services: selected,
        startsAt: effectiveStart,
        resourceId,
        internalNotes: notes,
      });
      if (res.success) {
        toast.success("Cita agendada");
        onCreated(res.data);
      } else {
        toast.error(res.message);
      }
    });
  };

  const dayOptions = Array.from({ length: 21 }, (_, i) => addDays(today, i));
  // Booked from a week further ahead: keep the chosen day visible
  if (day > dayOptions[dayOptions.length - 1]) dayOptions.push(day);
  const startsInPast = Boolean(effectiveStart) && new Date(effectiveStart!).getTime() < now.getTime();

  return (
    <Drawer
      title="Nueva cita"
      onClose={onClose}
      footer={
        <>
          <button type="button" className={ui.btnGhost} onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className={ui.btnPrimary} onClick={submit} disabled={!canSubmit} aria-busy={isPending}>
            {isPending ? "Agendando…" : "Agendar cita"}
          </button>
        </>
      }
    >
      {/* 1. Customer */}
      <section className={ui.section} aria-labelledby="na-customer">
        <h3 id="na-customer" className={ui.sectionTitle}>
          Cliente
        </h3>
        {customer ? (
          <>
            <div className={styles.pickedCustomer}>
              <span className={ui.avatar} aria-hidden="true">
                {initials(customer.name)}
              </span>
              <div className={ui.listMain}>
                <span className={ui.listTitle}>{customer.name}</span>
                <span className={`${ui.listMeta} ${ui.num}`}>+{customer.phone}</span>
              </div>
              <button
                type="button"
                className={ui.iconBtnGhost}
                aria-label="Cambiar cliente"
                onClick={() => {
                  setCustomer(null);
                  setSubjectId(null);
                }}
              >
                <X size={16} />
              </button>
            </div>
            {subjectLabel && customer.subjects.length > 0 && (
              <div className={ui.field}>
                <span className={ui.label}>{subjectLabel}</span>
                <div className={styles.actionsRow} role="group" aria-label={subjectLabel}>
                  {customer.subjects.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className={ui.chip}
                      aria-pressed={subjectId === s.id}
                      onClick={() => setSubjectId(subjectId === s.id ? null : s.id)}
                    >
                      {s.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : creating ? (
          <>
            <div className={ui.row}>
              <label className={ui.field}>
                <span className={ui.label}>Nombre</span>
                <input className={ui.input} value={newName} onChange={(e) => setNewName(e.target.value)} autoComplete="off" />
              </label>
              <PhoneField label="Celular" value={newPhone} onChange={setNewPhone} autoComplete="off" />
            </div>
            {subjectLabel && (
              <label className={ui.field}>
                <span className={ui.label}>{subjectLabel} (opcional)</span>
                <input className={ui.input} value={newSubject} onChange={(e) => setNewSubject(e.target.value)} placeholder="Nombre" />
              </label>
            )}
            <button type="button" className={ui.btnGhost} onClick={() => setCreating(false)} style={{ alignSelf: "flex-start" }}>
              Buscar un cliente existente
            </button>
          </>
        ) : (
          <>
            <label className={ui.field}>
              <span className={ui.srOnly}>Buscar cliente</span>
              <div style={{ position: "relative" }}>
                <Search size={16} aria-hidden="true" style={{ position: "absolute", left: 12, top: 12, color: "var(--sc-text-muted)" }} />
                <input
                  className={ui.input}
                  style={{ paddingLeft: 36 }}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    if (e.target.value.trim().length < 2) setResults([]);
                  }}
                  placeholder={subjectLabel ? `Nombre, celular o ${subjectLabel.toLowerCase()}` : "Nombre o celular"}
                  autoComplete="off"
                />
              </div>
            </label>
            {query.trim().length >= 2 && (
              <div className={ui.list} role="listbox" aria-label="Resultados" aria-busy={searching}>
                {results.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    role="option"
                    aria-selected={false}
                    className={ui.listRow}
                    onClick={() => {
                      setCustomer(c);
                      setSubjectId(c.subjects.length === 1 ? c.subjects[0].id : null);
                    }}
                  >
                    <span className={ui.avatar} aria-hidden="true">
                      {initials(c.name)}
                    </span>
                    <span className={ui.listMain}>
                      <span className={ui.listTitle}>{c.name}</span>
                      <span className={ui.listMeta}>
                        +{c.phone}
                        {c.subjects.length > 0 && ` · ${c.subjects.map((s) => s.name).join(", ")}`}
                      </span>
                    </span>
                  </button>
                ))}
                {!searching && results.length === 0 && <div className={ui.empty}>Sin resultados</div>}
              </div>
            )}
            {canCreateCustomers && (
              <button
                type="button"
                className={ui.btn}
                style={{ alignSelf: "flex-start" }}
                onClick={() => {
                  setCreating(true);
                  if (/^\+?[\d\s-]{7,}$/.test(query.trim())) setNewPhone(readPhoneInput(query.trim(), DEFAULT_PHONE_COUNTRY));
                  else setNewName(query.trim());
                }}
              >
                <UserPlus size={16} aria-hidden="true" /> Cliente nuevo
              </button>
            )}
          </>
        )}
      </section>

      <hr className={ui.divider} />

      {/* 2. Services */}
      <section className={ui.section} aria-labelledby="na-services">
        <h3 id="na-services" className={ui.sectionTitle}>
          Servicios
        </h3>
        {services.length === 0 ? (
          <p className={ui.hint}>
            Aún no tienes servicios. Crea un producto de tipo servicio en Productos para poder agendarlo.
          </p>
        ) : (
          <div className={styles.serviceList}>
            {services.map((service) => {
              const sel = selected.find((s) => s.productId === service.productId);
              return (
                <label key={service.productId} className={`${styles.serviceRow} ${sel ? styles.serviceRowOn : ""}`}>
                  <input type="checkbox" checked={Boolean(sel)} onChange={() => toggleService(service)} />
                  <span className={ui.listMain}>
                    <span className={ui.listTitle}>{service.name}</span>
                    <span className={`${ui.listMeta} ${ui.num}`}>
                      {service.durationMin} min · {formatCOP(service.price)}
                    </span>
                  </span>
                  {sel && service.variants.length > 0 && (
                    <select
                      className={ui.select}
                      value={sel.variantId ?? ""}
                      onChange={(e) => setVariant(service.productId, e.target.value)}
                      aria-label={`Opción de ${service.name}`}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {service.variants.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name}
                        </option>
                      ))}
                    </select>
                  )}
                </label>
              );
            })}
          </div>
        )}
        {selected.length > 0 && (
          <p className={styles.summaryLine}>
            Duración {summary.minutes} min · Total {formatCOP(summary.total)}
          </p>
        )}
      </section>

      <hr className={ui.divider} />

      {/* 3. When */}
      <section className={ui.section} aria-labelledby="na-when">
        <h3 id="na-when" className={ui.sectionTitle}>
          Fecha y hora
        </h3>
        {resources.length > 1 && (
          <label className={ui.field}>
            <span className={ui.label}>Profesional</span>
            <select
              className={ui.select}
              value={resourceId ?? ""}
              onChange={(e) => {
                setSlots(null);
                setResourceId(e.target.value || null);
              }}
            >
              <option value="">Cualquiera disponible</option>
              {resources.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
        )}

        <div className={ui.dayStrip} role="group" aria-label="Día">
          {dayOptions.map((d) => {
            const date = zonedTimeToUtc(d, "12:00", timeZone);
            return (
              <button
                key={d}
                type="button"
                className={ui.dayPill}
                aria-pressed={d === day}
                aria-label={formatDateKeyLong(d)}
                onClick={() => {
                  setSlots(null);
                  setDay(d);
                  setStartsAt(null);
                }}
              >
                <span>{formatInZone(date, { weekday: "short" }, timeZone).replace(".", "")}</span>
                <span>{formatInZone(date, { day: "numeric" }, timeZone)}</span>
              </button>
            );
          })}
        </div>

        <div className={ui.segment} role="group" aria-label="Modo de hora">
          <button type="button" aria-pressed={!useManual} onClick={() => setUseManual(false)}>
            Horas libres
          </button>
          <button type="button" aria-pressed={useManual} onClick={() => setUseManual(true)}>
            Otra hora
          </button>
        </div>

        {useManual ? (
          <label className={ui.field}>
            <span className={ui.label}>Hora de inicio</span>
            <input className={ui.input} type="time" step={300} value={manualTime} onChange={(e) => setManualTime(e.target.value)} />
            <span className={ui.hint}>{startsInPast
                ? "Esa hora ya pasó. Úsala solo para registrar una cita que ya llegó."
                : "Puedes agendar fuera del horario; no se permite cruzar otra cita."}</span>
          </label>
        ) : selected.length === 0 ? (
          <p className={ui.hint}>Elige un servicio para ver las horas libres.</p>
        ) : slots === null ? (
          <p className={ui.hint} aria-live="polite">
            Buscando horas libres…
          </p>
        ) : slots.length === 0 ? (
          <p className={ui.hint} aria-live="polite">
            {slotsError ?? "No hay horas libres este día. Prueba otro día u «Otra hora»."}
          </p>
        ) : (
          <div className={ui.slotGrid} role="group" aria-label="Horas libres">
            {slots.map((slot) => (
              <button
                key={slot.startsAt}
                type="button"
                className={ui.slot}
                aria-pressed={startsAt === slot.startsAt}
                onClick={() => setStartsAt(slot.startsAt)}
              >
                {formatTimeLabel(new Date(slot.startsAt), timeZone)}
              </button>
            ))}
          </div>
        )}
      </section>

      <label className={ui.field}>
        <span className={ui.label}>Notas internas</span>
        <textarea className={ui.textarea} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} />
      </label>
    </Drawer>
  );
}
