"use client";

import React, { useState } from "react";
import {
  LifeBuoy,
  Plus,
  X,
  CheckCircle2,
  Clock,
  AlertTriangle,
  MessageSquare,
  Send,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { formatDateTime } from "@/lib/subscription-utils";
import type { SupportTicketRecord } from "@/lib/repositories/support-ticket.repository";
import { createTenantSupportTicketAction } from "@/app/actions/support-tickets";
import { toast } from "sonner";
import styles from "./SupportTicketsClient.module.css";

interface Props {
  initialTickets: SupportTicketRecord[];
  restaurantName: string;
}

const CATEGORY_LABELS: Record<string, string> = {
  GENERAL: "General",
  TECHNICAL: "Algo no funciona",
  BILLING: "Pagos y suscripción",
  FEATURE_REQUEST: "Sugerencia",
  ONBOARDING: "Ayuda para configurar",
};

const PRIORITY_LABELS: Record<string, string> = {
  LOW: "Baja",
  MEDIUM: "Media",
  HIGH: "Alta",
  URGENT: "Urgente",
};

const STATUS_LABELS: Record<string, string> = {
  OPEN: "Recibida",
  IN_PROGRESS: "En revisión",
  RESOLVED: "Resuelta",
  CLOSED: "Cerrada",
};

export function SupportTicketsClient({ initialTickets, restaurantName }: Props) {
  const [tickets, setTickets] = useState<SupportTicketRecord[]>(initialTickets);
  const [isCreating, setIsCreating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<
    "TECHNICAL" | "BILLING" | "FEATURE_REQUEST" | "ONBOARDING" | "GENERAL"
  >("TECHNICAL");
  const [priority, setPriority] = useState<
    "LOW" | "MEDIUM" | "HIGH" | "URGENT"
  >("MEDIUM");
  const [description, setDescription] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) {
      toast.error("Por favor completa el asunto y la descripción");
      return;
    }

    setIsSubmitting(true);
    const res = await createTenantSupportTicketAction({
      title: title.trim(),
      description: description.trim(),
      category,
      priority,
    });
    setIsSubmitting(false);

    if (res.success && res.data) {
      toast.success(res.message);
      setTickets([res.data, ...tickets]);
      setIsCreating(false);
      setTitle("");
      setDescription("");
      setCategory("TECHNICAL");
      setPriority("MEDIUM");
    } else {
      toast.error(res.message || "No se pudo enviar la solicitud. Inténtalo otra vez.");
    }
  };

  return (
    <div className={styles.container}>
      {/* Header Card */}
      <div className={styles.headerCard}>
        <div className={styles.headerTitleGroup}>
          <h2 className={styles.title}>Tus solicitudes</h2>
          <p className={styles.subtitle}>
            Escríbenos una duda o un problema de {restaurantName} y te respondemos aquí.
          </p>
        </div>

        <div className={styles.headerActions}>
          <Button
            size="sm"
            variant={isCreating ? "ghost" : "primary"}
            icon={isCreating ? <X size={14} /> : <Plus size={14} />}
            onClick={() => setIsCreating(!isCreating)}
          >
            {isCreating ? "Cancelar" : "Nueva solicitud"}
          </Button>
        </div>
      </div>

      {/* Ticket Creation Form */}
      {isCreating && (
        <form onSubmit={handleSubmit} className={styles.formCard}>
          <h3 className={styles.formTitle}>¿En qué te ayudamos?</h3>

          <div className={styles.formGroup}>
            <label htmlFor="support-title" className={styles.label}>Asunto</label>
            <input id="support-title"
              type="text"
              className={styles.input}
              placeholder="Ej. No me llegan los pedidos por WhatsApp"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div className={styles.formGrid}>
            <div className={styles.formGroup}>
              <label htmlFor="support-topic" className={styles.label}>Tema</label>
              <select id="support-topic"
                className={styles.select}
                value={category}
                onChange={(e) => setCategory(e.target.value as any)}
              >
                <option value="TECHNICAL">Algo no funciona</option>
                <option value="BILLING">Pagos y suscripción</option>
                <option value="FEATURE_REQUEST">Sugerir una mejora</option>
                <option value="ONBOARDING">Ayuda para configurar mi tienda</option>
                <option value="GENERAL">Otra pregunta</option>
              </select>
            </div>

            <div className={styles.formGroup}>
              <label htmlFor="support-priority" className={styles.label}>¿Qué tan urgente es?</label>
              <select id="support-priority"
                className={styles.select}
                value={priority}
                onChange={(e) => setPriority(e.target.value as any)}
              >
                <option value="LOW">Baja: puede esperar</option>
                <option value="MEDIUM">Media: durante el día</option>
                <option value="HIGH">Alta: afecta mis pedidos</option>
                <option value="URGENT">Urgente: mi tienda no funciona</option>
              </select>
            </div>
          </div>

          <div className={styles.formGroup}>
            <label htmlFor="support-detail" className={styles.label}>Cuéntanos qué pasó</label>
            <textarea id="support-detail"
              className={styles.textarea}
              rows={4}
              placeholder="Qué intentabas hacer, qué viste en pantalla y desde qué dispositivo."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
          </div>

          <div className={styles.formActions}>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setIsCreating(false)}
              disabled={isSubmitting}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              size="sm"
              variant="primary"
              icon={<Send size={13} />}
              disabled={isSubmitting}
            >
              {isSubmitting ? "Enviando..." : "Enviar solicitud"}
            </Button>
          </div>
        </form>
      )}

      {/* Tickets List */}
      {tickets.length === 0 ? (
        <div className={styles.emptyCard}>
          <LifeBuoy size={32} color="#94A3B8" />
          <h4 className={styles.emptyTitle}>Aún no has enviado solicitudes</h4>
          <p className={styles.emptyText}>
            Si algo no funciona o tienes una duda, escríbenos y verás la respuesta en esta página.
          </p>
          <Button
            size="sm"
            variant="outline"
            icon={<Plus size={14} />}
            onClick={() => setIsCreating(true)}
          >
            Enviar mi primera solicitud
          </Button>
        </div>
      ) : (
        <div className={styles.ticketsList}>
          {tickets.map((t) => (
            <div key={t.id} className={styles.ticketCard}>
              <div className={styles.ticketHeader}>
                <div className={styles.ticketTitleGroup}>
                  <h4 className={styles.ticketTitle}>{t.title}</h4>
                  <div className={styles.ticketMeta}>
                    <span>Enviada el {formatDateTime(t.createdAt)}</span>
                    {t.authorName && <span>· {t.authorName}</span>}
                  </div>
                </div>

                <div className={styles.badgesGroup}>
                  <span className={`${styles.badge} ${styles["badge--category"]}`}>
                    {CATEGORY_LABELS[t.category] || t.category}
                  </span>
                  <span className={`${styles.badge} ${styles[`badge--${t.priority}`]}`}>
                    {PRIORITY_LABELS[t.priority] || t.priority}
                  </span>
                  <span className={`${styles.badge} ${styles[`badge--${t.status}`]}`}>
                    {STATUS_LABELS[t.status] || t.status}
                  </span>
                </div>
              </div>

              <p className={styles.descriptionText}>{t.description}</p>

              {t.notes && (
                <div className={styles.adminNoteBox}>
                  <span className={styles.adminNoteHeader}>
                    <ShieldCheck size={12} /> Respuesta de Lumbral
                  </span>
                  <span>{t.notes}</span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
