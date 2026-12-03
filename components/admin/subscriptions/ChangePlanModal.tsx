"use client";

import React, { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { FloatingTextarea } from "@/components/ui/FloatingField";
import { changeTenantPlanAdminAction } from "@/app/actions/admin-subscriptions";
import { toast } from "sonner";
import styles from "./ChangePlanModal.module.css";
import { Sparkles, Check, ArrowUpRight } from "lucide-react";
import type { TenantAdminSummary } from "@/lib/repositories/subscription-admin.repository";
import type { PlanKey } from "@/lib/types";

interface Props {
  tenant: TenantAdminSummary | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const AVAILABLE_PLANS: Array<{
  key: PlanKey;
  label: string;
  tag: string;
  price: string;
  desc: string;
  highlight?: boolean;
}> = [
  {
    key: "EMPRENDEDOR",
    label: "Lumbral Emprendedor",
    tag: "ÚNICO",
    price: "$20.000/mes",
    desc: "Plan completo Lumbral: catálogo ilimitado, plantillas y carrito por WhatsApp.",
    highlight: true,
  },
  {
    key: "CRECIMIENTO",
    label: "Crecimiento",
    tag: "ESENCIAL",
    price: "$29.900/mes (base)",
    desc: "Productos y categorías ilimitadas con marca propia.",
  },
  {
    key: "NEGOCIO_PRO",
    label: "Negocio Pro",
    tag: "PRO",
    price: "$49.900/mes (base)",
    desc: "Gestión en tiempo real, inventario, analítica e IA.",
    highlight: true,
  },
  {
    key: "A_MEDIDA",
    label: "A Medida",
    tag: "ENTERPRISE",
    price: "Personalizado",
    desc: "Multi-sede, equipo ilimitado, canal WhatsApp y soporte VIP.",
  },
];

export function ChangePlanModal({ tenant, isOpen, onClose, onSuccess }: Props) {
  const currentPlanKey = tenant?.subscription?.plan.key || "EMPRENDEDOR";
  const [selectedPlan, setSelectedPlan] = useState<PlanKey>(currentPlanKey);
  const [resetCycle, setResetCycle] = useState<boolean>(true);
  const [note, setNote] = useState<string>("Actualización de plan administrativa");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  if (!tenant || !tenant.subscription) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedPlan === currentPlanKey) {
      toast.info("Esta tienda ya tiene ese plan seleccionado");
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

        <div className={styles.plansList}>
          {AVAILABLE_PLANS.map((p) => {
            const isCurrent = p.key === currentPlanKey;
            const isSelected = p.key === selectedPlan;

            return (
              <div
                key={p.key}
                onClick={() => setSelectedPlan(p.key)}
                className={[
                  styles.planCard,
                  isSelected ? styles["planCard--selected"] : "",
                  isCurrent ? styles["planCard--current"] : "",
                  p.highlight ? styles["planCard--highlight"] : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <div className={styles.planCardHeader}>
                  <div className={styles.planTitleGroup}>
                    <span className={styles.planName}>{p.label}</span>
                    <span className={styles.planTag}>{p.tag}</span>
                    {isCurrent && <span className={styles.currentBadge}>ACTUAL</span>}
                  </div>
                  <span className={styles.planPrice}>{p.price}</span>
                </div>
                <p className={styles.planDesc}>{p.desc}</p>
              </div>
            );
          })}
        </div>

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
            disabled={selectedPlan === currentPlanKey}
            icon={<ArrowUpRight size={16} />}
          >
            Actualizar Plan
          </Button>
        </div>
      </form>
    </Modal>
  );
}
