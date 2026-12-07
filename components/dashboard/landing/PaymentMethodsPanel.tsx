"use client";

import React from "react";
import { Check, ShieldCheck } from "lucide-react";
import {
  COLOMBIAN_PAYMENT_METHODS,
  type FooterConfig,
  type PaymentMethodDefinition,
  type PaymentMethodId,
  type TemplateParamValue,
} from "@/lib/types/landing";
import type { TemplateParamField } from "@/lib/templates/registry";
import { PaymentMethodLogo } from "@/luma_templates/shared/PaymentMethodLogo";
import { TemplateSectionFields } from "./TemplateParamsPanel";
import styles from "./MobileLandingEditor.module.css";

interface PaymentMethodsPanelProps {
  footerConfig: FooterConfig;
  availableMethods?: readonly PaymentMethodDefinition[];
  onChangeFooter: (next: FooterConfig) => void;
  footerSchemaFields: TemplateParamField[];
  paramValues: Record<string, TemplateParamValue>;
  onChangeParam: (key: string, value: TemplateParamValue) => void;
}

function SelectablePaymentCard({
  method,
  selected,
  onToggle,
}: {
  method: PaymentMethodDefinition;
  selected: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={selected}
      className={`${styles.paymentCard} ${
        selected ? styles["paymentCard--active"] : ""
      }`}
    >
      <div className={styles.paymentCardLeft}>
        <PaymentMethodLogo method={method} width={56} height={32} />
        <span className={styles.paymentCardLabel}>{method.label}</span>
      </div>
      <span
        className={`${styles.paymentCheck} ${
          selected ? styles["paymentCheck--active"] : ""
        }`}
      >
        {selected && <Check size={13} strokeWidth={2.5} />}
      </span>
    </button>
  );
}

/**
 * Sección estandarizada de Pie de página y Medios de pago para todas las plantillas.
 */
export function PaymentMethodsPanel({
  footerConfig,
  availableMethods,
  onChangeFooter,
  footerSchemaFields,
  paramValues,
  onChangeParam,
}: PaymentMethodsPanelProps) {
  const catalog =
    availableMethods && availableMethods.length > 0
      ? availableMethods
      : COLOMBIAN_PAYMENT_METHODS;
  const selectedSet = new Set(footerConfig.paymentMethods);

  const handleToggleMethod = (id: PaymentMethodId) => {
    const next = new Set(selectedSet);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    const ordered = catalog.map((m) => m.id).filter((mId) => next.has(mId));
    onChangeFooter({
      ...footerConfig,
      paymentMethods: ordered,
    });
  };

  return (
    <div className={styles.panel}>
      <div>
        <h2 className={styles.panelTitle}>Pie de página y Medios de pago</h2>
        <p className={styles.panelHint}>
          Muestra en el pie de página de tu tienda los medios de pago colombianos que recibes.
        </p>
      </div>

      <div className={styles.switchRow}>
        <div style={{ minWidth: 0 }}>
          <div className={styles.switchTitle}>Mostrar medios de pago en el pie de página</div>
          <div className={styles.switchHint}>
            Se mostrará automáticamente en el diseño propio del footer de tu plantilla.
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={footerConfig.showPaymentMethods}
          aria-label="Mostrar medios de pago en el pie de página"
          onClick={() =>
            onChangeFooter({
              ...footerConfig,
              showPaymentMethods: !footerConfig.showPaymentMethods,
            })
          }
          className={`${styles.switchBtn} ${
            footerConfig.showPaymentMethods ? styles["switchBtn--active"] : ""
          }`}
        >
          <span className={styles.switchThumb} />
        </button>
      </div>

      {footerConfig.showPaymentMethods && (
        <div className={styles.fieldGroup}>
          <label className={styles.label}>
            Selecciona los medios de pago que aceptas ({footerConfig.paymentMethods.length})
          </label>
          <div className={styles.paymentGrid}>
            {catalog.map((method) => (
              <SelectablePaymentCard
                key={method.id}
                method={method}
                selected={selectedSet.has(method.id)}
                onToggle={() => handleToggleMethod(method.id)}
              />
            ))}
          </div>
          {footerConfig.paymentMethods.length === 0 && (
            <p className={styles.panelHint} style={{ color: "#B45309", marginTop: 4 }}>
              Selecciona al menos un medio de pago para que la sección sea visible en tu tienda.
            </p>
          )}
        </div>
      )}

      {footerSchemaFields.length > 0 && (
        <TemplateSectionFields
          schema={footerSchemaFields}
          section="footer"
          values={paramValues}
          onChange={onChangeParam}
        />
      )}

      <div className={styles.lockedLayoutNotice}>
        <ShieldCheck size={16} style={{ flexShrink: 0, marginTop: 2, color: "#0F3D24" }} />
        <div>
          <strong>Sello oficial de copyright:</strong> todas las plantillas incluyen al final del pie de página los derechos reservados de tu negocio junto con el sello oficial de <strong>Lumbral</strong>.
        </div>
      </div>
    </div>
  );
}
