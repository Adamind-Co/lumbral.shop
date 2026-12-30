"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { greetPublicCustomerAction, type PublicGreeting } from "@/app/actions/public-booking";
import { DEFAULT_PHONE_COUNTRY, fullPhone, isCompletePhone, phoneCountry } from "@/lib/phone/countries";
import { CONSENT_LABELS } from "@/lib/modules/customers/domain/consent";
import { PhoneField, type PhoneValue } from "../PhoneField";
import ui from "../scheduling.module.css";
import styles from "./public-booking.module.css";

export interface BookingIdentity {
  phone: string;
  name: string | null;
  subjectName: string | null;
  acceptsData: boolean;
  acceptsFollowUp: boolean;
  /** Whether confirmations and reminders will reach them; only to word the next screens */
  receivesWhatsApp: boolean;
}

interface Props {
  slug: string;
  storeName: string;
  subjectLabel: string | null;
  onContinue: (identity: BookingIdentity) => void;
}

/** First step: WhatsApp number, then a greeting for returning customers or a short form for new ones. */
export function BookingIdentityStep({ slug, storeName, subjectLabel, onContinue }: Props) {
  const [phone, setPhone] = useState<PhoneValue>({ country: DEFAULT_PHONE_COUNTRY, national: "" });
  const [greeting, setGreeting] = useState<PublicGreeting | null>(null);
  const [name, setName] = useState("");
  /** A registered pet, or null while typing a new one */
  const [picked, setPicked] = useState<string | null>(null);
  const [newSubject, setNewSubject] = useState("");
  const [acceptsData, setAcceptsData] = useState(false);
  const [acceptsFollowUp, setAcceptsFollowUp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const known = greeting?.status === "KNOWN" ? greeting : null;
  const subjects = known?.subjects ?? [];
  const label = subjectLabel?.toLowerCase() ?? "";

  const checkPhone = () => {
    const country = phoneCountry(phone.country);
    if (!isCompletePhone(phone.country, phone.national)) {
      setError(`Revisa el número: en ${country.name} tiene ${country.digits.join(" u ")} dígitos.`);
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await greetPublicCustomerAction(slug, fullPhone(phone.country, phone.national));
      if (!res.success) {
        setError(res.message);
        return;
      }
      setGreeting(res.data);
      setPicked(res.data.status === "KNOWN" && res.data.subjects.length === 1 ? res.data.subjects[0] : null);
    });
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!greeting) {
      checkPhone();
      return;
    }
    const subjectName = subjectLabel ? (picked ?? newSubject.trim()) : null;
    if (subjectLabel && !subjectName) {
      setError(subjects.length ? `Elige para quién es el servicio o escribe el nombre de tu otra ${label}.` : `Escribe el nombre de tu ${label}.`);
      return;
    }
    setError(null);
    onContinue({
      phone: fullPhone(phone.country, phone.national),
      name: known ? null : name,
      subjectName,
      acceptsData: known ? false : acceptsData,
      acceptsFollowUp,
      receivesWhatsApp: acceptsFollowUp || Boolean(known?.whatsapp),
    });
  };

  const changeNumber = () => {
    setGreeting(null);
    setName("");
    setPicked(null);
    setNewSubject("");
    setAcceptsData(false);
    setAcceptsFollowUp(false);
    setError(null);
  };

  return (
    <form className={ui.section} onSubmit={submit} aria-labelledby="pb-identity">
      {!greeting ? (
        <>
          <h2 id="pb-identity" className={styles.stepTitle}>
            ¿Cuál es tu WhatsApp?
          </h2>
          <PhoneField label="Número de WhatsApp" value={phone} onChange={setPhone} hint="Elige tu país y escribe el número sin el indicativo." />
        </>
      ) : (
        <>
          <div aria-live="polite">
            <h2 id="pb-identity" className={styles.stepTitle}>
              {known ? `¡Hola de nuevo, ${known.firstName}!` : greeting.status === "UNCONFIRMED" ? "¡Hola de nuevo!" : "¡Te damos la bienvenida!"}
            </h2>
            <p className={ui.hint}>
              {known
                ? `Nos alegra verte otra vez en ${storeName}.`
                : greeting.status === "UNCONFIRMED"
                  ? "Confirma tus datos para continuar."
                  : "Es tu primera reserva en línea; solo te lo preguntaremos una vez."}{" "}
              <button type="button" className={styles.linkButton} onClick={changeNumber}>
                Cambiar número
              </button>
            </p>
          </div>

          {!known && (
            <label className={ui.field}>
              <span className={ui.label}>Tu nombre</span>
              <input className={ui.input} value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={120} autoComplete="name" />
            </label>
          )}

          {subjectLabel && subjects.length > 0 && (
            <div className={ui.field}>
              <span className={ui.label} id="pb-who">
                ¿Para quién será el servicio?
              </span>
              <div className={styles.who} role="group" aria-labelledby="pb-who">
                {subjects.map((s) => (
                  <button key={s} type="button" className={ui.chip} aria-pressed={picked === s} onClick={() => setPicked(s)}>
                    {s}
                  </button>
                ))}
                <button type="button" className={ui.chip} aria-pressed={picked === null} onClick={() => setPicked(null)}>
                  <Plus size={14} aria-hidden="true" /> Otra {label}
                </button>
              </div>
            </div>
          )}
          {subjectLabel && picked === null && (
            <label className={ui.field}>
              <span className={ui.label}>Nombre de tu {label}</span>
              <input className={ui.input} value={newSubject} onChange={(e) => setNewSubject(e.target.value)} maxLength={80} autoComplete="off" />
            </label>
          )}

          {(!known || !known.followUp) && (
            <div className={styles.consent}>
              {!known && (
                <label className={ui.checkRow}>
                  <input type="checkbox" checked={acceptsData} onChange={(e) => setAcceptsData(e.target.checked)} required />
                  <span>
                    {CONSENT_LABELS.SERVICE} (
                    <Link href={`/${slug}/datos-personales`} target="_blank">
                      ver política
                    </Link>
                    )
                  </span>
                </label>
              )}
              <label className={ui.checkRow}>
                <input type="checkbox" checked={acceptsFollowUp} onChange={(e) => setAcceptsFollowUp(e.target.checked)} />
                <span>{CONSENT_LABELS.FOLLOW_UP}</span>
              </label>
            </div>
          )}
        </>
      )}

      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <div className={styles.stickyAction}>
        <button type="submit" className={ui.btnPrimary} disabled={isPending}>
          {isPending ? "Un momento…" : "Continuar"}
        </button>
      </div>
    </form>
  );
}
