"use client";

import React, { useEffect, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { FloatingInput, FloatingTextarea } from "@/components/ui/FloatingField";
import {
  formatDateShort,
  formatDateInput,
  addDaysToDate,
  formatCurrencyCOP,
} from "@/lib/subscription-utils";
import { extendSubscriptionAction } from "@/app/actions/admin-subscriptions";
import { toast } from "sonner";
import { CalendarPlus, ArrowRight, Check } from "lucide-react";
import type { TenantAdminSummary } from "@/lib/repositories/subscription-admin.repository";
import styles from "./AdminModalShared.module.css";

interface Props {
  tenant: TenantAdminSummary | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const PAID_PRESETS = [
  { label: "+15 días", days: 15 },
  { label: "+30 días", days: 30 },
  { label: "+60 días", days: 60 },
  { label: "+90 días", days: 90 },
  { label: "+365 días", days: 365 },
];

const DEMO_PRESETS = [
  { label: "+3 días", days: 3 },
  { label: "+7 días", days: 7 },
  { label: "+14 días", days: 14 },
  { label: "+30 días", days: 30 },
];

export function ExtendSubscriptionModal({ tenant, isOpen, onClose, onSuccess }: Props) {
  const isDemo = tenant?.subscription?.plan.key === "DEMO";
  const presets = isDemo ? DEMO_PRESETS : PAID_PRESETS;
  const defaultDays = isDemo ? 7 : 30;

  const [daysInput, setDaysInput] = useState<string>(String(defaultDays));
  const [customDate, setCustomDate] = useState<string>("");
  const [isCustomDate, setIsCustomDate] = useState<boolean>(false);
  const [note, setNote] = useState<string>("");
  const [customPriceCop, setCustomPriceCop] = useState<string>("");
  const [amount, setAmount] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen && tenant?.subscription) {
      const demoMode = tenant.subscription.plan.key === "DEMO";
      const existingCustom = tenant.subscription.customPriceCop;
      const effectiveMonthly = existingCustom ?? (tenant.subscription.plan.priceMonthly || 20000);
      setDaysInput(demoMode ? "7" : "30");
      setIsCustomDate(false);
      setCustomDate("");
      setNote(demoMode ? "Extensión de prueba Demo" : "Renovación Plan Emprendedor");
      setCustomPriceCop(!demoMode && existingCustom != null ? String(existingCustom) : "");
      setAmount(demoMode ? "" : String(effectiveMonthly));
    }
  }, [isOpen, tenant]);

  if (!tenant || !tenant.subscription) return null;

  const basePlanPrice = tenant.subscription.plan.priceMonthly || 20000;
  const effectiveMonthlyPrice =
    customPriceCop.trim() !== "" && Number.isFinite(Number(customPriceCop))
      ? Math.max(0, Math.round(Number(customPriceCop)))
      : basePlanPrice;

  const now = new Date();
  const currentEnd = tenant.subscription.currentPeriodEnd
    ? new Date(tenant.subscription.currentPeriodEnd)
    : null;
  const baseDate = currentEnd && currentEnd > now ? currentEnd : now;
  const selectedDays = Math.max(1, parseInt(daysInput || "1", 10) || defaultDays);

  let calculatedEndDate: Date;
  let effectiveDaysToAdd: number;

  if (isCustomDate && customDate) {
    calculatedEndDate = new Date(`${customDate}T23:59:59`);
    const diffMs = calculatedEndDate.getTime() - baseDate.getTime();
    effectiveDaysToAdd = Math.max(1, Math.round(diffMs / (1000 * 60 * 60 * 24)));
  } else {
    effectiveDaysToAdd = selectedDays;
    calculatedEndDate = addDaysToDate(baseDate, selectedDays);
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant.subscription) return;

    setIsSubmitting(true);
    const parsedAmount =
      !isDemo && amount.trim() ? parseInt(amount.replace(/\D/g, ""), 10) : undefined;
    const parsedCustom =
      !isDemo
        ? customPriceCop.trim() !== ""
          ? Math.max(0, parseInt(customPriceCop.replace(/\D/g, ""), 10) || 0)
          : null
        : undefined;

    const res = await extendSubscriptionAction({
      subscriptionId: tenant.subscription.id,
      tenantId: tenant.id,
      daysToAdd: effectiveDaysToAdd,
      newEndDate: isCustomDate && customDate ? calculatedEndDate.toISOString() : undefined,
      note: note.trim(),
      amount: parsedAmount,
      customPriceCop: parsedCustom,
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
      title={isDemo ? "Extender días de Demo" : "Agregar días / Renovar plan"}
      size="md"
      isLoading={isSubmitting}
    >
      <form onSubmit={handleSubmit} className={styles.form}>
        <div className={styles.banner}>
          <div>
            <div className={styles.bannerTitle}>{tenant.name}</div>
            <div className={styles.bannerMeta}>
              {tenant.subscription.plan.label} · Vencimiento:{" "}
              <strong>{formatDateShort(currentEnd) || "Sin fecha"}</strong>
            </div>
          </div>
          <span className={styles.badgeInfo}>+{effectiveDaysToAdd}d</span>
        </div>

        <div className={styles.fieldGroup}>
          <label className={styles.label}>Días a agregar</label>
          <div className={styles.chipsGrid}>
            {presets.map((preset) => {
              const active = !isCustomDate && selectedDays === preset.days;
              return (
                <button
                  key={preset.days}
                  type="button"
                  onClick={() => {
                    setDaysInput(String(preset.days));
                    setIsCustomDate(false);
                    setCustomDate("");
                    if (!isDemo) {
                      const months = Math.max(1, Math.round(preset.days / 30));
                      setAmount(String(effectiveMonthlyPrice * months));
                    }
                  }}
                  className={`${styles.chipBtn} ${active ? styles["chipBtn--active"] : ""}`}
                >
                  {active && <Check size={13} />}
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>
          <FloatingInput
            label="Cantidad exacta de días"
            type="number"
            min={1}
            max={3650}
            value={daysInput}
            onChange={(e) => {
              setDaysInput(e.target.value);
              setIsCustomDate(false);
            }}
          />
        </div>

        <FloatingInput
          label="O elegir fecha exacta de vencimiento"
          type="date"
          min={formatDateInput(now)}
          value={customDate}
          onChange={(e) => {
            setCustomDate(e.target.value);
            setIsCustomDate(Boolean(e.target.value));
          }}
        />

        <div className={styles.previewBox}>
          <div className={styles.previewRow}>
            <div>
              <span className={styles.previewLabel}>Desde</span>
              <strong className={styles.previewVal}>{formatDateShort(baseDate)}</strong>
            </div>
            <ArrowRight size={16} className={styles.previewArrow} />
            <div>
              <span className={styles.previewLabel}>Nuevo vencimiento</span>
              <strong className={`${styles.previewVal} ${styles["previewVal--accent"]}`}>
                {formatDateShort(calculatedEndDate)}
              </strong>
            </div>
          </div>
        </div>

        {!isDemo && (
          <>
            <FloatingInput
              label="Tarifa mensual personalizada (COP · opcional)"
              type="number"
              min={0}
              value={customPriceCop}
              onChange={(e) => {
                const raw = e.target.value;
                setCustomPriceCop(raw);
                const parsed = raw.trim() !== "" ? Number(raw) : basePlanPrice;
                if (Number.isFinite(parsed) && parsed >= 0) {
                  const months = Math.max(1, Math.round(effectiveDaysToAdd / 30));
                  setAmount(String(Math.round(parsed) * months));
                }
              }}
              hint={`Vacío = tarifa estándar (${formatCurrencyCOP(basePlanPrice)}/mes)`}
            />

            <FloatingInput
              label="Pago recibido (COP)"
              type="number"
              min={0}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              hint={`Tarifa aplicada: ${formatCurrencyCOP(effectiveMonthlyPrice)}/mes`}
            />
          </>
        )}

        <FloatingTextarea
          label="Nota"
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
            icon={<CalendarPlus size={15} />}
          >
            Guardar extensión
          </Button>
        </div>
      </form>
    </Modal>
  );
}
