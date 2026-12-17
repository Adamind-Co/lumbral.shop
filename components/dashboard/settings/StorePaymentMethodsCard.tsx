"use client";

import React, { useState, useTransition } from "react";
import { Check, Loader2, RotateCcw, Wallet } from "lucide-react";
import { toast } from "sonner";
import {
  COLOMBIAN_PAYMENT_METHODS,
  type FooterConfig,
  type PaymentMethodDefinition,
  type PaymentMethodId,
} from "@/lib/types/landing";
import { PaymentMethodLogo } from "@/luma_templates/shared/PaymentMethodLogo";
import { updateStorePaymentMethodsAction } from "@/app/actions/payment-methods";
import cardStyles from "./StoreHeaderPreviewCard.module.css";
import editorStyles from "@/components/dashboard/landing/MobileLandingEditor.module.css";

interface StorePaymentMethodsCardProps {
  initialFooterConfig: FooterConfig;
  availableMethods?: readonly PaymentMethodDefinition[];
}

export function StorePaymentMethodsCard({
  initialFooterConfig,
  availableMethods,
}: StorePaymentMethodsCardProps) {
  const [isPending, startTransition] = useTransition();
  const [config, setConfig] = useState<FooterConfig>(initialFooterConfig);
  const [savedConfig, setSavedConfig] = useState<FooterConfig>(initialFooterConfig);

  const catalog =
    availableMethods && availableMethods.length > 0
      ? availableMethods
      : COLOMBIAN_PAYMENT_METHODS;

  const selectedSet = new Set(config.paymentMethods);
  const hasChanges =
    config.showPaymentMethods !== savedConfig.showPaymentMethods ||
    JSON.stringify(config.paymentMethods) !== JSON.stringify(savedConfig.paymentMethods);

  const handleToggleMethod = (id: PaymentMethodId) => {
    const next = new Set(selectedSet);
    const adding = !next.has(id);
    if (!adding) {
      next.delete(id);
    } else {
      next.add(id);
    }
    const ordered = catalog.map((m) => m.id).filter((mId) => next.has(mId));
    setConfig((prev) => ({
      ...prev,
      showPaymentMethods: adding || (ordered.length > 0 && prev.showPaymentMethods),
      paymentMethods: ordered,
    }));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await updateStorePaymentMethodsAction(config);
      if (res.success) {
        setSavedConfig(config);
        toast.success(res.message);
      } else {
        toast.error(res.message);
      }
    });
  };

  return (
    <form className={cardStyles.card} onSubmit={handleSave}>
      <div className={cardStyles.cardHeader}>
        <div className={cardStyles.headerTitleGroup}>
          <div className={cardStyles.headerIcon}>
            <Wallet size={20} strokeWidth={1.8} />
          </div>
          <div>
            <h2 className={cardStyles.cardTitle}>Medios de pago aceptados</h2>
            <p className={cardStyles.cardSubtitle}>
              Elige los medios de pago que recibes para mostrarlos a tus clientes en tu tienda.
            </p>
          </div>
        </div>
      </div>

      <div className={cardStyles.section}>
        <div className={editorStyles.switchRow}>
          <div style={{ minWidth: 0 }}>
            <div className={editorStyles.switchTitle}>Mostrar medios de pago en tu tienda</div>
            <div className={editorStyles.switchHint}>
              Tus clientes verán estos logos en el pie de página de tu tienda.
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={config.showPaymentMethods}
            aria-label="Mostrar medios de pago en tu tienda"
            onClick={() =>
              setConfig((prev) => ({
                ...prev,
                showPaymentMethods: !prev.showPaymentMethods,
              }))
            }
            className={`${editorStyles.switchBtn} ${
              config.showPaymentMethods ? editorStyles["switchBtn--active"] : ""
            }`}
          >
            <span className={editorStyles.switchThumb} />
          </button>
        </div>

        <div className={editorStyles.paymentGrid}>
          {catalog.map((method) => {
            const selected = selectedSet.has(method.id);
            return (
              <button
                key={method.id}
                type="button"
                onClick={() => handleToggleMethod(method.id)}
                aria-pressed={selected}
                className={`${editorStyles.paymentCard} ${
                  selected ? editorStyles["paymentCard--active"] : ""
                }`}
              >
                <div className={editorStyles.paymentCardLeft}>
                  <PaymentMethodLogo method={method} width={56} height={32} />
                  <span className={editorStyles.paymentCardLabel}>{method.label}</span>
                </div>
                <span
                  className={`${editorStyles.paymentCheck} ${
                    selected ? editorStyles["paymentCheck--active"] : ""
                  }`}
                >
                  {selected && <Check size={13} strokeWidth={2.5} />}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className={cardStyles.footerBar}>
        <span className={cardStyles.saveStatus}>
          {hasChanges ? "Tienes cambios sin guardar" : "Todo guardado"}
        </span>
        <div className={cardStyles.footerButtons}>
          {hasChanges && (
            <button
              type="button"
              className={cardStyles.secondaryBtn}
              disabled={isPending}
              onClick={() => {
                setConfig(savedConfig);
                toast.info("Cambios descartados");
              }}
            >
              <RotateCcw size={15} />
              <span>Descartar</span>
            </button>
          )}
          <button
            type="submit"
            className={cardStyles.primaryBtn}
            disabled={!hasChanges || isPending}
          >
            {isPending ? <Loader2 size={16} className={cardStyles.spin} /> : <Check size={16} />}
            <span>Guardar cambios</span>
          </button>
        </div>
      </div>
    </form>
  );
}
