"use client";

import React, { useEffect, useState, useTransition } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { MessageCircle, Plus, Search, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import {
  archiveCustomerAction,
  archiveSubjectAction,
  createCustomerAction,
  getCustomerDetailAction,
  recordCustomerConsentAction,
  saveSubjectAction,
  updateCustomerAction,
} from "@/app/actions/customers";
import type { CustomerDTO, CustomerListItem, SubjectDTO } from "@/lib/modules/customers/customer.repository";
import { describeSubject, type SubjectProfile } from "@/lib/modules/customers/domain/subject-profiles";
import { APPOINTMENT_STATUS_LABELS, type AppointmentStatus } from "@/lib/modules/scheduling/domain/scheduling.types";
import { formatDateKeyLong, formatInZone, formatTimeLabel, toDateKey } from "@/lib/time/zoned";
import { SchedulingShell } from "../SchedulingShell";
import { Drawer } from "../Drawer";
import { PhoneField, type PhoneValue } from "../PhoneField";
import { DEFAULT_PHONE_COUNTRY, fullPhone, isCompletePhone, splitPhone } from "@/lib/phone/countries";
import ui from "../scheduling.module.css";
import styles from "./customers.module.css";

interface Props {
  items: CustomerListItem[];
  total: number;
  query: string;
  profile: SubjectProfile | null;
  timeZone: string;
  canManage: boolean;
}

const AVATAR_TONES = ["#4F46E5", "#0284C7", "#0D9488", "#D97706", "#E11D48", "#16A34A", "#475569"];

/** Stable tone per customer, so the same person always has the same avatar color. */
function avatarStyle(seed: string): React.CSSProperties {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  const tone = AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
  return { background: `color-mix(in srgb, ${tone} 12%, var(--sc-surface))`, color: tone };
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

export function CustomersClient(props: Props) {
  return (
    <SchedulingShell>
      <CustomersInner {...props} />
    </SchedulingShell>
  );
}

function CustomersInner({ items, total, query, profile, timeZone, canManage }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [search, setSearch] = useState(query);
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Debounced URL search so results stay server-rendered and shareable
  useEffect(() => {
    if (search === query) return;
    const timer = setTimeout(() => {
      const params = new URLSearchParams(searchParams.toString());
      if (search.trim()) params.set("q", search.trim());
      else params.delete("q");
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    }, 300);
    return () => clearTimeout(timer);
  }, [search, query, router, pathname, searchParams]);

  return (
    <div className={ui.pageNarrow}>
      <header className={ui.pageHeader}>
        <div>
          <h1 className={ui.title}>Clientes</h1>
          <p className={`${ui.subtitle} ${ui.num}`}>
            {total} cliente{total === 1 ? "" : "s"}
            {profile ? ` con sus ${profile.pluralLabel.toLowerCase()}` : ""}
          </p>
        </div>
        <div className={ui.headerActions}>
          {canManage && (
            <button type="button" className={ui.btnPrimary} onClick={() => setCreating(true)}>
              <Plus size={16} aria-hidden="true" /> Nuevo cliente
            </button>
          )}
        </div>
      </header>

      <label className={ui.field}>
        <span className={ui.srOnly}>Buscar clientes</span>
        <div style={{ position: "relative" }}>
          <Search size={16} aria-hidden="true" style={{ position: "absolute", left: 12, top: 12, color: "var(--sc-text-muted)" }} />
          <input
            className={ui.input}
            style={{ paddingLeft: 36 }}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={profile ? `Buscar por nombre, celular o ${profile.label.toLowerCase()}` : "Buscar por nombre o celular"}
            type="search"
          />
        </div>
      </label>

      {items.length === 0 ? (
        <div className={ui.card}>
          <div className={ui.empty}>
            <Users size={28} strokeWidth={1.5} aria-hidden="true" />
            {query ? "Ningún cliente coincide con la búsqueda." : "Aún no tienes clientes. Se crean al agendar o desde aquí."}
          </div>
        </div>
      ) : (
        <div className={ui.list}>
          {items.map((c) => (
            <button key={c.id} type="button" className={ui.listRow} onClick={() => setOpenId(c.id)}>
              <span className={ui.avatar} style={avatarStyle(c.id)} aria-hidden="true">
                {initials(c.name)}
              </span>
              <span className={ui.listMain}>
                <span className={ui.listTitle}>{c.name}</span>
                <span className={ui.listMeta}>
                  <span className={ui.num}>+{c.phone}</span>
                  {c.subjects.length > 0 && ` · ${c.subjects.map((s) => s.name).join(", ")}`}
                </span>
              </span>
              <span className={styles.nextCol}>
                {c.nextAppointmentAt ? (
                  <>
                    <span className={styles.nextValue}>
                      {formatInZone(new Date(c.nextAppointmentAt), { day: "numeric", month: "short" }, timeZone).replace(".", "")}
                      {" · "}
                      {formatTimeLabel(new Date(c.nextAppointmentAt), timeZone)}
                    </span>
                    <span className={styles.nextLabel}>Próxima cita</span>
                  </>
                ) : c.appointmentsCount ? (
                  <>
                    <span className={styles.nextValue}>{c.appointmentsCount}</span>
                    <span className={styles.nextLabel}>{c.appointmentsCount === 1 ? "cita" : "citas"}</span>
                  </>
                ) : (
                  <span className={styles.nextLabel}>Sin citas</span>
                )}
              </span>
            </button>
          ))}
        </div>
      )}

      {creating && (
        <CustomerFormDrawer
          profile={profile}
          onClose={() => setCreating(false)}
          onSaved={(c) => {
            setCreating(false);
            router.refresh();
            setOpenId(c.id);
          }}
        />
      )}

      {openId && (
        <CustomerDetailDrawer
          key={openId}
          customerId={openId}
          profile={profile}
          timeZone={timeZone}
          canManage={canManage}
          onClose={() => setOpenId(null)}
          onChanged={() => router.refresh()}
        />
      )}
    </div>
  );
}

function CustomerFormDrawer({
  profile,
  customer,
  onClose,
  onSaved,
}: {
  profile: SubjectProfile | null;
  customer?: CustomerDTO;
  onClose: () => void;
  onSaved: (customer: CustomerDTO) => void;
}) {
  const [name, setName] = useState(customer?.name ?? "");
  const stored = customer ? splitPhone(customer.phone) : null;
  const [phone, setPhone] = useState<PhoneValue>(stored ?? { country: DEFAULT_PHONE_COUNTRY, national: "" });
  // A stored number from a country outside the list is edited as plain digits
  const [rawPhone, setRawPhone] = useState(customer && !stored ? customer.phone : null);
  const [email, setEmail] = useState(customer?.email ?? "");
  const [notes, setNotes] = useState(customer?.notes ?? "");
  const [optIn, setOptIn] = useState(customer?.whatsappOptIn ?? true);
  const [subjectName, setSubjectName] = useState("");
  const [isPending, startTransition] = useTransition();

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (rawPhone === null && !isCompletePhone(phone.country, phone.national)) {
      toast.error("El celular está incompleto o no corresponde al país elegido");
      return;
    }
    startTransition(async () => {
      const input = { name, phone: rawPhone ?? fullPhone(phone.country, phone.national), email, notes, whatsappOptIn: optIn };
      const res = customer
        ? await updateCustomerAction(customer.id, input)
        : await createCustomerAction({ ...input, subject: profile && subjectName.trim() ? { kind: profile.kind, name: subjectName } : null });
      if (res.success) {
        toast.success(customer ? "Cliente actualizado" : "Cliente creado");
        onSaved(res.data);
      } else {
        toast.error(res.message);
      }
    });
  };

  return (
    <Drawer
      title={customer ? "Editar cliente" : "Nuevo cliente"}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={ui.btnGhost} onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" form="customer-form" className={ui.btnPrimary} disabled={isPending}>
            {isPending ? "Guardando…" : "Guardar"}
          </button>
        </>
      }
    >
      <form id="customer-form" onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <label className={ui.field}>
          <span className={ui.label}>Nombre</span>
          <input className={ui.input} value={name} onChange={(e) => setName(e.target.value)} required minLength={2} autoComplete="off" />
        </label>
        {rawPhone === null ? (
          <PhoneField label="Celular (WhatsApp)" value={phone} onChange={setPhone} autoComplete="off" />
        ) : (
          <label className={ui.field}>
            <span className={ui.label}>Celular con indicativo del país</span>
            <input className={ui.input} value={rawPhone} onChange={(e) => setRawPhone(e.target.value)} inputMode="tel" required autoComplete="off" />
          </label>
        )}
        <label className={ui.field}>
          <span className={ui.label}>Correo (opcional)</span>
          <input className={ui.input} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
        </label>
        {!customer && profile && (
          <label className={ui.field}>
            <span className={ui.label}>{profile.label} (opcional)</span>
            <input className={ui.input} value={subjectName} onChange={(e) => setSubjectName(e.target.value)} placeholder="Nombre" />
            <span className={ui.hint}>Podrás completar la ficha después.</span>
          </label>
        )}
        <label className={ui.field}>
          <span className={ui.label}>Notas</span>
          <textarea className={ui.textarea} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} />
        </label>
        <label className={ui.checkRow}>
          <input type="checkbox" checked={optIn} onChange={(e) => setOptIn(e.target.checked)} />
          <span>Acepta recordatorios de citas por WhatsApp</span>
        </label>
      </form>
    </Drawer>
  );
}

type Detail = Extract<Awaited<ReturnType<typeof getCustomerDetailAction>>, { success: true }>["data"];

function CustomerDetailDrawer({
  customerId,
  profile,
  timeZone,
  canManage,
  onClose,
  onChanged,
}: {
  customerId: string;
  profile: SubjectProfile | null;
  timeZone: string;
  canManage: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [editing, setEditing] = useState(false);
  const [subjectEditing, setSubjectEditing] = useState<SubjectDTO | "new" | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;
    getCustomerDetailAction(customerId).then((res) => {
      if (cancelled) return;
      if (res.success) setDetail(res.data);
      else toast.error(res.message);
    });
    return () => {
      cancelled = true;
    };
  }, [customerId]);

  const refresh = async () => {
    const res = await getCustomerDetailAction(customerId);
    if (res.success) setDetail(res.data);
    onChanged();
  };

  if (editing && detail) {
    return (
      <CustomerFormDrawer
        profile={profile}
        customer={detail.customer}
        onClose={() => setEditing(false)}
        onSaved={() => {
          setEditing(false);
          refresh();
        }}
      />
    );
  }

  if (subjectEditing && detail && profile) {
    return (
      <SubjectFormDrawer
        profile={profile}
        customerId={customerId}
        subject={subjectEditing === "new" ? null : subjectEditing}
        onClose={() => setSubjectEditing(null)}
        onSaved={() => {
          setSubjectEditing(null);
          refresh();
        }}
      />
    );
  }

  const c = detail?.customer;

  return (
    <Drawer
      title={c?.name ?? "Cliente"}
      onClose={onClose}
      footer={
        canManage && c ? (
          confirmArchive ? (
            <>
              <span className={ui.hint} style={{ marginRight: "auto", alignSelf: "center" }}>
                Se ocultará de la lista; su historial se conserva.
              </span>
              <button type="button" className={ui.btnGhost} onClick={() => setConfirmArchive(false)}>
                No
              </button>
              <button
                type="button"
                className={ui.btnDanger}
                disabled={isPending}
                onClick={() =>
                  startTransition(async () => {
                    const res = await archiveCustomerAction(c.id);
                    if (res.success) {
                      toast.success("Cliente archivado");
                      onChanged();
                      onClose();
                    } else toast.error(res.message);
                  })
                }
              >
                Archivar
              </button>
            </>
          ) : (
            <>
              <button type="button" className={ui.btnDanger} onClick={() => setConfirmArchive(true)} style={{ marginRight: "auto" }}>
                Archivar
              </button>
              <button type="button" className={ui.btn} onClick={() => setEditing(true)}>
                Editar datos
              </button>
            </>
          )
        ) : undefined
      }
    >
      {!c ? (
        <p className={ui.hint} aria-live="polite">
          Cargando…
        </p>
      ) : (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span className={ui.avatar} style={avatarStyle(c.id)} aria-hidden="true">
              {initials(c.name)}
            </span>
            <div className={ui.listMain}>
              <span className={`${ui.listMeta} ${ui.num}`}>+{c.phone}</span>
              {c.email && <span className={ui.listMeta}>{c.email}</span>}
            </div>
            <a className={ui.btn} href={`https://wa.me/${c.phone}`} target="_blank" rel="noopener noreferrer">
              <MessageCircle size={16} aria-hidden="true" /> WhatsApp
            </a>
          </div>
          <ConsentSection customer={c} timeZone={timeZone} canManage={canManage} onChanged={refresh} />
          {!c.whatsappOptIn && <p className={ui.hint}>No recibe recordatorios por WhatsApp.</p>}
          {c.notes && <p style={{ margin: 0, fontSize: "0.875rem", whiteSpace: "pre-wrap" }}>{c.notes}</p>}

          {profile && (
            <section className={ui.section} aria-labelledby="cd-subjects">
              <div className={ui.cardHeader}>
                <h3 id="cd-subjects" className={ui.sectionTitle}>
                  {profile.pluralLabel}
                </h3>
                {canManage && (
                  <button type="button" className={ui.btnGhost} onClick={() => setSubjectEditing("new")}>
                    <Plus size={15} aria-hidden="true" /> Agregar
                  </button>
                )}
              </div>
              {c.subjects.length === 0 ? (
                <p className={ui.hint}>Sin {profile.pluralLabel.toLowerCase()} registradas.</p>
              ) : (
                <div className={ui.list}>
                  {c.subjects.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className={ui.listRow}
                      onClick={() => canManage && setSubjectEditing(s)}
                      aria-label={`${s.name}${canManage ? ", editar ficha" : ""}`}
                    >
                      <span className={ui.listMain}>
                        <span className={ui.listTitle}>{s.name}</span>
                        <span className={ui.listMeta}>{describeSubject(profile, s.attributes) || "Ficha sin completar"}</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

          <section className={ui.section} aria-labelledby="cd-history">
            <h3 id="cd-history" className={ui.sectionTitle}>
              Citas
            </h3>
            {detail.appointments.length === 0 ? (
              <p className={ui.hint}>Sin citas todavía.</p>
            ) : (
              <div className={ui.list}>
                {detail.appointments.map((a) => (
                  <div key={a.id} className={ui.listRow} style={{ cursor: "default" }}>
                    <span className={ui.listMain}>
                      <span className={`${ui.listTitle} ${ui.sentence}`}>
                        {formatDateKeyLong(toDateKey(new Date(a.startsAt), timeZone))} · {formatTimeLabel(new Date(a.startsAt), timeZone)}
                      </span>
                      <span className={ui.listMeta}>
                        {[a.subjectName, a.services.join(", ")].filter(Boolean).join(" · ") || "Sin servicio"}
                      </span>
                    </span>
                    <span className={ui[`badge${a.status}`]}>{APPOINTMENT_STATUS_LABELS[a.status as AppointmentStatus] ?? a.status}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </Drawer>
  );
}

/** Authorizations the customer gave, and how the store records one it obtained in person. */
function ConsentSection({
  customer,
  timeZone,
  canManage,
  onChanged,
}: {
  customer: CustomerDTO;
  timeZone: string;
  canManage: boolean;
  onChanged: () => Promise<void>;
}) {
  const [recording, setRecording] = useState<"SERVICE" | "FOLLOW_UP" | null>(null);
  const [how, setHow] = useState("");
  const [isPending, startTransition] = useTransition();
  const rows = [
    { purpose: "SERVICE" as const, label: "Gestionar sus citas", at: customer.dataConsentAt },
    { purpose: "FOLLOW_UP" as const, label: "Avisos de próxima cita", at: customer.followUpConsentAt },
  ];

  const save = (purpose: "SERVICE" | "FOLLOW_UP", granted: boolean) =>
    startTransition(async () => {
      const res = await recordCustomerConsentAction(customer.id, { purpose, granted, note: granted ? how : null });
      if (res.success) {
        toast.success(granted ? "Autorización registrada" : "Autorización retirada");
        setRecording(null);
        setHow("");
        await onChanged();
      } else toast.error(res.message);
    });

  return (
    <section className={ui.section} aria-labelledby="cd-consent">
      <h3 id="cd-consent" className={ui.sectionTitle}>
        Autorizaciones de datos
      </h3>
      {rows.map((r) => (
        <div key={r.purpose} className={styles.consentRow}>
          <span className={ui.listMain}>
            <span>{r.label}</span>
            <span className={ui.listMeta}>
              {r.at ? `Autorizado el ${formatInZone(new Date(r.at), { day: "numeric", month: "long", year: "numeric" }, timeZone)}` : "Sin autorización"}
            </span>
          </span>
          {canManage &&
            (r.at ? (
              <button type="button" className={ui.btnGhost} disabled={isPending} onClick={() => save(r.purpose, false)}>
                Retirar
              </button>
            ) : (
              (r.purpose === "SERVICE" || customer.dataConsentAt) &&
              recording !== r.purpose && (
                <button type="button" className={ui.btnGhost} onClick={() => setRecording(r.purpose)}>
                  Registrar
                </button>
              )
            ))}
        </div>
      ))}
      {recording && (
        <form
          className={ui.section}
          onSubmit={(e) => {
            e.preventDefault();
            save(recording, true);
          }}
        >
          <label className={ui.field}>
            <span className={ui.label}>¿Cómo dio la autorización?</span>
            <input className={ui.input} value={how} onChange={(e) => setHow(e.target.value)} required minLength={4} maxLength={300} placeholder="Ej. Firmó el formato en el local" />
            <span className={ui.hint}>Regístrala solo si el cliente ya la dio. Queda guardada con la fecha y tu usuario.</span>
          </label>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="submit" className={ui.btn} disabled={isPending}>
              Guardar autorización
            </button>
            <button type="button" className={ui.btnGhost} onClick={() => setRecording(null)}>
              Cancelar
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

function SubjectFormDrawer({
  profile,
  customerId,
  subject,
  onClose,
  onSaved,
}: {
  profile: SubjectProfile;
  customerId: string;
  subject: SubjectDTO | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(subject?.name ?? "");
  const [attrs, setAttrs] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(subject?.attributes ?? {}).map(([k, v]) => [k, String(v)]))
  );
  const [notes, setNotes] = useState(subject?.notes ?? "");
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [isPending, startTransition] = useTransition();

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    startTransition(async () => {
      const res = await saveSubjectAction(customerId, subject?.id ?? null, { kind: profile.kind, name, attributes: attrs, notes });
      if (res.success) {
        toast.success("Ficha guardada");
        onSaved();
      } else toast.error(res.message);
    });
  };

  return (
    <Drawer
      title={subject ? subject.name : `Nueva ${profile.label.toLowerCase()}`}
      onClose={onClose}
      footer={
        <>
          {subject &&
            (confirmRemove ? (
              <button
                type="button"
                className={ui.btnDanger}
                style={{ marginRight: "auto" }}
                disabled={isPending}
                onClick={() =>
                  startTransition(async () => {
                    const res = await archiveSubjectAction(subject.id);
                    if (res.success) {
                      toast.success("Ficha archivada");
                      onSaved();
                    } else toast.error(res.message);
                  })
                }
              >
                Confirmar
              </button>
            ) : (
              <button
                type="button"
                className={ui.iconBtnGhost}
                style={{ marginRight: "auto" }}
                aria-label="Archivar ficha"
                onClick={() => setConfirmRemove(true)}
              >
                <Trash2 size={16} />
              </button>
            ))}
          <button type="button" className={ui.btnGhost} onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" form="subject-form" className={ui.btnPrimary} disabled={isPending}>
            {isPending ? "Guardando…" : "Guardar"}
          </button>
        </>
      }
    >
      <form id="subject-form" onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <label className={ui.field}>
          <span className={ui.label}>Nombre</span>
          <input className={ui.input} value={name} onChange={(e) => setName(e.target.value)} required autoComplete="off" />
        </label>
        <div className={ui.row}>
          {profile.fields
            .filter((f) => f.type !== "textarea")
            .map((field) => (
              <label key={field.key} className={ui.field}>
                <span className={ui.label}>{field.label}</span>
                {field.type === "select" ? (
                  <select
                    className={ui.select}
                    value={attrs[field.key] ?? ""}
                    onChange={(e) => setAttrs((p) => ({ ...p, [field.key]: e.target.value }))}
                  >
                    <option value="">—</option>
                    {field.options?.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    className={ui.input}
                    type={field.type === "number" ? "number" : field.type === "date" ? "date" : "text"}
                    step={field.type === "number" ? "0.1" : undefined}
                    min={field.min}
                    max={field.max}
                    maxLength={field.maxLength}
                    placeholder={field.placeholder}
                    value={attrs[field.key] ?? ""}
                    onChange={(e) => setAttrs((p) => ({ ...p, [field.key]: e.target.value }))}
                  />
                )}
              </label>
            ))}
        </div>
        {profile.fields
          .filter((f) => f.type === "textarea")
          .map((field) => (
            <label key={field.key} className={ui.field}>
              <span className={ui.label}>{field.label}</span>
              <textarea
                className={ui.textarea}
                maxLength={field.maxLength}
                placeholder={field.placeholder}
                value={attrs[field.key] ?? ""}
                onChange={(e) => setAttrs((p) => ({ ...p, [field.key]: e.target.value }))}
              />
            </label>
          ))}
        <label className={ui.field}>
          <span className={ui.label}>Notas</span>
          <textarea className={ui.textarea} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} />
        </label>
      </form>
    </Drawer>
  );
}
