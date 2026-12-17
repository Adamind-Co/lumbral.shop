"use client";

import React, { useState, useEffect } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { FloatingInput, FloatingSelect, FloatingTextarea } from "@/components/ui/FloatingField";
import { formatDateInput, addDaysToDate, formatCurrencyCOP } from "@/lib/subscription-utils";
import { updateSubscriptionDatesAction } from "@/app/actions/admin-subscriptions";
import { toast } from "sonner";
import { Save } from "lucide-react";
import type { TenantAdminSummary } from "@/lib/repositories/subscription-admin.repository";
import type { PlanKey } from "@/lib/types";
import styles from "./AdminModalShared.module.css";

interface Props {
  tenant: TenantAdminSummary | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function EditDatesModal({ tenant, isOpen, onClose, onSuccess }: Props) {
  const [planKey, setPlanKey] = useState<PlanKey>("EMPRENDEDOR");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [status, setStatus] = useState<string>("ACTIVE");
  const [customPriceCop, setCustomPriceCop] = useState<string>("");
  const [note, setNote] = useState<string>("Ajuste manual de fechas");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (tenant?.subscription && isOpen) {
      const now = new Date();
      setPlanKey(tenant.subscription.plan.key);
      setStartDate(formatDateInput(tenant.subscription.currentPeriodStart || now));
      setEndDate(
        formatDateInput(
          tenant.subscription.currentPeriodEnd ||
            addDaysToDate(now, tenant.subscription.plan.key === "DEMO" ? 7 : 30)
        )
      );
      setStatus(tenant.subscription.status || "ACTIVE");
      setCustomPriceCop(
        tenant.subscription.customPriceCop != null
          ? String(tenant.subscription.customPriceCop)
          : ""
      );
      setNote("Ajuste manual de fechas");
    }
  }, [tenant, isOpen]);

  if (!tenant || !tenant.subscription) return null;

  const handleApplyDurationFromStart = (days: number) => {
    const base = startDate ? new Date(`${startDate}T12:00:00`) : new Date();
    setEndDate(formatDateInput(addDaysToDate(base, days)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant.subscription) return;

    setIsSubmitting(true);
    const parsedCustom =
      planKey === "DEMO"
        ? null
        : customPriceCop.trim() !== ""
          ? Math.max(0, parseInt(customPriceCop.replace(/\D/g, ""), 10) || 0)
          : null;

    const res = await updateSubscriptionDatesAction({
      subscriptionId: tenant.subscription.id,
      tenantId: tenant.id,
      planKey,
      startDate: startDate ? `${startDate}T00:00:00` : null,
      endDate: endDate ? `${endDate}T23:59:59` : null,
      status,
      customPriceCop: parsedCustom,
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
      title="Ajustar plan y fechas"
      size="md"
      isLoading={isSubmitting}
    >
      <form onSubmit={handleSubmit} className={styles.form}>
        <div className={styles.banner}>
          <div>
            <div className={styles.bannerTitle}>{tenant.name}</div>
            <div className={styles.bannerMeta}>/{tenant.slug}</div>
          </div>
          <span className={styles.badgeInfo}>
            {planKey === "DEMO" ? "Demo" : "Plan Emprendedor"}
          </span>
        </div>

        <div className={styles.planCardsGrid}>
          <button
            type="button"
            onClick={() => {
              setPlanKey("DEMO");
              setStatus("TRIAL");
            }}
            className={`${styles.planChoiceCard} ${
              planKey === "DEMO" ? styles["planChoiceCard--active"] : ""
            }`}
          >
            <span className={styles.planChoiceTitle}>Demo</span>
            <span className={styles.planChoiceSub}>Prueba gratuita por X días</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPlanKey("EMPRENDEDOR");
              if (status === "TRIAL") setStatus("ACTIVE");
            }}
            className={`${styles.planChoiceCard} ${
              planKey === "EMPRENDEDOR" ? styles["planChoiceCard--active"] : ""
            }`}
          >
            <span className={styles.planChoiceTitle}>Plan Emprendedor</span>
            <span className={styles.planChoiceSub}>Suscripción paga por X días</span>
          </button>
        </div>

        <FloatingInput
          label="Fecha de inicio *"
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          required
        />

        <div className={styles.fieldGroup}>
          <span className={styles.label}>Calcular vencimiento desde el inicio</span>
          <div className={styles.chipsGrid}>
            {[7, 14, 30, 90, 365].map((d) => (
              <button
                key={d}
                type="button"
                className={styles.chipBtn}
                onClick={() => handleApplyDurationFromStart(d)}
              >
                +{d}d
              </button>
            ))}
          </div>
        </div>

        <FloatingInput
          label="Fecha de vencimiento *"
          type="date"
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          required
        />

        <FloatingSelect
          label="Estado"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="TRIAL">TRIAL — Demo activo</option>
          <option value="ACTIVE">ACTIVE — Plan Emprendedor activo</option>
          <option value="EXPIRED">EXPIRED — Vencido</option>
          <option value="SUSPENDED">SUSPENDED — Bloqueado</option>
        </FloatingSelect>

        {planKey === "EMPRENDEDOR" && (
          <FloatingInput
            label="Tarifa mensual personalizada (COP · opcional)"
            type="number"
            min={0}
            value={customPriceCop}
            onChange={(e) => setCustomPriceCop(e.target.value)}
            hint={`Vacío = tarifa estándar (${formatCurrencyCOP(
              tenant.subscription.plan.priceMonthly || 20000
            )}/mes)`}
          />
        )}

        <FloatingTextarea
          label="Motivo del ajuste *"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={2}
          required
        />

        <div className={styles.footer}>
          <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={isSubmitting}
            icon={<Save size={15} />}
          >
            Guardar cambios
          </Button>
        </div>
      </form>
    </Modal>
  );
}
