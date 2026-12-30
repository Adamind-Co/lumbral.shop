"use client";

import React, { useMemo, useRef, useState } from "react";
import { Bold, Italic, RotateCcw, Strikethrough } from "lucide-react";
import { MAX_TEMPLATE_LENGTH, templateError } from "@/lib/modules/messaging/template-engine";
import {
  DEFAULT_MESSAGE_TEMPLATES,
  MESSAGE_TEMPLATE_KEYS,
  renderAppointmentMessage,
  resolveVariable,
  TEMPLATE_VARIABLES,
  type MessageTemplateKey,
  type MessageTemplates,
} from "@/lib/modules/scheduling/domain/message-templates";
import { addDays, zonedTimeToUtc, type DateKey } from "@/lib/time/zoned";
import ui from "../scheduling.module.css";
import styles from "./settings.module.css";

const TAB_LABELS: Record<MessageTemplateKey, string> = {
  REQUESTED: "Solicitud",
  CONFIRMED: "Confirmada",
  CANCELLED: "Cancelada",
  REMINDER: "Recordatorio",
};

const FORMATS = [
  { mark: "*", label: "Negrita", Icon: Bold },
  { mark: "_", label: "Cursiva", Icon: Italic },
  { mark: "~", label: "Tachado", Icon: Strikethrough },
];

/** First invalid message, so the settings form can block saving. */
export function firstTemplateError(templates: MessageTemplates): string | null {
  for (const key of MESSAGE_TEMPLATE_KEYS) {
    const error = templates[key] ? templateError(templates[key], resolveVariable) : null;
    if (error) return `${TAB_LABELS[key]}: ${error}`;
  }
  return null;
}

/** WhatsApp formatting as React nodes; text is never injected as HTML. */
function formatWhatsApp(text: string): React.ReactNode[] {
  return text.split(/(\*[^*\n]+\*|~[^~\n]+~|(?<![\w/])_[^_\n]+_(?!\w))/g).map((part, i) => {
    const inner = part.slice(1, -1);
    if (part.length > 2 && part[0] === part[part.length - 1]) {
      if (part[0] === "*") return <strong key={i}>{inner}</strong>;
      if (part[0] === "_") return <em key={i}>{inner}</em>;
      if (part[0] === "~") return <s key={i}>{inner}</s>;
    }
    return part;
  });
}

interface Props {
  value: MessageTemplates;
  onChange: (value: MessageTemplates) => void;
  storeName: string;
  storeAddress: string | null;
  hasSubject: boolean;
  /** Public cancel page, or null when customers do not book online */
  sampleManageUrl: string | null;
  timeZone: string;
  today: DateKey;
}

export function MessageTemplatesEditor({
  value,
  onChange,
  storeName,
  storeAddress,
  hasSubject,
  sampleManageUrl,
  timeZone,
  today,
}: Props) {
  const [active, setActive] = useState<MessageTemplateKey>("CONFIRMED");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const text = value[active] ?? DEFAULT_MESSAGE_TEMPLATES[active];
  const customized = text !== DEFAULT_MESSAGE_TEMPLATES[active];
  const error = templateError(text, resolveVariable);

  const preview = useMemo(
    () =>
      renderAppointmentMessage(
        active,
        { [active]: text },
        {
          storeName,
          storeAddress,
          timeZone,
          customerName: "Laura Gómez",
          subjectName: hasSubject ? "Toby" : null,
          services: [hasSubject ? "Baño y corte" : "Corte"],
          startsAt: zonedTimeToUtc(addDays(today, 1), "10:00", timeZone),
          isPending: active === "REQUESTED",
          manageUrl: sampleManageUrl,
        }
      ),
    [active, text, storeName, storeAddress, hasSubject, sampleManageUrl, timeZone, today]
  );

  const setText = (next: string) => {
    const copy = { ...value };
    // Unchanged messages are left out, so they keep following the default text
    if (next === DEFAULT_MESSAGE_TEMPLATES[active]) delete copy[active];
    else copy[active] = next;
    onChange(copy);
  };

  /** Replaces the selection and leaves the cursor ready to keep typing. */
  const edit = (build: (selected: string) => { insert: string; cursor: number }) => {
    const el = textareaRef.current;
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    const { insert, cursor } = build(text.slice(start, end));
    const next = text.slice(0, start) + insert + text.slice(end);
    if (next.length > MAX_TEMPLATE_LENGTH) return;
    setText(next);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + cursor, start + cursor);
    });
  };

  return (
    <div className={ui.card}>
      <div>
        <h2 className={ui.cardTitle}>Textos de los mensajes</h2>
        <p className={ui.subtitle}>Escríbelos a tu manera. Los datos entre llaves se llenan solos con los de cada cita.</p>
      </div>

      <div className={`${ui.segment} ${styles.templateTabs}`} role="group" aria-label="Mensaje">
        {MESSAGE_TEMPLATE_KEYS.map((key) => (
          <button key={key} type="button" aria-pressed={active === key} onClick={() => setActive(key)}>
            {TAB_LABELS[key]}
          </button>
        ))}
      </div>

      <div className={styles.templateGrid}>
        <div className={ui.field}>
          <div className={styles.templateToolbar}>
            {FORMATS.map(({ mark, label, Icon }) => (
              <button
                key={mark}
                type="button"
                className={ui.iconBtnGhost}
                aria-label={label}
                title={label}
                onClick={() =>
                  edit((selected) => ({
                    insert: `${mark}${selected}${mark}`,
                    cursor: selected ? selected.length + 2 : 1,
                  }))
                }
              >
                <Icon size={16} />
              </button>
            ))}
            {customized && (
              <button
                type="button"
                className={ui.btnGhost}
                style={{ marginLeft: "auto" }}
                onClick={() => setText(DEFAULT_MESSAGE_TEMPLATES[active])}
              >
                <RotateCcw size={15} aria-hidden="true" /> Usar el original
              </button>
            )}
          </div>
          <textarea
            ref={textareaRef}
            className={`${ui.textarea} ${styles.templateInput}`}
            aria-label={`Texto del mensaje: ${TAB_LABELS[active]}`}
            aria-invalid={Boolean(error)}
            aria-describedby="template-status"
            value={text}
            maxLength={MAX_TEMPLATE_LENGTH}
            onChange={(e) => setText(e.target.value)}
          />
          <span id="template-status" className={error ? styles.templateError : ui.hint} aria-live="polite">
            {error ?? (text.trim() ? `${text.length} de ${MAX_TEMPLATE_LENGTH} caracteres` : "Vacío: se enviará el texto original.")}
          </span>
        </div>

        <div className={ui.field}>
          <span className={ui.label}>Así lo recibe tu cliente</span>
          <div className={styles.chatPreview}>
            <div className={styles.chatBubble}>{formatWhatsApp(preview)}</div>
          </div>
        </div>
      </div>

      <div className={ui.field}>
        <span className={ui.label}>Insertar un dato</span>
        <div className={styles.variableChips} role="group" aria-label="Insertar un dato">
          {TEMPLATE_VARIABLES.filter((v) => hasSubject || !v.needsSubject).map((v) => (
            <button
              key={v.key}
              type="button"
              className={ui.chip}
              title={`{{${v.key}}}`}
              onClick={() => edit(() => ({ insert: `{{${v.key}}}`, cursor: v.key.length + 4 }))}
            >
              {v.label}
            </button>
          ))}
        </div>
        <span className={ui.hint}>Si una línea depende de un dato que falta, como la dirección, no se envía esa línea.</span>
      </div>
    </div>
  );
}
