"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil, CheckCircle2, Layers } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { FloatingInput, FloatingTextarea } from "@/components/ui/FloatingField";
import { Modal } from "@/components/ui/Modal";
import { updatePlanAdminAction } from "@/app/actions/admin-plans";
import {
  validatePlanUpdateInput,
  type AdminPlanSummary,
  type UpdatePlanInput,
} from "@/lib/plans/plan-validation";
import { formatCurrencyCOP } from "@/lib/subscription-utils";
import styles from "./PlansManager.module.css";

interface Props {
  plans: AdminPlanSummary[];
}

export function PlansManager({ plans }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [editingPlan, setEditingPlan] = useState<AdminPlanSummary | null>(null);

  const [label, setLabel] = useState("");
  const [description, setDescription] = useState("");
  const [priceMonthly, setPriceMonthly] = useState("20000");
  const [defaultDays, setDefaultDays] = useState("30");

  const openEditModal = (plan: AdminPlanSummary) => {
    setEditingPlan(plan);
    setLabel(plan.label);
    setDescription(plan.description ?? "");
    setPriceMonthly(String(plan.priceMonthly));
    setDefaultDays(String(plan.defaultDays));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlan) return;

    const payload: UpdatePlanInput = {
      label,
      description: description || null,
      priceMonthly: editingPlan.key === "DEMO" ? 0 : Number(priceMonthly || 0),
      defaultDays: Number(defaultDays || 1),
      isActive: true,
    };

    try {
      validatePlanUpdateInput(editingPlan.key, payload);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Revisa los datos del plan");
      return;
    }

    startTransition(async () => {
      const res = await updatePlanAdminAction(editingPlan.id, payload);
      if (res.success) {
        toast.success(res.message);
        setEditingPlan(null);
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
          <h2 className={styles.title}>Planes de Luma</h2>
          <p className={styles.subtitle}>
            Solo existen 2 planes: Demo por X días y Plan Emprendedor pago por los días contratados.
          </p>
        </div>
      </div>

      {plans.length === 0 ? (
        <div className={styles.emptyState}>
          <Layers size={28} color="#64748B" />
          <h3 className={styles.emptyTitle}>No hay planes configurados</h3>
          <p className={styles.emptyDesc}>
            Ejecuta la migración o seed para crear DEMO y EMPRENDEDOR.
          </p>
        </div>
      ) : (
        <div className={styles.plansGrid}>
          {plans.map((plan) => {
            const isDemo = plan.key === "DEMO";
            return (
              <article key={plan.id} className={styles.planCard}>
                <div className={styles.planCardTop}>
                  <div className={styles.planBadgesRow}>
                    <code className={styles.keyCode}>{plan.key}</code>
                    <span className={styles.statusActive}>
                      <CheckCircle2 size={12} /> Activo
                    </span>
                  </div>

                  <div>
                    <h3 className={styles.planTitle}>{plan.label}</h3>
                    <div className={styles.planPriceRow}>
                      <span className={styles.planPriceMain}>
                        {isDemo || plan.priceMonthly === 0
                          ? "Gratis ($0)"
                          : `${formatCurrencyCOP(plan.priceMonthly)} / mes`}
                      </span>
                    </div>
                  </div>

                  {plan.description && (
                    <p className={styles.planDescription}>{plan.description}</p>
                  )}

                  <div className={styles.limitsGrid}>
                    <div className={styles.limitItem}>
                      <span className={styles.limitLabel}>Duración base</span>
                      <span className={styles.limitValue}>{plan.defaultDays} días</span>
                    </div>
                    <div className={styles.limitItem}>
                      <span className={styles.limitLabel}>Tiendas asignadas</span>
                      <span className={styles.limitValue}>{plan.subscriptionsCount}</span>
                    </div>
                  </div>
                </div>

                <div className={styles.planCardFooter}>
                  <Button
                    size="sm"
                    variant="outline"
                    icon={<Pencil size={13} />}
                    disabled={isPending}
                    onClick={() => openEditModal(plan)}
                  >
                    Editar configuración
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={Boolean(editingPlan)}
        onClose={() => setEditingPlan(null)}
        title={editingPlan ? `Editar ${editingPlan.label}` : "Editar plan"}
        size="md"
        isLoading={isPending}
      >
        <form onSubmit={handleSubmit} className={styles.modalForm}>
          <FloatingInput
            label="Nombre visible *"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            required
          />

          <div className={styles.twoCols}>
            <FloatingInput
              label="Días por defecto *"
              type="number"
              min={1}
              max={3650}
              value={defaultDays}
              onChange={(e) => setDefaultDays(e.target.value)}
              required
            />

            <FloatingInput
              label="Precio referencia mensual (COP)"
              type="number"
              min={0}
              disabled={editingPlan?.key === "DEMO"}
              value={editingPlan?.key === "DEMO" ? "0" : priceMonthly}
              onChange={(e) => setPriceMonthly(e.target.value)}
              hint={editingPlan?.key === "DEMO" ? "Demo siempre es $0" : undefined}
            />
          </div>

          <FloatingTextarea
            label="Descripción"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
          />

          <div className={styles.modalFooter}>
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditingPlan(null)}
              disabled={isPending}
            >
              Cancelar
            </Button>
            <Button type="submit" variant="primary" loading={isPending}>
              Guardar cambios
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
