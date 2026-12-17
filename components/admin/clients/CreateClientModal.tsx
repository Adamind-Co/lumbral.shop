"use client";

import React, { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { FloatingInput, FloatingSelect } from "@/components/ui/FloatingField";
import { createTenantWithOwnerAction } from "@/app/actions/platform-admin-accounts";
import { LUMA_TEMPLATES } from "@/lib/templates/registry";
import { slugifyText } from "@/lib/slug";
import { addDaysToDate, formatCurrencyCOP, formatDateShort } from "@/lib/subscription-utils";
import type { AdminPlanSummary } from "@/lib/plans/plan-validation";
import type { PlanKey } from "@/lib/types";
import type { TemplateId } from "@/lib/types/landing";
import { toast } from "sonner";
import { Store, User, CreditCard, RefreshCw, ChevronDown, Check } from "lucide-react";
import sharedStyles from "../subscriptions/AdminModalShared.module.css";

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
}: CreateClientModalProps) {
  const demoPlan = useMemo(() => plans.find((p) => p.key === "DEMO"), [plans]);
  const paidPlan = useMemo(() => plans.find((p) => p.key === "EMPRENDEDOR"), [plans]);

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

  const [planKey, setPlanKey] = useState<PlanKey>("DEMO");
  const [durationDays, setDurationDays] = useState<string>("7");
  const [templateId, setTemplateId] = useState<TemplateId>(defaultTemplateId);
  const [customPriceCop, setCustomPriceCop] = useState<string>("");
  const [initialPaymentCop, setInitialPaymentCop] = useState<string>("20000");

  const [isPending, startTransition] = useTransition();

  const defaultDemoDays = demoPlan?.defaultDays ?? 7;
  const defaultPaidDays = paidPlan?.defaultDays ?? 30;
  const defaultPaidPrice = paidPlan?.priceMonthly ?? 20000;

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
    setPlanKey("DEMO");
    setDurationDays(String(defaultDemoDays));
    setCustomPriceCop("");
    setInitialPaymentCop(String(defaultPaidPrice));
  }, [isOpen, initialValues, defaultDemoDays, defaultPaidPrice]);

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
  const isDemo = planKey === "DEMO";
  const parsedDays = Math.max(1, parseInt(durationDays || "1", 10) || (isDemo ? defaultDemoDays : defaultPaidDays));
  const previewEnd = addDaysToDate(new Date(), parsedDays);

  const handleSelectPlan = (nextKey: PlanKey) => {
    setPlanKey(nextKey);
    if (nextKey === "DEMO") {
      setDurationDays(String(defaultDemoDays));
      setCustomPriceCop("");
    } else {
      setDurationDays(String(defaultPaidDays));
      const effectiveMonthly =
        customPriceCop.trim() !== "" && Number.isFinite(Number(customPriceCop))
          ? Math.max(0, Math.round(Number(customPriceCop)))
          : defaultPaidPrice;
      setInitialPaymentCop(String(effectiveMonthly));
    }
  };

  const effectiveMonthlyPrice =
    customPriceCop.trim() !== "" && Number.isFinite(Number(customPriceCop))
      ? Math.max(0, Math.round(Number(customPriceCop)))
      : defaultPaidPrice;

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
    if (!businessName.trim() || !ownerName.trim() || !ownerEmail.trim() || ownerPassword.length < 8) {
      toast.error("Completa negocio, propietario, correo y contraseña (mín. 8 caracteres)");
      return;
    }

    const cleanDigits = whatsappLocal.replace(/\D/g, "");
    const fullWhatsApp = cleanDigits ? `${activeCountry.dial}${cleanDigits}` : undefined;
    const parsedCustomPrice =
      !isDemo && customPriceCop.trim() !== "" ? Number(customPriceCop) : undefined;
    const parsedPayment =
      !isDemo && initialPaymentCop.trim() ? Number(initialPaymentCop) : undefined;

    startTransition(async () => {
      const res = await createTenantWithOwnerAction({
        businessName: businessName.trim(),
        slug: slug.trim() || undefined,
        businessCategory,
        city: city.trim() || undefined,
        whatsappNumber: fullWhatsApp,
        ownerName: ownerName.trim(),
        ownerEmail: ownerEmail.trim(),
        ownerPassword,
        planKey,
        durationDays: parsedDays,
        templateId,
        customPriceCop:
          parsedCustomPrice !== undefined && Number.isFinite(parsedCustomPrice) && parsedCustomPrice >= 0
            ? Math.round(parsedCustomPrice)
            : null,
        initialPaymentCop:
          parsedPayment !== undefined && Number.isFinite(parsedPayment)
            ? parsedPayment
            : undefined,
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
        setCustomPriceCop("");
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

  const dayPresets = isDemo ? [7, 14, 30] : [30, 90, 180, 365];

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Nuevo cliente" size="lg" isLoading={isPending}>
      <form
        onSubmit={handleSubmit}
        style={{ display: "flex", flexDirection: "column", gap: 20 }}
      >
        {/* 1. Negocio */}
        <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, fontWeight: 700, color: "#0F172A" }}>
            <Store size={15} color="#0B3B2E" />
            <span>Negocio</span>
          </div>

          <FloatingInput
            label="Nombre del negocio *"
            value={businessName}
            onChange={(e) => {
              setBusinessName(e.target.value);
              if (!slugEdited) setSlug(slugifyText(e.target.value));
            }}
            required
          />

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <FloatingInput
              label="Enlace (slug) *"
              value={slug}
              onChange={(e) => {
                setSlugEdited(true);
                setSlug(slugifyText(e.target.value));
              }}
              hint={slug ? `/${slug}` : "Se genera automático"}
              required
            />

            <FloatingSelect
              label="Categoría"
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
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "stretch" }}>
              <div ref={countryMenuRef} style={{ position: "relative", flexShrink: 0 }}>
                <button
                  type="button"
                  onClick={() => setCountryDropdownOpen((prev) => !prev)}
                  aria-label="Seleccionar país de WhatsApp"
                  style={{
                    height: 52,
                    padding: "0 10px",
                    borderRadius: 10,
                    border: "1px solid #CBD5E1",
                    background: "#FFFFFF",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    cursor: "pointer",
                    fontSize: 13.5,
                    fontWeight: 600,
                    color: "#0F172A",
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activeCountry.flagUrl}
                    alt={activeCountry.name}
                    width={20}
                    height={14}
                    style={{ borderRadius: 2, objectFit: "cover" }}
                  />
                  <span>{activeCountry.prefix}</span>
                  <ChevronDown size={14} color="#64748B" />
                </button>

                {countryDropdownOpen && (
                  <div
                    style={{
                      position: "absolute",
                      top: "calc(100% + 6px)",
                      left: 0,
                      minWidth: 200,
                      background: "#FFFFFF",
                      border: "1px solid #E4E7EC",
                      borderRadius: 10,
                      boxShadow: "0 10px 25px rgba(15, 23, 42, 0.12)",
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
                          padding: "8px 10px",
                          borderRadius: 8,
                          border: "none",
                          background: c.code === phoneCountryCode ? "#E6F4EA" : "transparent",
                          color: "#0F172A",
                          fontSize: 13.5,
                          fontWeight: 600,
                          cursor: "pointer",
                          textAlign: "left",
                        }}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={c.flagUrl} alt={c.name} width={20} height={14} style={{ borderRadius: 2 }} />
                        <span style={{ flex: 1 }}>{c.name}</span>
                        <span style={{ color: "#64748B" }}>{c.prefix}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ flex: 1 }}>
                <FloatingInput
                  label="WhatsApp"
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
          </div>
        </section>

        {/* 2. Propietario */}
        <section style={{ display: "flex", flexDirection: "column", gap: 12, paddingTop: 16, borderTop: "1px solid #E4E7EC" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, fontWeight: 700, color: "#0F172A" }}>
            <User size={15} color="#0B3B2E" />
            <span>Cuenta del propietario</span>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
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
          </div>

          <FloatingInput
            label="Contraseña inicial *"
            type="text"
            value={ownerPassword}
            onChange={(e) => setOwnerPassword(e.target.value)}
            hint="Mínimo 8 caracteres"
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

        {/* 3. Plan y días */}
        <section style={{ display: "flex", flexDirection: "column", gap: 12, paddingTop: 16, borderTop: "1px solid #E4E7EC" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, fontWeight: 700, color: "#0F172A" }}>
            <CreditCard size={15} color="#0B3B2E" />
            <span>Plan y vigencia</span>
          </div>

          <div className={sharedStyles.planCardsGrid}>
            <button
              type="button"
              onClick={() => handleSelectPlan("DEMO")}
              className={`${sharedStyles.planChoiceCard} ${
                isDemo ? sharedStyles["planChoiceCard--active"] : ""
              }`}
            >
              <span className={sharedStyles.planChoiceTitle}>Demo</span>
              <span className={sharedStyles.planChoiceSub}>Gratis por X días</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectPlan("EMPRENDEDOR")}
              className={`${sharedStyles.planChoiceCard} ${
                !isDemo ? sharedStyles["planChoiceCard--active"] : ""
              }`}
            >
              <span className={sharedStyles.planChoiceTitle}>Plan Emprendedor</span>
              <span className={sharedStyles.planChoiceSub}>
                {formatCurrencyCOP(defaultPaidPrice)}/mes · días pagados
              </span>
            </button>
          </div>

          <div className={sharedStyles.chipsGrid}>
            {dayPresets.map((d) => {
              const active = parsedDays === d;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    setDurationDays(String(d));
                    if (!isDemo) {
                      const months = Math.max(1, Math.round(d / 30));
                      setInitialPaymentCop(String(effectiveMonthlyPrice * months));
                    }
                  }}
                  className={`${sharedStyles.chipBtn} ${active ? sharedStyles["chipBtn--active"] : ""}`}
                >
                  {active && <Check size={13} />}
                  <span>{d} días</span>
                </button>
              );
            })}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: isDemo ? "1fr 1fr" : "1fr 1fr 1fr", gap: 12 }}>
            <FloatingInput
              label={isDemo ? "Días de demo *" : "Días pagados *"}
              type="number"
              min={1}
              max={3650}
              value={durationDays}
              onChange={(e) => setDurationDays(e.target.value)}
              hint={`Vence: ${formatDateShort(previewEnd)}`}
              required
            />

            {!isDemo && (
              <FloatingInput
                label="Valor pagado (COP)"
                type="number"
                min={0}
                value={initialPaymentCop}
                onChange={(e) => setInitialPaymentCop(e.target.value)}
              />
            )}

            <FloatingSelect
              label="Plantilla"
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
          </div>

          {!isDemo && (
            <FloatingInput
              label="Tarifa mensual personalizada (COP · opcional)"
              type="number"
              min={0}
              value={customPriceCop}
              onChange={(e) => {
                const raw = e.target.value;
                setCustomPriceCop(raw);
                const parsed = raw.trim() !== "" ? Number(raw) : defaultPaidPrice;
                if (Number.isFinite(parsed) && parsed >= 0) {
                  const months = Math.max(1, Math.round(parsedDays / 30));
                  setInitialPaymentCop(String(Math.round(parsed) * months));
                }
              }}
              hint={`Vacío = tarifa estándar (${formatCurrencyCOP(defaultPaidPrice)}/mes)`}
            />
          )}
        </section>

        <div className={sharedStyles.footer}>
          <Button type="button" variant="outline" onClick={onClose} disabled={isPending}>
            Cancelar
          </Button>
          <Button type="submit" loading={isPending} disabled={isPending}>
            Crear cliente
          </Button>
        </div>
      </form>
    </Modal>
  );
}
