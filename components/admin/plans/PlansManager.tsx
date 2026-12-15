"use client";

import React, { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  CreditCard,
  Layers,
  Pencil,
  Plus,
  Power,
  PowerOff,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { ConfirmationModal } from "@/components/ui/ConfirmationModal";
import { FloatingInput, FloatingTextarea } from "@/components/ui/FloatingField";
import { Modal } from "@/components/ui/Modal";
import {
  createPlanAdminAction,
  deletePlanAdminAction,
  togglePlanActiveAdminAction,
  updatePlanAdminAction,
} from "@/app/actions/admin-plans";
import {
  normalizePlanKey,
  validatePlanInput,
  type AdminPlanSummary,
  type UpsertPlanInput,
} from "@/lib/plans/plan-validation";
import { formatCurrencyCOP } from "@/lib/subscription-utils";
import styles from "./PlansManager.module.css";

interface Props {
  plans: AdminPlanSummary[];
}

interface PlanFormState {
  label: string;
  key: string;
  tag: string;
  description: string;
  priceMonthly: string;
  priceYearly: string;
  maxProducts: string;
  maxProductsUnlimited: boolean;
  maxCatalogs: string;
  maxCatalogsUnlimited: boolean;
  maxStaff: string;
  maxStaffUnlimited: boolean;
  analyticsDays: string;
  sortOrder: string;
  isActive: boolean;
  hasWhatsApp: boolean;
  hasCustomBranding: boolean;
  hasInventory: boolean;
  hasAI: boolean;
  hasExportPDF: boolean;
  hasExportExcel: boolean;
  hasMultiLanguage: boolean;
  hasPrioritySupport: boolean;
}

function createInitialFormState(nextOrder: number): PlanFormState {
  return {
    label: "",
    key: "",
    tag: "MENSUAL",
    description: "",
    priceMonthly: "25000",
    priceYearly: "",
    maxProducts: "100",
    maxProductsUnlimited: true,
    maxCatalogs: "1",
    maxCatalogsUnlimited: false,
    maxStaff: "2",
    maxStaffUnlimited: false,
    analyticsDays: "30",
    sortOrder: String(nextOrder),
    isActive: true,
    hasWhatsApp: true,
    hasCustomBranding: true,
    hasInventory: false,
    hasAI: false,
    hasExportPDF: false,
    hasExportExcel: false,
    hasMultiLanguage: false,
    hasPrioritySupport: false,
  };
}

function planToFormState(plan: AdminPlanSummary): PlanFormState {
  return {
    label: plan.label,
    key: plan.key,
    tag: plan.tag,
    description: plan.description ?? "",
    priceMonthly: String(plan.priceMonthly),
    priceYearly: plan.priceYearly !== null && plan.priceYearly !== undefined ? String(plan.priceYearly) : "",
    maxProducts: plan.maxProducts === -1 ? "100" : String(plan.maxProducts),
    maxProductsUnlimited: plan.maxProducts === -1,
    maxCatalogs: plan.maxCatalogs === -1 ? "1" : String(plan.maxCatalogs),
    maxCatalogsUnlimited: plan.maxCatalogs === -1,
    maxStaff: plan.maxStaff === -1 ? "2" : String(plan.maxStaff),
    maxStaffUnlimited: plan.maxStaff === -1,
    analyticsDays: String(plan.analyticsDays),
    sortOrder: String(plan.sortOrder),
    isActive: plan.isActive,
    hasWhatsApp: plan.hasWhatsApp,
    hasCustomBranding: plan.hasCustomBranding,
    hasInventory: plan.hasInventory,
    hasAI: plan.hasAI,
    hasExportPDF: plan.hasExportPDF,
    hasExportExcel: plan.hasExportExcel,
    hasMultiLanguage: plan.hasMultiLanguage,
    hasPrioritySupport: plan.hasPrioritySupport,
  };
}

function formatLimit(value: number): string {
  return value === -1 ? "Ilimitados" : String(value);
}

const FEATURE_FLAGS: Array<{
  key: keyof Pick<
    PlanFormState,
    | "hasWhatsApp"
    | "hasCustomBranding"
    | "hasInventory"
    | "hasAI"
    | "hasExportPDF"
    | "hasExportExcel"
    | "hasMultiLanguage"
    | "hasPrioritySupport"
  >;
  label: string;
}> = [
  { key: "hasWhatsApp", label: "Pedidos por WhatsApp" },
  { key: "hasCustomBranding", label: "Marca propia / Portada" },
  { key: "hasInventory", label: "Control de inventario" },
  { key: "hasAI", label: "Analítica e IA" },
  { key: "hasExportPDF", label: "Exportar PDF" },
  { key: "hasExportExcel", label: "Exportar Excel" },
  { key: "hasMultiLanguage", label: "Multi-idioma" },
  { key: "hasPrioritySupport", label: "Soporte prioritario" },
];

export function PlansManager({ plans }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<AdminPlanSummary | null>(null);
  const [keyManuallyEdited, setKeyManuallyEdited] = useState(false);
  const [form, setForm] = useState<PlanFormState>(() => createInitialFormState(plans.length));

  const [planToDelete, setPlanToDelete] = useState<AdminPlanSummary | null>(null);

  const { activeCount, totalSubscriptions } = useMemo(() => {
    let active = 0;
    let subs = 0;
    for (const p of plans) {
      if (p.isActive) active += 1;
      subs += p.subscriptionsCount;
    }
    return { activeCount: active, totalSubscriptions: subs };
  }, [plans]);

  const openCreateModal = () => {
    setEditingPlan(null);
    setKeyManuallyEdited(false);
    setForm(createInitialFormState(plans.length));
    setIsModalOpen(true);
  };

  const openEditModal = (plan: AdminPlanSummary) => {
    setEditingPlan(plan);
    setKeyManuallyEdited(true);
    setForm(planToFormState(plan));
    setIsModalOpen(true);
  };

  const handleLabelChange = (value: string) => {
    setForm((prev) => ({
      ...prev,
      label: value,
      key: !editingPlan && !keyManuallyEdited ? normalizePlanKey(value) : prev.key,
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const payload: UpsertPlanInput = {
      label: form.label,
      key: form.key,
      tag: form.tag,
      description: form.description || null,
      priceMonthly: Number(form.priceMonthly || 0),
      priceYearly: form.priceYearly.trim() ? Number(form.priceYearly) : null,
      maxProducts: form.maxProductsUnlimited ? -1 : Number(form.maxProducts || 0),
      maxCatalogs: form.maxCatalogsUnlimited ? -1 : Number(form.maxCatalogs || 0),
      maxStaff: form.maxStaffUnlimited ? -1 : Number(form.maxStaff || 0),
      analyticsDays: Number(form.analyticsDays || 0),
      sortOrder: Number(form.sortOrder || 0),
      isActive: form.isActive,
      hasWhatsApp: form.hasWhatsApp,
      hasCustomBranding: form.hasCustomBranding,
      hasInventory: form.hasInventory,
      hasAI: form.hasAI,
      hasExportPDF: form.hasExportPDF,
      hasExportExcel: form.hasExportExcel,
      hasMultiLanguage: form.hasMultiLanguage,
      hasPrioritySupport: form.hasPrioritySupport,
    };

    try {
      validatePlanInput(payload);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Revisa los datos del plan");
      return;
    }

    startTransition(async () => {
      const res = editingPlan
        ? await updatePlanAdminAction(editingPlan.id, payload)
        : await createPlanAdminAction(payload);

      if (res.success) {
        toast.success(res.message);
        setIsModalOpen(false);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const handleToggleActive = (plan: AdminPlanSummary) => {
    startTransition(async () => {
      const res = await togglePlanActiveAdminAction(plan.id, !plan.isActive);
      if (res.success) {
        toast.success(res.message);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const handleConfirmDelete = () => {
    if (!planToDelete) return;
    startTransition(async () => {
      const res = await deletePlanAdminAction(planToDelete.id);
      if (res.success) {
        toast.success(res.message);
        setPlanToDelete(null);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  return (
    <div className={styles.wrapper}>
      <div className={styles.header}>
        <div>
          <h2 className={styles.title}>Gestor de Planes</h2>
          <p className={styles.subtitle}>
            Define los planes reales de tu plataforma. Solo los planes activos creados aquí estarán
            disponibles al registrar clientes o cambiar suscripciones.
          </p>
        </div>

        <Button variant="primary" icon={<Plus size={16} />} onClick={openCreateModal}>
          Nuevo Plan
        </Button>
      </div>

      {/* KPIs */}
      <div className={styles.kpiRow}>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>
            Planes en Base de Datos <Layers size={14} color="#64748B" />
          </span>
          <span className={styles.kpiValue}>{plans.length}</span>
          <span className={styles.kpiSub}>Registrados en la tabla Plan</span>
        </div>

        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>
            Planes Activos <CheckCircle2 size={14} color="#16A34A" />
          </span>
          <span className={styles.kpiValue}>{activeCount}</span>
          <span className={styles.kpiSub}>Seleccionables al crear clientes</span>
        </div>

        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>
            Suscripciones Vinculadas <Users size={14} color="#2563EB" />
          </span>
          <span className={styles.kpiValue}>{totalSubscriptions}</span>
          <span className={styles.kpiSub}>Tiendas asignadas a planes de BD</span>
        </div>
      </div>

      {/* Plans List or Honest Empty State */}
      {plans.length === 0 ? (
        <div className={styles.emptyState}>
          <CreditCard size={34} color="#94A3B8" />
          <h3 className={styles.emptyTitle}>No hay planes registrados en la base de datos</h3>
          <p className={styles.emptyDesc}>
            Crea tu primer plan para habilitar la creación de clientes y la asignación de
            suscripciones en la plataforma.
          </p>
          <Button variant="primary" icon={<Plus size={15} />} onClick={openCreateModal}>
            Crear primer plan
          </Button>
        </div>
      ) : (
        <div className={styles.plansGrid}>
          {plans.map((plan) => {
            const activeFeatures = FEATURE_FLAGS.filter((f) => Boolean(plan[f.key]));
            const hasSubscribers = plan.subscriptionsCount > 0;

            return (
              <article
                key={plan.id}
                className={`${styles.planCard} ${
                  !plan.isActive ? styles.planCardInactive : ""
                }`}
              >
                <div className={styles.planCardTop}>
                  <div className={styles.planBadgesRow}>
                    <div className={styles.planTagGroup}>
                      <span className={styles.tagBadge}>{plan.tag}</span>
                      <code className={styles.keyCode}>{plan.key}</code>
                    </div>
                    <span
                      className={`${styles.statusBadge} ${
                        plan.isActive ? styles.statusActive : styles.statusInactive
                      }`}
                    >
                      {plan.isActive ? "Activo" : "Inactivo"}
                    </span>
                  </div>

                  <div>
                    <h3 className={styles.planTitle}>{plan.label}</h3>
                    <div className={styles.planPriceRow}>
                      <span className={styles.planPriceMain}>
                        {plan.priceMonthly === 0
                          ? "Gratis ($0)"
                          : `${formatCurrencyCOP(plan.priceMonthly)}/mes`}
                      </span>
                      {plan.priceYearly !== null && plan.priceYearly !== undefined && (
                        <span className={styles.planPriceYearly}>
                          · Anual: {formatCurrencyCOP(plan.priceYearly)}
                        </span>
                      )}
                    </div>
                  </div>

                  {plan.description && (
                    <p className={styles.planDescription}>{plan.description}</p>
                  )}

                  <div className={styles.limitsGrid}>
                    <div className={styles.limitItem}>
                      <span className={styles.limitLabel}>Productos</span>
                      <span className={styles.limitValue}>{formatLimit(plan.maxProducts)}</span>
                    </div>
                    <div className={styles.limitItem}>
                      <span className={styles.limitLabel}>Catálogos</span>
                      <span className={styles.limitValue}>{formatLimit(plan.maxCatalogs)}</span>
                    </div>
                    <div className={styles.limitItem}>
                      <span className={styles.limitLabel}>Equipo</span>
                      <span className={styles.limitValue}>{formatLimit(plan.maxStaff)}</span>
                    </div>
                    <div className={styles.limitItem}>
                      <span className={styles.limitLabel}>Analítica</span>
                      <span className={styles.limitValue}>{plan.analyticsDays} días</span>
                    </div>
                  </div>

                  {activeFeatures.length > 0 && (
                    <div className={styles.featuresRow}>
                      {activeFeatures.map((feat) => (
                        <span key={feat.key} className={styles.featureChip}>
                          {feat.label}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className={styles.planCardFooter}>
                  <div className={styles.subsMetaRow}>
                    <span>
                      <strong>{plan.subscriptionsCount}</strong>{" "}
                      {plan.subscriptionsCount === 1 ? "cliente asignado" : "clientes asignados"}
                    </span>
                    <span>Orden: #{plan.sortOrder}</span>
                  </div>

                  <div className={styles.actionsRow}>
                    <Button
                      size="sm"
                      variant="outline"
                      icon={<Pencil size={13} />}
                      disabled={isPending}
                      onClick={() => openEditModal(plan)}
                    >
                      Editar
                    </Button>

                    <Button
                      size="sm"
                      variant="outline"
                      icon={plan.isActive ? <PowerOff size={13} /> : <Power size={13} />}
                      disabled={isPending}
                      onClick={() => handleToggleActive(plan)}
                    >
                      {plan.isActive ? "Desactivar" : "Activar"}
                    </Button>

                    <Button
                      size="sm"
                      variant="outline"
                      icon={<Trash2 size={13} />}
                      disabled={isPending || hasSubscribers}
                      title={
                        hasSubscribers
                          ? `Tiene ${plan.subscriptionsCount} cliente(s) asociado(s). Cambia su plan antes de eliminar.`
                          : "Eliminar plan"
                      }
                      onClick={() => setPlanToDelete(plan)}
                    >
                      Eliminar
                    </Button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingPlan ? `Editar plan: ${editingPlan.label}` : "Crear Nuevo Plan"}
        size="lg"
        isLoading={isPending}
      >
        <form onSubmit={handleSubmit} className={styles.modalForm}>
          <section className={styles.formSection}>
            <h3 className={styles.formSectionTitle}>1. Identidad del Plan</h3>

            <div className={styles.twoCols}>
              <FloatingInput
                label="Nombre visible *"
                value={form.label}
                onChange={(e) => handleLabelChange(e.target.value)}
                required
              />

              <FloatingInput
                label="Código único (BD) *"
                value={form.key}
                disabled={Boolean(editingPlan && editingPlan.subscriptionsCount > 0)}
                onChange={(e) => {
                  setKeyManuallyEdited(true);
                  setForm((prev) => ({
                    ...prev,
                    key: normalizePlanKey(e.target.value),
                  }));
                }}
                hint={
                  editingPlan && editingPlan.subscriptionsCount > 0
                    ? "Bloqueado porque ya tiene clientes suscritos"
                    : "Se normaliza en MAYÚSCULAS_CON_GUION"
                }
                required
              />
            </div>

            <div className={styles.twoCols}>
              <FloatingInput
                label="Etiqueta (Tag)"
                value={form.tag}
                onChange={(e) => setForm((prev) => ({ ...prev, tag: e.target.value }))}
                hint="Insignia corta visible en la tarjeta del plan"
              />

              <FloatingInput
                label="Orden de aparición"
                type="number"
                value={form.sortOrder}
                onChange={(e) => setForm((prev) => ({ ...prev, sortOrder: e.target.value }))}
                hint="Menor número aparece primero"
              />
            </div>

            <FloatingTextarea
              label="Descripción breve"
              value={form.description}
              onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
              rows={2}
            />
          </section>

          <section className={styles.formSection}>
            <h3 className={styles.formSectionTitle}>2. Precios (COP)</h3>

            <div className={styles.twoCols}>
              <FloatingInput
                label="Tarifa mensual (COP) *"
                type="number"
                min={0}
                value={form.priceMonthly}
                onChange={(e) => setForm((prev) => ({ ...prev, priceMonthly: e.target.value }))}
                hint="Usa 0 para planes gratuitos o de cortesía"
                required
              />

              <FloatingInput
                label="Tarifa anual opcional (COP)"
                type="number"
                min={0}
                value={form.priceYearly}
                onChange={(e) => setForm((prev) => ({ ...prev, priceYearly: e.target.value }))}
                hint="Déjalo vacío si solo aplica cobro mensual"
              />
            </div>
          </section>

          <section className={styles.formSection}>
            <h3 className={styles.formSectionTitle}>3. Límites de Recursos</h3>

            <div className={styles.twoCols}>
              <div className={styles.limitControlBox}>
                <FloatingInput
                  label="Máximo de productos"
                  type={form.maxProductsUnlimited ? "text" : "number"}
                  min={form.maxProductsUnlimited ? undefined : 1}
                  disabled={form.maxProductsUnlimited}
                  value={form.maxProductsUnlimited ? "Ilimitado" : form.maxProducts}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, maxProducts: e.target.value }))
                  }
                />
                <label className={styles.inlineCheckbox}>
                  <input
                    type="checkbox"
                    checked={form.maxProductsUnlimited}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, maxProductsUnlimited: e.target.checked }))
                    }
                  />
                  <span>Productos ilimitados (-1)</span>
                </label>
              </div>

              <div className={styles.limitControlBox}>
                <FloatingInput
                  label="Máximo de catálogos"
                  type={form.maxCatalogsUnlimited ? "text" : "number"}
                  min={form.maxCatalogsUnlimited ? undefined : 1}
                  disabled={form.maxCatalogsUnlimited}
                  value={form.maxCatalogsUnlimited ? "Ilimitado" : form.maxCatalogs}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, maxCatalogs: e.target.value }))
                  }
                />
                <label className={styles.inlineCheckbox}>
                  <input
                    type="checkbox"
                    checked={form.maxCatalogsUnlimited}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, maxCatalogsUnlimited: e.target.checked }))
                    }
                  />
                  <span>Catálogos ilimitados (-1)</span>
                </label>
              </div>

              <div className={styles.limitControlBox}>
                <FloatingInput
                  label="Máximo de usuarios / equipo"
                  type={form.maxStaffUnlimited ? "text" : "number"}
                  min={form.maxStaffUnlimited ? undefined : 1}
                  disabled={form.maxStaffUnlimited}
                  value={form.maxStaffUnlimited ? "Ilimitado" : form.maxStaff}
                  onChange={(e) => setForm((prev) => ({ ...prev, maxStaff: e.target.value }))}
                />
                <label className={styles.inlineCheckbox}>
                  <input
                    type="checkbox"
                    checked={form.maxStaffUnlimited}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, maxStaffUnlimited: e.target.checked }))
                    }
                  />
                  <span>Equipo ilimitado (-1)</span>
                </label>
              </div>

              <FloatingInput
                label="Días de historial analítico"
                type="number"
                min={0}
                value={form.analyticsDays}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, analyticsDays: e.target.value }))
                }
              />
            </div>
          </section>

          <section className={styles.formSection}>
            <h3 className={styles.formSectionTitle}>4. Capacidades y Estado</h3>

            <div className={styles.featuresCheckboxGrid}>
              {FEATURE_FLAGS.map((feat) => (
                <label key={feat.key} className={styles.featureCheckboxItem}>
                  <input
                    type="checkbox"
                    checked={form[feat.key]}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, [feat.key]: e.target.checked }))
                    }
                  />
                  <span>{feat.label}</span>
                </label>
              ))}
            </div>

            <label className={styles.activeSwitchRow}>
              <div>
                <strong>Plan activo y seleccionable</strong>
                <div style={{ fontSize: "0.75rem", color: "#64748B" }}>
                  Solo los planes activos aparecen en el selector de Nuevo Cliente y Cambio de Plan.
                </div>
              </div>
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm((prev) => ({ ...prev, isActive: e.target.checked }))}
              />
            </label>
          </section>

          <div className={styles.modalFooter}>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsModalOpen(false)}
              disabled={isPending}
            >
              Cancelar
            </Button>
            <Button type="submit" loading={isPending}>
              {editingPlan ? "Guardar Cambios" : "Crear Plan"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={Boolean(planToDelete)}
        onClose={() => setPlanToDelete(null)}
        onConfirm={handleConfirmDelete}
        title="Eliminar plan"
        variant="danger"
        confirmText="Eliminar Plan"
        isLoading={isPending}
        message={
          planToDelete
            ? `¿Seguro que deseas eliminar permanentemente "${planToDelete.label}" (${planToDelete.key})? Esta acción no se puede deshacer.`
            : ""
        }
      />
    </div>
  );
}
