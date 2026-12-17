"use client";

import React, { useEffect, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { FloatingInput, FloatingTextarea } from "@/components/ui/FloatingField";
import { convertDemoToPaidAction } from "@/app/actions/admin-subscriptions";
import { addDaysToDate, formatCurrencyCOP, formatDateShort } from "@/lib/subscription-utils";
import { toast } from "sonner";
import { ArrowRight, Check, CreditCard } from "lucide-react";
import type { TenantAdminSummary } from "@/lib/repositories/subscription-admin.repository";
import styles from "./AdminModalShared.module.css";

interface Props {
  tenant: TenantAdminSummary | null;
  paidPlanPriceMonthly?: number;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const DAY_PRESETS = [
  { label: "30 días", days: 30 },
  { label: "60 días", days: 60 },
  { label: "90 días", days: 90 },
  { label: "180 días", days: 180 },
  { label: "365 días", days: 365 },
];

export function ActivatePaidPlanModal({
  tenant,
  paidPlanPriceMonthly = 20000,
  isOpen,
  onClose,
  onSuccess,
}: Props) {
  const [days, setDays] = useState<string>("30");
  const [customPriceCop, setCustomPriceCop] = useState<string>("");
  const [amountCop, setAmountCop] = useState<string>(String(paidPlanPriceMonthly));
  const [stackRemaining, setStackRemaining] = useState(false);
  const [note, setNote] = useState("Activación de Plan Emprendedor");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      const existingCustom = tenant?.subscription?.customPriceCop;
      const effectiveMonthly = existingCustom ?? paidPlanPriceMonthly;
      setDays("30");
      setCustomPriceCop(existingCustom != null ? String(existingCustom) : "");
      setAmountCop(String(effectiveMonthly));
      setStackRemaining(false);
      setNote("Activación de Plan Emprendedor");
    }
  }, [isOpen, paidPlanPriceMonthly, tenant]);

  if (!tenant) return null;

  const numericDays = Math.max(1, parseInt(days || "30", 10) || 30);
  const effectiveMonthlyPrice =
    customPriceCop.trim() !== "" && Number.isFinite(Number(customPriceCop))
      ? Math.max(0, Math.round(Number(customPriceCop)))
      : paidPlanPriceMonthly;
  const now = new Date();
  const currentEnd = tenant.subscription?.currentPeriodEnd
    ? new Date(tenant.subscription.currentPeriodEnd)
    : null;
  const hasRemainingDemo = Boolean(currentEnd && currentEnd > now);
  const baseDate = stackRemaining && hasRemainingDemo ? currentEnd! : now;
  const nextEnd = addDaysToDate(baseDate, numericDays);

  const handleSelectPreset = (presetDays: number) => {
    setDays(String(presetDays));
    const months = Math.max(1, Math.round(presetDays / 30));
    setAmountCop(String(effectiveMonthlyPrice * months));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    const parsedAmount = Math.max(0, parseInt(amountCop.replace(/\D/g, ""), 10) || 0);
    const parsedCustom =
      customPriceCop.trim() !== ""
        ? Math.max(0, parseInt(customPriceCop.replace(/\D/g, ""), 10) || 0)
        : null;

    const res = await convertDemoToPaidAction({
      tenantId: tenant.id,
      days: numericDays,
      amountCop: parsedAmount,
      customPriceCop: parsedCustom,
      stackRemainingDays: stackRemaining,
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
      title="Activar Plan Emprendedor"
      size="md"
      isLoading={isSubmitting}
    >
      <form onSubmit={handleSubmit} className={styles.form}>
        <div className={styles.banner}>
          <div>
            <div className={styles.bannerTitle}>{tenant.name}</div>
            <div className={styles.bannerMeta}>
              /{tenant.slug} · Actual: Demo
              {currentEnd ? ` (vence ${formatDateShort(currentEnd)})` : ""}
            </div>
          </div>
          <span className={styles.badgeInfo}>Demo → Pago</span>
        </div>

        <div className={styles.fieldGroup}>
          <label className={styles.label}>Días pagados</label>
          <div className={styles.chipsGrid}>
            {DAY_PRESETS.map((p) => {
              const active = numericDays === p.days;
              return (
                <button
                  key={p.days}
                  type="button"
                  onClick={() => handleSelectPreset(p.days)}
                  className={`${styles.chipBtn} ${active ? styles["chipBtn--active"] : ""}`}
                >
                  {active && <Check size={13} />}
                  <span>{p.label}</span>
                </button>
              );
            })}
          </div>
          <FloatingInput
            label="Cantidad exacta de días *"
            type="number"
            min={1}
            max={3650}
            value={days}
            onChange={(e) => setDays(e.target.value)}
            required
          />
        </div>

        {hasRemainingDemo && (
          <label className={styles.checkRow}>
            <input
              type="checkbox"
              checked={stackRemaining}
              onChange={(e) => setStackRemaining(e.target.checked)}
            />
            <span>
              Sumar días restantes del demo (vence {formatDateShort(currentEnd)})
            </span>
          </label>
        )}

        <div className={styles.previewBox}>
          <div className={styles.previewRow}>
            <div>
              <span className={styles.previewLabel}>Inicio</span>
              <strong className={styles.previewVal}>{formatDateShort(now)}</strong>
            </div>
            <ArrowRight size={16} className={styles.previewArrow} />
            <div>
              <span className={styles.previewLabel}>Vencimiento</span>
              <strong className={`${styles.previewVal} ${styles["previewVal--accent"]}`}>
                {formatDateShort(nextEnd)}
              </strong>
            </div>
          </div>
        </div>

        <FloatingInput
          label="Tarifa mensual personalizada (COP · opcional)"
          type="number"
          min={0}
          value={customPriceCop}
          onChange={(e) => {
            const raw = e.target.value;
            setCustomPriceCop(raw);
            const parsed = raw.trim() !== "" ? Number(raw) : paidPlanPriceMonthly;
            if (Number.isFinite(parsed) && parsed >= 0) {
              const months = Math.max(1, Math.round(numericDays / 30));
              setAmountCop(String(Math.round(parsed) * months));
            }
          }}
          hint={`Vacío = tarifa base (${formatCurrencyCOP(paidPlanPriceMonthly)} / 30 días)`}
        />

        <FloatingInput
          label="Valor pagado (COP)"
          type="number"
          min={0}
          value={amountCop}
          onChange={(e) => setAmountCop(e.target.value)}
          hint={`Tarifa aplicada: ${formatCurrencyCOP(effectiveMonthlyPrice)} / 30 días`}
        />

        <FloatingTextarea
          label="Nota de pago"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={2}
          hint="Ej. Transferencia Nequi confirmada"
        />

        <div className={styles.footer}>
          <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={isSubmitting}
            icon={<CreditCard size={15} />}
          >
            Activar Plan Emprendedor
          </Button>
        </div>
      </form>
    </Modal>
  );
}
