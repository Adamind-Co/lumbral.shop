"use client";

import React, { useMemo, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { FloatingTextarea } from "@/components/ui/FloatingField";
import { changeTenantPlanAdminAction } from "@/app/actions/admin-subscriptions";
import { formatCurrencyCOP } from "@/lib/subscription-utils";
import { toast } from "sonner";
import styles from "./ChangePlanModal.module.css";
import { ArrowUpRight } from "lucide-react";
import type { TenantAdminSummary } from "@/lib/repositories/subscription-admin.repository";
import type { AdminPlanSummary } from "@/lib/plans/plan-validation";
import type { PlanKey } from "@/lib/types";

interface Props {
  tenant: TenantAdminSummary | null;
  plans?: AdminPlanSummary[];
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function ChangePlanModal({
  tenant,
  plans = [],
  isOpen,
  onClose,
  onSuccess,
}: Props) {
  const currentPlanKey = tenant?.subscription?.plan.key ?? "";
  const [selectionState, setSelectionState] = useState<{
    tenantId: string;
    planKey: PlanKey;
  }>({ tenantId: "", planKey: "" });
  const [resetCycle, setResetCycle] = useState<boolean>(true);
  const [note, setNote] = useState<string>("Actualización de plan administrativa");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const selectablePlans = useMemo(
    () => plans.filter((p) => p.isActive || p.key === currentPlanKey),
    [plans, currentPlanKey]
  );

  const selectedPlan =
    selectionState.tenantId === tenant?.id && selectionState.planKey
      ? selectionState.planKey
      : currentPlanKey;

  if (!tenant || !tenant.subscription) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlan || selectedPlan === currentPlanKey) {
      toast.info("Selecciona un plan diferente al actual");
      return;
    }

    setIsSubmitting(true);
    const res = await changeTenantPlanAdminAction({
      tenantId: tenant.id,
      newPlanKey: selectedPlan,
      resetCycle,
      cycleDays: 30,
      note: note.trim(),
    });

    setIsSubmitting(false);

    if (res.success) {
      toast.success(res.message);
      onSuccess();
      onClose();
    } else {
      toast.error(res.message);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Cambiar Plan de Suscripción"
      size="md"
      isLoading={isSubmitting}
    >
      <form onSubmit={handleSubmit} className={styles.form}>
        <div className={styles.tenantInfoBanner}>
          <span className={styles.tenantName}>{tenant.name}</span>
          <span className={styles.tenantCurrent}>
            Plan actual: <strong>{tenant.subscription.plan.label}</strong>
          </span>
        </div>

        {selectablePlans.length === 0 ? (
          <p style={{ margin: 0, fontSize: "0.8125rem", color: "#64748B" }}>
            No hay planes disponibles en la base de datos. Crea o activa un plan en el Gestor de
            Planes.
          </p>
        ) : (
          <div className={styles.plansList}>
            {selectablePlans.map((p) => {
              const isCurrent = p.key === currentPlanKey;
              const isSelected = p.key === selectedPlan;
              const priceLabel =
                p.priceMonthly === 0
                  ? "Gratis ($0)"
                  : `${formatCurrencyCOP(p.priceMonthly)}/mes`;

              return (
                <div
                  key={p.id}
                  onClick={() =>
                    setSelectionState({ tenantId: tenant.id, planKey: p.key })
                  }
                  className={[
                    styles.planCard,
                    isSelected ? styles["planCard--selected"] : "",
                    isCurrent ? styles["planCard--current"] : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <div className={styles.planCardHeader}>
                    <div className={styles.planTitleGroup}>
                      <span className={styles.planName}>{p.label}</span>
                      <span className={styles.planTag}>{p.tag}</span>
                      {isCurrent && <span className={styles.currentBadge}>ACTUAL</span>}
                      {!p.isActive && <span className={styles.planTag}>INACTIVO</span>}
                    </div>
                    <span className={styles.planPrice}>{priceLabel}</span>
                  </div>
                  {p.description && <p className={styles.planDesc}>{p.description}</p>}
                </div>
              );
            })}
          </div>
        )}

        {/* Reset cycle switch */}
        <label className={styles.checkboxRow}>
          <input
            type="checkbox"
            checked={resetCycle}
            onChange={(e) => setResetCycle(e.target.checked)}
            className={styles.checkbox}
          />
          <div>
            <strong>Reiniciar ciclo de facturación a 30 días</strong>
            <p>Establece la fecha de inicio hoy y fecha de fin dentro de 30 días.</p>
          </div>
        </label>

        {/* Note */}
        <FloatingTextarea
          label="Motivo del cambio de plan *"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={2}
          required
          hint="Quedará registrado en la auditoría"
        />

        <div className={styles.footerActions}>
          <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={isSubmitting}
            disabled={selectablePlans.length === 0 || selectedPlan === currentPlanKey}
            icon={<ArrowUpRight size={16} />}
          >
            Actualizar Plan
          </Button>
        </div>
      </form>
    </Modal>
  );
}
