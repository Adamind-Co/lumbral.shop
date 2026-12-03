"use client";

import React, { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import {
  saveFeatureOverrideAction,
  removeFeatureOverrideAction,
  toggleTenantStatusAction,
  updateTenantCapabilitiesAction,
} from "@/app/actions/admin-subscriptions";
import { toast } from "sonner";
import styles from "./TenantPermissionsModal.module.css";
import {
  Shield,
  Check,
  RotateCcw,
  Sparkles,
  Layers,
  Settings2,
  Power,
  Sliders,
} from "lucide-react";
import type { TenantAdminSummary } from "@/lib/repositories/subscription-admin.repository";

interface Props {
  tenant: TenantAdminSummary | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

interface FeatureDef {
  key: string;
  label: string;
  description: string;
  type: "boolean" | "number";
}

const FEATURE_DEFINITIONS: FeatureDef[] = [
  {
    key: "hasWhatsApp",
    label: "Pedidos por WhatsApp",
    description: "Carrito digital con envío de pedido formateado al WhatsApp del negocio",
    type: "boolean",
  },
  {
    key: "hasCustomBranding",
    label: "Personalización de Marca y Plantillas",
    description: "Colores de marca, logo, portada y diseño de tienda en Lumbral",
    type: "boolean",
  },
  {
    key: "hasAI",
    label: "Analítica e Inteligencia Artificial",
    description: "Métricas de catálogo y recomendaciones inteligentes",
    type: "boolean",
  },
  {
    key: "hasInventory",
    label: "Control de Stock / Inventario",
    description: "Seguimiento de existencias y alertas de agotados por producto",
    type: "boolean",
  },
  {
    key: "hasExportExcel",
    label: "Exportación de Reportes a Excel",
    description: "Descarga de métricas y catálogo en formato .xlsx",
    type: "boolean",
  },
  {
    key: "hasExportPDF",
    label: "Exportación de Catálogo a PDF",
    description: "Generación e impresión del catálogo en formato PDF",
    type: "boolean",
  },
  {
    key: "hasMultiLanguage",
    label: "Multilenguaje en Tienda",
    description: "Catálogo traducido automáticamente a otros idiomas",
    type: "boolean",
  },
  {
    key: "hasPrioritySupport",
    label: "Soporte Prioritario VIP",
    description: "Atención prioritaria por canal directo de soporte",
    type: "boolean",
  },
  {
    key: "maxMenuItems",
    label: "Límite Máximo de Productos",
    description: "Número de productos permitidos en el catálogo (-1 = ilimitados)",
    type: "number",
  },
  {
    key: "maxStaff",
    label: "Límite de Cuentas del Equipo",
    description: "Usuarios que pueden administrar la tienda (-1 = ilimitados)",
    type: "number",
  },
];

export function TenantPermissionsModal({ tenant, isOpen, onClose, onSuccess }: Props) {
  const [activeTab, setActiveTab] = useState<"features" | "capabilities" | "status">("features");
  const [loadingAction, setLoadingAction] = useState<string | null>(null);

  // Status & Capabilities state
  const [isActive, setIsActive] = useState<boolean>(tenant?.isActive ?? true);
  const [allowDineIn, setAllowDineIn] = useState<boolean>(tenant?.allowDineIn ?? true);
  const [allowTakeout, setAllowTakeout] = useState<boolean>(tenant?.allowTakeout ?? false);
  const [allowDelivery, setAllowDelivery] = useState<boolean>(tenant?.allowDelivery ?? false);
  const [isMenuOnly, setIsMenuOnly] = useState<boolean>(tenant?.isMenuOnly ?? false);
  const [allowWhatsAppOrdering, setAllowWhatsAppOrdering] = useState<boolean>(
    tenant?.allowWhatsAppOrdering ?? false
  );
  const [whatsappNumber, setWhatsappNumber] = useState<string>(tenant?.whatsappNumber ?? "");

  // Numerical override inputs state
  const [numericValues, setNumericValues] = useState<Record<string, string>>({});

  if (!tenant || !tenant.subscription) return null;

  const plan = tenant.subscription.plan;
  const overrides = tenant.featureOverrides;

  // Helper to get effective value and override info
  const getFeatureStatus = (feat: FeatureDef) => {
    const override = overrides.find((o) => o.feature === feat.key);
    const planDefault = (plan as unknown as Record<string, unknown>)[feat.key];

    if (override) {
      return {
        hasOverride: true,
        effectiveValue: feat.type === "boolean" ? override.value === "true" : override.value,
        planDefault,
        reason: override.reason,
        expiresAt: override.expiresAt,
      };
    }

    return {
      hasOverride: false,
      effectiveValue: planDefault,
      planDefault,
      reason: null,
      expiresAt: null,
    };
  };

  const handleToggleBooleanFeature = async (featKey: string, currentValue: boolean) => {
    setLoadingAction(featKey);
    const newValue = !currentValue;

    const res = await saveFeatureOverrideAction({
      tenantId: tenant.id,
      feature: featKey,
      value: String(newValue),
      reason: "Permiso otorgado manualmente desde panel de gestión",
    });

    setLoadingAction(null);
    if (res.success) {
      toast.success(res.message);
      onSuccess();
    } else {
      toast.error(res.message);
    }
  };

  const handleSaveNumericFeature = async (featKey: string) => {
    const val = numericValues[featKey];
    if (val === undefined || val === "") return;

    setLoadingAction(featKey);
    const res = await saveFeatureOverrideAction({
      tenantId: tenant.id,
      feature: featKey,
      value: val,
      reason: "Límite numérico modificado manualmente",
    });

    setLoadingAction(null);
    if (res.success) {
      toast.success(res.message);
      onSuccess();
    } else {
      toast.error(res.message);
    }
  };

  const handleResetOverride = async (featKey: string) => {
    setLoadingAction(`reset-${featKey}`);
    const res = await removeFeatureOverrideAction({
      tenantId: tenant.id,
      feature: featKey,
    });
    setLoadingAction(null);

    if (res.success) {
      toast.success(res.message);
      onSuccess();
    } else {
      toast.error(res.message);
    }
  };

  const handleSaveCapabilities = async () => {
    setLoadingAction("capabilities");
    const res = await updateTenantCapabilitiesAction({
      tenantId: tenant.id,
      allowDineIn,
      allowTakeout,
      allowDelivery,
      isMenuOnly,
      allowWhatsAppOrdering,
      whatsappNumber: whatsappNumber.trim() || null,
    });
    setLoadingAction(null);

    if (res.success) {
      toast.success(res.message);
      onSuccess();
    } else {
      toast.error(res.message);
    }
  };

  const handleToggleStatus = async () => {
    setLoadingAction("status");
    const nextStatus = !isActive;
    const res = await toggleTenantStatusAction({
      tenantId: tenant.id,
      isActive: nextStatus,
      reason: nextStatus ? "Tienda reactivada por admin" : "Suspensión administrativa",
    });
    setLoadingAction(null);

    if (res.success) {
      setIsActive(nextStatus);
      toast.success(res.message);
      onSuccess();
    } else {
      toast.error(res.message);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Gestión Integral de la Tienda & Permisos"
      size="lg"
      isLoading={loadingAction !== null}
    >
      <div className={styles.modalContent}>
        <div className={styles.tenantBanner}>
          <div className={styles.bannerLeft}>
            <span className={styles.bannerName}>{tenant.name}</span>
            <span className={styles.bannerMeta}>
              Slug: <code>{tenant.slug}</code> • Plan Base: <strong>{plan.label}</strong>
            </span>
          </div>
          <div className={styles.bannerRight}>
            <span className={`${styles.statusPill} ${isActive ? styles["statusPill--active"] : styles["statusPill--inactive"]}`}>
              {isActive ? "● Activo" : "● Suspendido"}
            </span>
          </div>
        </div>

        {/* Tab navigation */}
        <div className={styles.tabsHeader}>
          <button
            type="button"
            className={`${styles.tabBtn} ${activeTab === "features" ? styles["tabBtn--active"] : ""}`}
            onClick={() => setActiveTab("features")}
          >
            <Shield size={16} /> Permisos y Overrides Especiales ({overrides.length})
          </button>
          <button
            type="button"
            className={`${styles.tabBtn} ${activeTab === "capabilities" ? styles["tabBtn--active"] : ""}`}
            onClick={() => setActiveTab("capabilities")}
          >
            <Settings2 size={16} /> Capacidades de Pedidos
          </button>
          <button
            type="button"
            className={`${styles.tabBtn} ${activeTab === "status" ? styles["tabBtn--active"] : ""}`}
            onClick={() => setActiveTab("status")}
          >
            <Power size={16} /> Estado del Tenant
          </button>
        </div>

        {/* TAB 1: FEATURES & OVERRIDES */}
        {activeTab === "features" && (
          <div className={styles.tabBody}>
            <div className={styles.infoAlert}>
              <Sparkles size={16} />
              <span>
                Los permisos especiales anulan los límites por defecto del plan (<strong>{plan.label}</strong>).
                Puedes conceder módulos premium a cualquier tenant sin cambiar su plan base.
              </span>
            </div>

            <div className={styles.featuresList}>
              {FEATURE_DEFINITIONS.map((feat) => {
                const stat = getFeatureStatus(feat);
                const isBool = feat.type === "boolean";
                const isNum = feat.type === "number";

                return (
                  <div
                    key={feat.key}
                    className={`${styles.featureCard} ${
                      stat.hasOverride ? styles["featureCard--overridden"] : ""
                    }`}
                  >
                    <div className={styles.featureInfo}>
                      <div className={styles.featureTitleRow}>
                        <span className={styles.featureTitle}>{feat.label}</span>
                        {stat.hasOverride ? (
                          <span className={styles.overrideTag}>PERMISO PERSONALIZADO</span>
                        ) : (
                          <span className={styles.planDefaultTag}>PLAN ({String(stat.planDefault)})</span>
                        )}
                      </div>
                      <p className={styles.featureDesc}>{feat.description}</p>
                      {stat.hasOverride && stat.reason && (
                        <p className={styles.overrideReason}>Motivo: {stat.reason}</p>
                      )}
                    </div>

                    <div className={styles.featureActions}>
                      {isBool && (
                        <Button
                          size="sm"
                          variant={stat.effectiveValue ? "primary" : "outline"}
                          loading={loadingAction === feat.key}
                          onClick={() =>
                            handleToggleBooleanFeature(feat.key, Boolean(stat.effectiveValue))
                          }
                        >
                          {stat.effectiveValue ? "Habilitado" : "Deshabilitado"}
                        </Button>
                      )}

                      {isNum && (
                        <div className={styles.numInputGroup}>
                          <input
                            type="number"
                            className={styles.numInput}
                            placeholder={String(stat.effectiveValue)}
                            value={
                              numericValues[feat.key] !== undefined
                                ? numericValues[feat.key]
                                : String(stat.effectiveValue)
                            }
                            onChange={(e) =>
                              setNumericValues({
                                ...numericValues,
                                [feat.key]: e.target.value,
                              })
                            }
                          />
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={loadingAction === feat.key}
                            onClick={() => handleSaveNumericFeature(feat.key)}
                          >
                            Guardar
                          </Button>
                        </div>
                      )}

                      {stat.hasOverride && (
                        <button
                          type="button"
                          className={styles.resetBtn}
                          title="Restablecer al plan base"
                          disabled={loadingAction === `reset-${feat.key}`}
                          onClick={() => handleResetOverride(feat.key)}
                        >
                          <RotateCcw size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: CAPABILITIES */}
        {activeTab === "capabilities" && (
          <div className={styles.tabBody}>
            <p className={styles.tabDesc}>
              Ajusta las modalidades de entrega y pedidos disponibles en esta tienda:
            </p>

            <div className={styles.toggleRow}>
              <div>
                <strong>Para recoger en tienda</strong>
                <p>Permite que el cliente recoja su pedido directamente en el punto</p>
              </div>
              <input
                type="checkbox"
                checked={allowTakeout}
                onChange={(e) => setAllowTakeout(e.target.checked)}
                className={styles.checkbox}
              />
            </div>

            <div className={styles.toggleRow}>
              <div>
                <strong>Domicilio / Envío</strong>
                <p>Habilita entregas a domicilio con dirección en el carrito</p>
              </div>
              <input
                type="checkbox"
                checked={allowDelivery}
                onChange={(e) => setAllowDelivery(e.target.checked)}
                className={styles.checkbox}
              />
            </div>

            <div className={styles.toggleRow}>
              <div>
                <strong>Modo solo catálogo (sin carrito)</strong>
                <p>Oculta el botón de pedido y muestra únicamente el catálogo</p>
              </div>
              <input
                type="checkbox"
                checked={isMenuOnly}
                onChange={(e) => setIsMenuOnly(e.target.checked)}
                className={styles.checkbox}
              />
            </div>

            <div className={styles.toggleRow}>
              <div>
                <strong>Pedidos por WhatsApp</strong>
                <p>Envía el pedido formateado directamente al WhatsApp de la tienda</p>
              </div>
              <input
                type="checkbox"
                checked={allowWhatsAppOrdering}
                onChange={(e) => setAllowWhatsAppOrdering(e.target.checked)}
                className={styles.checkbox}
              />
            </div>

            {allowWhatsAppOrdering && (
              <div style={{ marginTop: "12px" }}>
                <Input
                  label="Número de WhatsApp para pedidos"
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  placeholder="+573001234567"
                />
              </div>
            )}

            <div style={{ marginTop: "16px", display: "flex", justifyContent: "flex-end" }}>
              <Button
                variant="primary"
                loading={loadingAction === "capabilities"}
                onClick={handleSaveCapabilities}
              >
                Guardar Capacidades
              </Button>
            </div>
          </div>
        )}

        {/* TAB 3: TENANT STATUS */}
        {activeTab === "status" && (
          <div className={styles.tabBody}>
            <div className={styles.statusBox}>
              <div className={styles.statusText}>
                <strong>Estado actual: {isActive ? "Activo" : "Suspendido"}</strong>
                <p>
                  Si suspendes esta tienda, su catálogo público mostrará un mensaje de no disponible
                  y no se podrán recibir nuevos pedidos.
                </p>
              </div>
              <Button
                variant={isActive ? "danger" : "primary"}
                loading={loadingAction === "status"}
                onClick={handleToggleStatus}
              >
                {isActive ? "Suspender Tienda" : "Reactivar Tienda"}
              </Button>
            </div>
          </div>
        )}

        <div className={styles.footerClose}>
          <Button variant="secondary" onClick={onClose}>
            Cerrar
          </Button>
        </div>
      </div>
    </Modal>
  );
}
