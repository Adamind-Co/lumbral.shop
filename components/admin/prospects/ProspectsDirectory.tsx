"use client";

import React, { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  Search,
  MessageCircle,
  UserPlus,
  Pencil,
  Trash2,
  Rocket,
  Users,
  CheckCircle2,
  Clock,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
  FloatingInput,
  FloatingSelect,
  FloatingTextarea,
} from "@/components/ui/FloatingField";
import { Modal } from "@/components/ui/Modal";
import { ConfirmationModal } from "@/components/ui/ConfirmationModal";
import {
  createProspectAction,
  deleteProspectAction,
  updateProspectAction,
} from "@/app/actions/prospects";
import { normalizeWhatsAppPhone } from "@/lib/storefront/core/whatsapp-message";
import type {
  ProspectPriority,
  ProspectRecord,
  ProspectStatus,
} from "@/lib/repositories/prospect.repository";
import type { CreateClientInitialValues } from "../clients/CreateClientModal";
import { toast } from "sonner";
import styles from "./ProspectsDirectory.module.css";

interface Props {
  prospects: ProspectRecord[];
  onConvertToClient: (initial: CreateClientInitialValues) => void;
}

const STATUS_OPTIONS: Array<{ value: ProspectStatus; label: string }> = [
  { value: "NEW", label: "Nuevo" },
  { value: "CONTACTED", label: "Contactado" },
  { value: "DEMO_SCHEDULED", label: "Demo Agendada" },
  { value: "PILOT", label: "En Piloto" },
  { value: "CONVERTED", label: "Convertido" },
  { value: "LOST", label: "Descartado" },
];

export function ProspectsDirectory({ prospects, onConvertToClient }: Props) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProspectRecord | null>(null);
  const [isPending, startTransition] = useTransition();

  // Form state
  const [businessName, setBusinessName] = useState("");
  const [contactName, setContactName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [email, setEmail] = useState("");
  const [city, setCity] = useState("");
  const [businessCategory, setBusinessCategory] = useState("GENERAL");
  const [instagramUrl, setInstagramUrl] = useState("");
  const [status, setStatus] = useState<ProspectStatus>("NEW");
  const [priority, setPriority] = useState<ProspectPriority>("MEDIUM");
  const [source, setSource] = useState("");
  const [notes, setNotes] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<ProspectRecord | null>(null);

  const openCreateModal = () => {
    setEditing(null);
    setBusinessName("");
    setContactName("");
    setWhatsapp("");
    setEmail("");
    setCity("");
    setBusinessCategory("GENERAL");
    setInstagramUrl("");
    setStatus("NEW");
    setPriority("MEDIUM");
    setSource("Visita presencial");
    setNotes("");
    setIsModalOpen(true);
  };

  const openEditModal = (p: ProspectRecord) => {
    setEditing(p);
    setBusinessName(p.businessName);
    setContactName(p.contactName || "");
    setWhatsapp(p.whatsapp || p.phone || "");
    setEmail(p.email || "");
    setCity(p.city || "");
    setBusinessCategory(p.businessCategory || "GENERAL");
    setInstagramUrl(p.instagramUrl || "");
    setStatus((p.status as ProspectStatus) || "NEW");
    setPriority((p.priority as ProspectPriority) || "MEDIUM");
    setSource(p.source || "");
    setNotes(p.notes || "");
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!businessName.trim()) {
      toast.error("El nombre del negocio es obligatorio");
      return;
    }

    startTransition(async () => {
      const payload = {
        businessName: businessName.trim(),
        contactName: contactName.trim() || undefined,
        whatsapp: whatsapp.trim() || undefined,
        email: email.trim() || undefined,
        city: city.trim() || undefined,
        businessCategory,
        instagramUrl: instagramUrl.trim() || undefined,
        status,
        priority,
        source: source.trim() || undefined,
        notes: notes.trim() || undefined,
      };

      const res = editing
        ? await updateProspectAction({ id: editing.id, ...payload })
        : await createProspectAction(payload);

      if (res.success) {
        toast.success(res.message);
        setIsModalOpen(false);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const handleQuickStatusChange = (id: string, nextStatus: ProspectStatus) => {
    startTransition(async () => {
      const res = await updateProspectAction({ id, status: nextStatus });
      if (res.success) {
        toast.success("Estado actualizado");
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    startTransition(async () => {
      const res = await deleteProspectAction(target.id);
      if (res.success) {
        toast.success(res.message);
        setDeleteTarget(null);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const handleConvert = (p: ProspectRecord) => {
    onConvertToClient({
      prospectId: p.id,
      businessName: p.businessName,
      businessCategory: p.businessCategory,
      city: p.city || undefined,
      whatsappNumber: p.whatsapp || p.phone || undefined,
      ownerName: p.contactName || p.businessName,
      ownerEmail: p.email || undefined,
    });
  };

  const filtered = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return prospects.filter((p) => {
      if (statusFilter !== "ALL" && p.status !== statusFilter) return false;
      if (q) {
        const hay = [p.businessName, p.contactName, p.city, p.whatsapp, p.email, p.source]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [prospects, searchQuery, statusFilter]);

  const pilotCount = prospects.filter((p) => p.status === "PILOT").length;
  const followUpCount = prospects.filter(
    (p) => p.status === "NEW" || p.status === "CONTACTED" || p.status === "DEMO_SCHEDULED"
  ).length;
  const convertedCount = prospects.filter((p) => p.status === "CONVERTED").length;

  return (
    <div className={styles.wrapper}>
      <div className={styles.header}>
        <div>
          <h2 className={styles.title}>Pilotos y Potenciales Clientes</h2>
          <p className={styles.subtitle}>
            Registra prospectos visitados en campo, haz seguimiento por WhatsApp y conviértelos en tiendas activas en 1 clic.
          </p>
        </div>

        <Button variant="primary" icon={<Plus size={16} />} onClick={openCreateModal}>
          Nuevo Prospecto
        </Button>
      </div>

      {/* KPI Strip */}
      <div className={styles.kpiRow}>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>
            Total Prospectos <Users size={14} />
          </span>
          <span className={styles.kpiValue}>{prospects.length}</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>
            En Piloto <Rocket size={14} style={{ color: "#0B3B2E" }} />
          </span>
          <span className={styles.kpiValue} style={{ color: "#0B3B2E" }}>
            {pilotCount}
          </span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>
            Por Seguimiento <Clock size={14} style={{ color: "#D97706" }} />
          </span>
          <span className={styles.kpiValue} style={{ color: "#D97706" }}>
            {followUpCount}
          </span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>
            Convertidos <CheckCircle2 size={14} style={{ color: "#16A34A" }} />
          </span>
          <span className={styles.kpiValue} style={{ color: "#16A34A" }}>
            {convertedCount}
          </span>
        </div>
      </div>

      {/* Controls */}
      <div className={styles.controlsBar}>
        <div className={styles.searchBox}>
          <Search size={15} className={styles.searchIcon} />
          <input
            type="text"
            className={styles.searchInput}
            placeholder="Buscar por negocio, contacto, ciudad o WhatsApp..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <select
          className={styles.filterSelect}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="ALL">Todos los estados</option>
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className={styles.tableContainer}>
          <div className={styles.emptyState}>
            <p>No hay prospectos registrados con los filtros actuales.</p>
            {prospects.length === 0 && (
              <div style={{ marginTop: 12 }}>
                <Button variant="primary" icon={<Plus size={15} />} onClick={openCreateModal}>
                  Registrar Primer Prospecto
                </Button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className={`${styles.tableContainer} ${styles.desktopOnly}`}>
            <div className={styles.tableScroll}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Negocio / Contacto</th>
                    <th>Estado</th>
                    <th>Prioridad</th>
                    <th>Origen / Notas</th>
                    <th style={{ textAlign: "right" }}>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((p) => {
                    const waPhone = normalizeWhatsAppPhone(p.whatsapp || p.phone);
                    return (
                      <tr key={p.id}>
                        <td>
                          <div style={{ fontWeight: 600, color: "#0F172A" }}>{p.businessName}</div>
                          <div style={{ fontSize: 12, color: "#64748B" }}>
                            {[p.contactName, p.city, p.whatsapp || p.phone].filter(Boolean).join(" • ")}
                          </div>
                        </td>
                        <td>
                          <select
                            className={styles.statusSelect}
                            value={p.status}
                            disabled={isPending}
                            onChange={(e) =>
                              handleQuickStatusChange(p.id, e.target.value as ProspectStatus)
                            }
                          >
                            {STATUS_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <span
                            className={`${styles.priorityBadge} ${
                              styles[`priority--${p.priority}`] || ""
                            }`}
                          >
                            {p.priority}
                          </span>
                        </td>
                        <td style={{ maxWidth: 260, fontSize: 12.5, color: "#475569" }}>
                          {p.source && <div style={{ fontWeight: 600 }}>{p.source}</div>}
                          {p.notes && (
                            <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              {p.notes}
                            </div>
                          )}
                        </td>
                        <td style={{ textAlign: "right" }}>
                          <div style={{ display: "inline-flex", gap: 6, justifyContent: "flex-end" }}>
                            {waPhone && (
                              <a
                                href={`https://wa.me/${waPhone}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 4,
                                  padding: "6px 10px",
                                  borderRadius: 6,
                                  background: "#DCFCE7",
                                  color: "#15803D",
                                  fontSize: 12,
                                  fontWeight: 600,
                                  textDecoration: "none",
                                }}
                              >
                                <MessageCircle size={13} />
                                WhatsApp
                              </a>
                            )}
                            {p.status !== "CONVERTED" && (
                              <Button
                                size="sm"
                                variant="primary"
                                icon={<UserPlus size={13} />}
                                onClick={() => handleConvert(p)}
                              >
                                Convertir
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              icon={<Pencil size={13} />}
                              onClick={() => openEditModal(p)}
                            >
                              Editar
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              icon={<Trash2 size={13} />}
                              onClick={() => setDeleteTarget(p)}
                            >
                              Eliminar
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Cards */}
          <div className={styles.mobileCardList}>
            {filtered.map((p) => {
              const waPhone = normalizeWhatsAppPhone(p.whatsapp || p.phone);
              return (
                <div key={p.id} className={styles.mobileCard}>
                  <div className={styles.mobileCardTop}>
                    <div>
                      <div style={{ fontWeight: 700, color: "#0F172A" }}>{p.businessName}</div>
                      <div style={{ fontSize: 12, color: "#64748B" }}>
                        {[p.contactName, p.city].filter(Boolean).join(" • ")}
                      </div>
                    </div>
                    <span
                      className={`${styles.priorityBadge} ${
                        styles[`priority--${p.priority}`] || ""
                      }`}
                    >
                      {p.priority}
                    </span>
                  </div>

                  <div className={styles.mobileCardMeta}>
                    <select
                      className={styles.statusSelect}
                      value={p.status}
                      disabled={isPending}
                      onChange={(e) =>
                        handleQuickStatusChange(p.id, e.target.value as ProspectStatus)
                      }
                    >
                      {STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    {p.source && <span>{p.source}</span>}
                  </div>

                  {p.notes && (
                    <p style={{ margin: 0, fontSize: 13, color: "#475569" }}>{p.notes}</p>
                  )}

                  <div className={styles.mobileCardActions}>
                    {waPhone && (
                      <a
                        href={`https://wa.me/${waPhone}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 6,
                          borderRadius: 8,
                          background: "#DCFCE7",
                          color: "#15803D",
                          fontSize: 13,
                          fontWeight: 600,
                          textDecoration: "none",
                        }}
                      >
                        <MessageCircle size={15} /> WhatsApp
                      </a>
                    )}
                    {p.status !== "CONVERTED" && (
                      <Button
                        size="sm"
                        variant="primary"
                        icon={<UserPlus size={14} />}
                        onClick={() => handleConvert(p)}
                      >
                        Convertir
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      icon={<Pencil size={14} />}
                      onClick={() => openEditModal(p)}
                    >
                      Editar
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Create / Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editing ? "Editar Prospecto" : "Nuevo Prospecto / Piloto"}
        size="lg"
      >
        <form onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <FloatingInput
            label="Nombre del negocio *"
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            required
          />

          <FloatingInput
            label="Persona de contacto"
            value={contactName}
            onChange={(e) => setContactName(e.target.value)}
          />

          <FloatingInput
            label="WhatsApp"
            type="tel"
            inputMode="numeric"
            value={whatsapp}
            onChange={(e) => setWhatsapp(e.target.value)}
          />

          <FloatingInput
            label="Correo"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          <FloatingInput
            label="Ciudad"
            value={city}
            onChange={(e) => setCity(e.target.value)}
          />

          <FloatingSelect
            label="Estado"
            value={status}
            onChange={(e) => setStatus(e.target.value as ProspectStatus)}
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </FloatingSelect>

          <FloatingSelect
            label="Prioridad"
            value={priority}
            onChange={(e) => setPriority(e.target.value as ProspectPriority)}
          >
            <option value="HIGH">Alta</option>
            <option value="MEDIUM">Media</option>
            <option value="LOW">Baja</option>
          </FloatingSelect>

          <FloatingInput
            label="Origen / Canal"
            value={source}
            onChange={(e) => setSource(e.target.value)}
          />

          <FloatingInput
            label="Instagram"
            value={instagramUrl}
            onChange={(e) => setInstagramUrl(e.target.value)}
          />

          <FloatingTextarea
            label="Notas de la visita"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, paddingTop: 10 }}>
            <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)} disabled={isPending}>
              Cancelar
            </Button>
            <Button type="submit" loading={isPending}>
              {editing ? "Guardar Cambios" : "Guardar Prospecto"}
            </Button>
          </div>
        </form>
      </Modal>

      {deleteTarget && (
        <ConfirmationModal
          isOpen
          onClose={() => !isPending && setDeleteTarget(null)}
          onConfirm={confirmDelete}
          title="Eliminar prospecto"
          variant="danger"
          confirmText="Eliminar prospecto"
          isLoading={isPending}
          message={`¿Eliminar el prospecto "${deleteTarget.businessName}" del directorio?`}
        />
      )}
    </div>
  );
}
