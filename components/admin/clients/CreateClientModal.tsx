"use client";

import React, { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { FloatingInput, FloatingSelect } from "@/components/ui/FloatingField";
import { createTenantWithOwnerAction } from "@/app/actions/platform-admin-accounts";
import { LUMA_TEMPLATES } from "@/lib/templates/registry";
import { slugifyText } from "@/lib/slug";
import { formatCurrencyCOP } from "@/lib/subscription-utils";
import type { AdminPlanSummary } from "@/lib/plans/plan-validation";
import type { PlanKey } from "@/lib/types";
import type { TemplateId } from "@/lib/types/landing";
import { toast } from "sonner";
import { Store, User, CreditCard, RefreshCw, ChevronDown, AlertTriangle } from "lucide-react";

export interface CreateClientInitialValues {
  prospectId?: string;
  businessName?: string;
  businessCategory?: string;
  city?: string;
  whatsappNumber?: string;
  ownerName?: string;
  ownerEmail?: string;
}

interface CreateClientModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (created?: { tenantId: string; prospectId?: string }) => void;
  initialValues?: CreateClientInitialValues | null;
  disabledTemplateIds?: string[];
  plans?: AdminPlanSummary[];
  onGoToPlans?: () => void;
}

const PHONE_COUNTRIES = [
  {
    code: "CO",
    name: "Colombia",
    prefix: "+57",
    dial: "57",
    flagUrl: "/images/countries_flags/co.svg",
  },
  {
    code: "US",
    name: "Estados Unidos",
    prefix: "+1",
    dial: "1",
    flagUrl: "/images/countries_flags/us.svg",
  },
];

function parseIncomingPhone(raw?: string): { code: string; local: string } {
  if (!raw) return { code: "CO", local: "" };
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("1") && digits.length >= 10) {
    return { code: "US", local: digits.length === 11 ? digits.slice(1) : digits };
  }
  if (digits.startsWith("57") && digits.length >= 12) {
    return { code: "CO", local: digits.slice(2) };
  }
  return { code: "CO", local: digits };
}

export function CreateClientModal({
  isOpen,
  onClose,
  onSuccess,
  initialValues,
  disabledTemplateIds = [],
  plans = [],
  onGoToPlans,
}: CreateClientModalProps) {
  const activePlans = useMemo(() => plans.filter((p) => p.isActive), [plans]);
  const availableTemplates = LUMA_TEMPLATES.filter(
    (tpl) => !disabledTemplateIds.includes(tpl.id)
  );
  const selectableTemplates =
    availableTemplates.length > 0 ? availableTemplates : LUMA_TEMPLATES;
  const defaultTemplateId = selectableTemplates[0].id;
  const [businessName, setBusinessName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [businessCategory, setBusinessCategory] = useState("GENERAL");
  const [city, setCity] = useState("");

  const [phoneCountryCode, setPhoneCountryCode] = useState("CO");
  const [whatsappLocal, setWhatsappLocal] = useState("");
  const [countryDropdownOpen, setCountryDropdownOpen] = useState(false);
  const countryMenuRef = useRef<HTMLDivElement>(null);

  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");

  const [planKey, setPlanKey] = useState<PlanKey>("");
  const [templateId, setTemplateId] = useState<TemplateId>(defaultTemplateId);
  const [initialTerm, setInitialTerm] = useState<"ACTIVE_30" | "TRIAL_14" | "ACTIVE_UNLIMITED">("ACTIVE_30");
  const [initialPaymentCop, setInitialPaymentCop] = useState<string | null>(null);

  const [isPending, startTransition] = useTransition();

  const selectedPlan = useMemo(
    () => activePlans.find((p) => p.key === planKey) ?? activePlans[0] ?? null,
    [activePlans, planKey]
  );

  const paymentFieldValue =
    initialPaymentCop !== null
      ? initialPaymentCop
      : selectedPlan
        ? String(selectedPlan.priceMonthly)
        : "";

  useEffect(() => {
    if (!isOpen) return;
    if (initialValues) {
      const name = initialValues.businessName ?? "";
      setBusinessName(name);
      setSlug(slugifyText(name));
      setSlugEdited(false);
      setBusinessCategory(initialValues.businessCategory || "GENERAL");
      setCity(initialValues.city ?? "");
      const parsedPhone = parseIncomingPhone(initialValues.whatsappNumber);
      setPhoneCountryCode(parsedPhone.code);
      setWhatsappLocal(parsedPhone.local);
      setOwnerName(initialValues.ownerName ?? "");
      setOwnerEmail(initialValues.ownerEmail ?? "");
    }
  }, [isOpen, initialValues]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (countryMenuRef.current && !countryMenuRef.current.contains(e.target as Node)) {
        setCountryDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  if (!isOpen) return null;

  const activeCountry =
    PHONE_COUNTRIES.find((c) => c.code === phoneCountryCode) ?? PHONE_COUNTRIES[0];

  const handleNameChange = (value: string) => {
    setBusinessName(value);
    if (!slugEdited) {
      setSlug(slugifyText(value));
    }
  };

  const generatePassword = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
    let pass = "";
    for (let i = 0; i < 10; i++) {
      pass += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setOwnerPassword(pass);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlan) {
      toast.error("Debes tener al menos un plan activo creado en el Gestor de Planes");
      return;
    }
    if (!businessName.trim() || !ownerName.trim() || !ownerEmail.trim() || ownerPassword.length < 6) {
      toast.error("Completa negocio, propietario, correo y contraseña (mín. 6 caracteres)");
      return;
    }

    const cleanDigits = whatsappLocal.replace(/\D/g, "");
    const fullWhatsApp = cleanDigits ? `${activeCountry.dial}${cleanDigits}` : undefined;
    const termConfig =
      initialTerm === "TRIAL_14"
        ? { subscriptionStatus: "TRIAL" as const, cycleDays: 14 }
        : initialTerm === "ACTIVE_UNLIMITED"
          ? { subscriptionStatus: "ACTIVE" as const, cycleDays: 0 }
          : { subscriptionStatus: "ACTIVE" as const, cycleDays: 30 };

    startTransition(async () => {
      const parsedPayment = paymentFieldValue.trim() ? Number(paymentFieldValue) : undefined;
      const res = await createTenantWithOwnerAction({
        businessName: businessName.trim(),
        slug: slug.trim() || undefined,
        businessCategory,
        city: city.trim() || undefined,
        whatsappNumber: fullWhatsApp,
        ownerName: ownerName.trim(),
        ownerEmail: ownerEmail.trim(),
        ownerPassword,
        planKey: selectedPlan.key,
        templateId,
        subscriptionStatus: termConfig.subscriptionStatus,
        cycleDays: termConfig.cycleDays,
        initialPaymentCop: Number.isFinite(parsedPayment) ? parsedPayment : undefined,
      });

      if (res.success) {
        toast.success(res.message);
        setBusinessName("");
        setSlug("");
        setSlugEdited(false);
        setCity("");
        setWhatsappLocal("");
        setOwnerName("");
        setOwnerEmail("");
        setOwnerPassword("");
        setPlanKey("");
        setInitialPaymentCop(null);
        onSuccess(
          res.data
            ? { tenantId: res.data.tenantId, prospectId: initialValues?.prospectId }
            : undefined
        );
        onClose();
      } else {
        toast.error(res.message);
      }
    });
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Crear Nuevo Negocio y Cuenta" size="lg">
      <form
        onSubmit={handleSubmit}
        style={{ display: "flex", flexDirection: "column", gap: 22 }}
      >
        {/* Bloque 1: Datos del Negocio */}
        <section style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: 13.5,
              fontWeight: 700,
              color: "#0F172A",
            }}
          >
            <Store size={16} color="#2563EB" />
            <span>1. Datos del Negocio</span>
          </div>

          <FloatingInput
            label="Nombre del negocio *"
            value={businessName}
            onChange={(e) => handleNameChange(e.target.value)}
            required
          />

          <FloatingInput
            label="Enlace público (slug) *"
            value={slug}
            onChange={(e) => {
              setSlugEdited(true);
              setSlug(slugifyText(e.target.value));
            }}
            hint={slug ? `La tienda quedará en /${slug}` : "Se genera automático desde el nombre"}
            required
          />

          <FloatingSelect
            label="Categoría del negocio"
            value={businessCategory}
            onChange={(e) => setBusinessCategory(e.target.value)}
          >
            <option value="GENERAL">Comercio General</option>
            <option value="FASHION">Ropa y Moda</option>
            <option value="FOOTWEAR">Calzado</option>
            <option value="COSMETICS">Cosméticos y Belleza</option>
            <option value="PETS">Mascotas</option>
            <option value="FOOD">Alimentos y Bebidas</option>
          </FloatingSelect>

          {/* Selector de WhatsApp con bandera CO / US */}
          <div style={{ display: "flex", gap: 10, alignItems: "stretch" }}>
            <div ref={countryMenuRef} style={{ position: "relative", flexShrink: 0 }}>
              <button
                type="button"
                onClick={() => setCountryDropdownOpen((prev) => !prev)}
                aria-label="Seleccionar país de WhatsApp"
                style={{
                  height: 52,
                  padding: "0 12px",
                  borderRadius: 10,
                  border: "1.5px solid #CBD5E1",
                  background: "#FFFFFF",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  cursor: "pointer",
                  fontSize: 14,
                  fontWeight: 600,
                  color: "#0F172A",
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activeCountry.flagUrl}
                  alt={activeCountry.name}
                  width={22}
                  height={16}
                  style={{ borderRadius: 3, objectFit: "cover" }}
                />
                <span>{activeCountry.prefix}</span>
                <ChevronDown size={15} color="#64748B" />
              </button>

              {countryDropdownOpen && (
                <div
                  style={{
                    position: "absolute",
                    top: "calc(100% + 6px)",
                    left: 0,
                    minWidth: 210,
                    background: "#FFFFFF",
                    border: "1px solid #E2E8F0",
                    borderRadius: 10,
                    boxShadow: "0 10px 25px rgba(15, 23, 42, 0.14)",
                    padding: 6,
                    zIndex: 50,
                    display: "flex",
                    flexDirection: "column",
                    gap: 4,
                  }}
                >
                  {PHONE_COUNTRIES.map((c) => (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => {
                        setPhoneCountryCode(c.code);
                        setCountryDropdownOpen(false);
                      }}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        padding: "10px 12px",
                        borderRadius: 8,
                        border: "none",
                        background: c.code === phoneCountryCode ? "#EFF6FF" : "transparent",
                        color: "#0F172A",
                        fontSize: 14,
                        fontWeight: 600,
                        cursor: "pointer",
                        textAlign: "left",
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={c.flagUrl}
                        alt={c.name}
                        width={22}
                        height={16}
                        style={{ borderRadius: 3, objectFit: "cover" }}
                      />
                      <span style={{ flex: 1 }}>{c.name}</span>
                      <span style={{ color: "#64748B" }}>{c.prefix}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div style={{ flex: 1 }}>
              <FloatingInput
                label="WhatsApp para pedidos"
                type="tel"
                inputMode="numeric"
                value={whatsappLocal}
                onChange={(e) => setWhatsappLocal(e.target.value.replace(/[^\d\s-]/g, ""))}
              />
            </div>
          </div>

          <FloatingInput
            label="Ciudad"
            value={city}
            onChange={(e) => setCity(e.target.value)}
          />
        </section>

        {/* Bloque 2: Cuenta del Propietario */}
        <section
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 14,
            paddingTop: 18,
            borderTop: "1px solid #E2E8F0",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: 13.5,
              fontWeight: 700,
              color: "#0F172A",
            }}
          >
            <User size={16} color="#2563EB" />
            <span>2. Cuenta del Propietario</span>
          </div>

          <FloatingInput
            label="Nombre completo *"
            value={ownerName}
            onChange={(e) => setOwnerName(e.target.value)}
            required
          />

          <FloatingInput
            label="Correo de acceso *"
            type="email"
            value={ownerEmail}
            onChange={(e) => setOwnerEmail(e.target.value)}
            required
          />

          <FloatingInput
            label="Contraseña inicial *"
            type="text"
            value={ownerPassword}
            onChange={(e) => setOwnerPassword(e.target.value)}
            hint="Mínimo 6 caracteres"
            required
            rightSlot={
              <Button
                type="button"
                variant="outline"
                size="sm"
                icon={<RefreshCw size={13} />}
                onClick={generatePassword}
                style={{ height: 34 }}
              >
                Generar
              </Button>
            }
          />
        </section>

        {/* Bloque 3: Plan, Plantilla, Estado Inicial y Cobro */}
        <section
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 14,
            paddingTop: 18,
            borderTop: "1px solid #E2E8F0",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: 13.5,
              fontWeight: 700,
              color: "#0F172A",
            }}
          >
            <CreditCard size={16} color="#2563EB" />
            <span>3. Plan, Plantilla y Cobro Inicial</span>
          </div>

          {activePlans.length === 0 ? (
            <div
              role="alert"
              style={{
                padding: "14px 16px",
                borderRadius: 10,
                background: "#FFFBEB",
                border: "1px solid #FDE68A",
                color: "#92400E",
                display: "flex",
                flexDirection: "column",
                gap: 10,
                fontSize: 13,
              }}
            >
              <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
                <div>
                  <strong>No hay planes activos en la base de datos.</strong>
                  <p style={{ margin: "4px 0 0 0" }}>
                    Para registrar un cliente debes crear o activar al menos un plan en el Gestor
                    de Planes.
                  </p>
                </div>
              </div>
              {onGoToPlans && (
                <div>
                  <Button type="button" variant="outline" size="sm" onClick={onGoToPlans}>
                    Ir al Gestor de Planes
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <FloatingSelect
              label="Plan de suscripción"
              value={selectedPlan?.key ?? ""}
              onChange={(e) => {
                const nextKey = e.target.value as PlanKey;
                setPlanKey(nextKey);
                const nextPlan = activePlans.find((p) => p.key === nextKey);
                if (nextPlan) {
                  setInitialPaymentCop(String(nextPlan.priceMonthly));
                }
              }}
            >
              {activePlans.map((p) => (
                <option key={p.id} value={p.key}>
                  {p.label} (
                  {p.priceMonthly === 0
                    ? "Gratis / $0"
                    : `${formatCurrencyCOP(p.priceMonthly)}/mes`}
                  )
                </option>
              ))}
            </FloatingSelect>
          )}

          <FloatingSelect
            label="Plantilla inicial"
            value={
              selectableTemplates.some((t) => t.id === templateId)
                ? templateId
                : defaultTemplateId
            }
            onChange={(e) => setTemplateId(e.target.value as TemplateId)}
          >
            {selectableTemplates.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tpl.name}
              </option>
            ))}
          </FloatingSelect>

          <FloatingSelect
            label="Estado y vigencia inicial"
            value={initialTerm}
            onChange={(e) =>
              setInitialTerm(e.target.value as "ACTIVE_30" | "TRIAL_14" | "ACTIVE_UNLIMITED")
            }
          >
            <option value="ACTIVE_30">Activo (30 días)</option>
            <option value="TRIAL_14">Prueba (14 días)</option>
            <option value="ACTIVE_UNLIMITED">Activo sin vencimiento</option>
          </FloatingSelect>

          <FloatingInput
            label="Precio / Pago recibido (COP — editable)"
            type="number"
            value={paymentFieldValue}
            onChange={(e) => setInitialPaymentCop(e.target.value)}
            disabled={!selectedPlan}
            hint={
              selectedPlan
                ? `Tarifa base del plan ${selectedPlan.label}: ${
                    selectedPlan.priceMonthly === 0
                      ? "Gratis ($0)"
                      : formatCurrencyCOP(selectedPlan.priceMonthly)
                  }. Cámbialo si aplicas rebaja o cortesía ($0).`
                : "Selecciona un plan activo primero."
            }
          />
        </section>

        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: 12,
            paddingTop: 14,
            borderTop: "1px solid #E2E8F0",
          }}
        >
          <Button type="button" variant="outline" onClick={onClose} disabled={isPending}>
            Cancelar
          </Button>
          <Button type="submit" loading={isPending} disabled={isPending || !selectedPlan}>
            Crear Cliente y Activar
          </Button>
        </div>
      </form>
    </Modal>
  );
}
