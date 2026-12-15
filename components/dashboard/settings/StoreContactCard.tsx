"use client";

import React, { useState, useTransition } from "react";
import {
  Building2,
  Check,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  RotateCcw,
  Store,
  Truck,
} from "lucide-react";
import { toast } from "sonner";
import { updateStoreContactAction } from "@/app/actions/settings";
import { PhoneCountryInput } from "./PhoneCountryInput";
import styles from "./StoreHeaderPreviewCard.module.css";
import editorStyles from "@/components/dashboard/landing/MobileLandingEditor.module.css";

interface StoreContactCardProps {
  whatsappNumber: string | null;
  phone: string | null;
  city: string | null;
  address: string | null;
  allowDelivery: boolean;
  allowTakeout: boolean;
}

export function StoreContactCard({
  whatsappNumber: initialWhatsapp,
  phone: initialPhone,
  city: initialCity,
  address: initialAddress,
  allowDelivery: initialAllowDelivery,
  allowTakeout: initialAllowTakeout,
}: StoreContactCardProps) {
  const [isPending, startTransition] = useTransition();

  const [draft, setDraft] = useState({
    whatsappNumber: initialWhatsapp ?? initialPhone ?? "",
    phone: initialPhone ?? "",
    city: initialCity ?? "",
    address: initialAddress ?? "",
    allowDelivery: initialAllowDelivery,
    allowTakeout: initialAllowTakeout,
  });
  const [savedState, setSavedState] = useState({ ...draft });

  const hasChanges =
    draft.whatsappNumber.trim() !== savedState.whatsappNumber.trim() ||
    draft.phone.trim() !== savedState.phone.trim() ||
    draft.city.trim() !== savedState.city.trim() ||
    draft.address.trim() !== savedState.address.trim() ||
    draft.allowDelivery !== savedState.allowDelivery ||
    draft.allowTakeout !== savedState.allowTakeout;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await updateStoreContactAction(draft);
      if (res.success) {
        const normalized = {
          whatsappNumber: draft.whatsappNumber.trim(),
          phone: draft.phone.trim(),
          city: draft.city.trim(),
          address: draft.address.trim(),
          allowDelivery: draft.allowDelivery,
          allowTakeout: draft.allowTakeout,
        };
        setDraft(normalized);
        setSavedState(normalized);
        toast.success(res.message);
      } else {
        toast.error(res.message);
      }
    });
  }

  return (
    <form className={styles.card} onSubmit={handleSubmit}>
      <div className={styles.cardHeader}>
        <div className={styles.headerTitleGroup}>
          <div className={styles.headerIcon}>
            <Phone size={20} strokeWidth={1.8} />
          </div>
          <div>
            <h2 className={styles.cardTitle}>Contacto, ubicación y entregas</h2>
            <p className={styles.cardSubtitle}>
              Define el WhatsApp donde recibes pedidos, tu ubicación y si ofreces domicilio o recogida en tienda.
            </p>
          </div>
        </div>
      </div>

      <div className={styles.section}>
        <div className={styles.twoColGrid}>
          <div className={styles.fieldGroup}>
            <label htmlFor="contact-whatsapp" className={styles.label}>
              <MessageCircle size={15} className={styles.labelIconWa} />
              <span>WhatsApp para pedidos</span>
            </label>
            <PhoneCountryInput
              id="contact-whatsapp"
              value={draft.whatsappNumber}
              onChange={(val) => setDraft((p) => ({ ...p, whatsappNumber: val }))}
              ariaLabel="WhatsApp para pedidos"
            />
            <span className={styles.fieldHint}>Aquí llegarán los pedidos de tus clientes.</span>
          </div>

          <div className={styles.fieldGroup}>
            <label htmlFor="contact-phone" className={styles.label}>
              <Phone size={15} className={styles.labelIcon} />
              <span>Teléfono de contacto</span>
            </label>
            <PhoneCountryInput
              id="contact-phone"
              value={draft.phone}
              onChange={(val) => setDraft((p) => ({ ...p, phone: val }))}
              ariaLabel="Teléfono de contacto"
            />
          </div>

          <div className={styles.fieldGroup}>
            <label htmlFor="contact-city" className={styles.label}>
              <Building2 size={15} className={styles.labelIcon} />
              <span>Ciudad</span>
            </label>
            <input
              id="contact-city"
              type="text"
              className={styles.input}
              value={draft.city}
              onChange={(e) => setDraft((p) => ({ ...p, city: e.target.value }))}
              placeholder="Ej. Medellín"
            />
          </div>

          <div className={styles.fieldGroup}>
            <label htmlFor="contact-address" className={styles.label}>
              <MapPin size={15} className={styles.labelIcon} />
              <span>Dirección</span>
            </label>
            <input
              id="contact-address"
              type="text"
              className={styles.input}
              value={draft.address}
              onChange={(e) => setDraft((p) => ({ ...p, address: e.target.value }))}
              placeholder="Ej. Calle 10 # 42-15"
            />
          </div>
        </div>

        <div className={styles.divider} />

        <div className={styles.fieldGrid}>
          <div>
            <h3 className={styles.sectionHeading}>Modalidades de entrega</h3>
            <p className={styles.fieldHint} style={{ margin: "4px 0 0" }}>
              Activa solo las opciones que ofreces. Si desactivas una, dejará de mostrarse en tus productos.
            </p>
          </div>

          <div className={editorStyles.switchRow}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
              <Truck size={18} color="#475569" style={{ flexShrink: 0 }} />
              <div style={{ minWidth: 0 }}>
                <div className={editorStyles.switchTitle}>Envío a domicilio</div>
                <div className={editorStyles.switchHint}>
                  Muestra en tus productos que realizas entregas{draft.city.trim() ? ` en ${draft.city.trim()}` : ""}.
                </div>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={draft.allowDelivery}
              aria-label="Envío a domicilio"
              onClick={() =>
                setDraft((p) => ({ ...p, allowDelivery: !p.allowDelivery }))
              }
              className={`${editorStyles.switchBtn} ${
                draft.allowDelivery ? editorStyles["switchBtn--active"] : ""
              }`}
            >
              <span className={editorStyles.switchThumb} />
            </button>
          </div>

          <div className={editorStyles.switchRow}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
              <Store size={18} color="#475569" style={{ flexShrink: 0 }} />
              <div style={{ minWidth: 0 }}>
                <div className={editorStyles.switchTitle}>Recogida en tienda</div>
                <div className={editorStyles.switchHint}>
                  Permite que tus clientes recojan su pedido{draft.address.trim() ? ` en ${draft.address.trim()}` : " en tu punto físico"}.
                </div>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={draft.allowTakeout}
              aria-label="Recogida en tienda"
              onClick={() =>
                setDraft((p) => ({ ...p, allowTakeout: !p.allowTakeout }))
              }
              className={`${editorStyles.switchBtn} ${
                draft.allowTakeout ? editorStyles["switchBtn--active"] : ""
              }`}
            >
              <span className={editorStyles.switchThumb} />
            </button>
          </div>
        </div>
      </div>

      <div className={styles.footerBar}>
        <span className={styles.saveStatus}>
          {hasChanges ? "Tienes cambios sin guardar" : "Todo guardado"}
        </span>
        <div className={styles.footerButtons}>
          {hasChanges && (
            <button
              type="button"
              className={styles.secondaryBtn}
              disabled={isPending}
              onClick={() => {
                setDraft({ ...savedState });
                toast.info("Cambios descartados");
              }}
            >
              <RotateCcw size={15} />
              <span>Descartar</span>
            </button>
          )}
          <button
            type="submit"
            className={styles.primaryBtn}
            disabled={!hasChanges || isPending}
          >
            {isPending ? <Loader2 size={16} className={styles.spin} /> : <Check size={16} />}
            <span>Guardar cambios</span>
          </button>
        </div>
      </div>
    </form>
  );
}
