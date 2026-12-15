"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { CalendarClock, Camera, CheckCircle2, ChevronDown, MessageCircle, ShoppingBag, Trash2, X } from "lucide-react";
import { formatCOP, getCartItemModifiersText } from "@/lib/storefront/core/whatsapp-message";
import type { LumaCartDrawerProps } from "../../contracts";
import { useCartDrawerState } from "../../shared/useCartDrawerState";
import { bakeryPaletteToCssVars, resolveBakeryPaletteByAccent } from "../utils/palettes";
import styles from "./BakeryCartDrawer.module.css";

gsap.registerPlugin(useGSAP);

const TIME_SLOTS = [
  { label: "Mañana (9:00–12:00)", startMin: 9 * 60, endMin: 12 * 60 },
  { label: "Tarde (12:00–17:00)", startMin: 12 * 60, endMin: 17 * 60 },
  { label: "Noche (17:00–20:00)", startMin: 17 * 60, endMin: 20 * 60 },
] as const;

function parseTimeToMinutes(value?: string | null): number | null {
  if (!value) return null;
  const [hStr, mStr] = value.split(":");
  const h = Number.parseInt(hStr ?? "", 10);
  const m = Number.parseInt(mStr ?? "0", 10);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}

/**
 * Carrito slide-over para «La Vitrina» (`bakery-cakes`):
 * - Deslizamiento GSAP de 250 ms respetando `prefers-reduced-motion`.
 * - Programación de fecha y franja respetando anticipación mínima.
 * - Zonas y costo de entrega configurados por la tienda.
 * - Aviso honesto sobre foto de referencia al enviar por WhatsApp.
 * - Pantalla de confirmación explicando que el pedido queda pendiente de confirmación de la tienda.
 */
export function BakeryCartDrawer({
  isOpen,
  onClose,
  cart,
  setCart,
  brandColor,
  buttonTextColor,
  isStoreOpen = true,
  allowTakeout = true,
  allowDelivery = true,
  allowWhatsAppOrdering = true,
  whatsappNumber = null,
  minLeadHours = 0,
  businessHours,
  deliveryZonesInfo = "",
}: LumaCartDrawerProps) {
  const formId = useId();
  const drawerRef = useRef<HTMLElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const addressInputRef = useRef<HTMLInputElement>(null);
  const [notesExpanded, setNotesExpanded] = useState(false);
  const allowToday = minLeadHours === 0 && isStoreOpen;
  const [selectedDay, setSelectedDay] = useState<"today" | "tomorrow" | "custom">(
    allowToday ? "today" : "tomorrow"
  );
  const [customDate, setCustomDate] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const availableTimeSlots = useMemo<string[]>(() => {
    const openDays = (businessHours ?? []).filter((d) => !d.isClosed && d.closeTime);
    if (openDays.length === 0) return TIME_SLOTS.map((s) => s.label);
    const maxClose = Math.max(
      ...openDays
        .map((d) => parseTimeToMinutes(d.closeTime))
        .filter((v): v is number => v !== null)
    );
    if (!Number.isFinite(maxClose)) return TIME_SLOTS.map((s) => s.label);
    const matching = TIME_SLOTS.filter((slot) => slot.startMin < maxClose);
    return (matching.length > 0 ? matching : TIME_SLOTS).map((s) => s.label);
  }, [businessHours]);

  const [selectedSlot, setSelectedSlot] = useState<string>(
    availableTimeSlots[0] ?? TIME_SLOTS[0].label
  );
  const effectiveSlot = availableTimeSlots.includes(selectedSlot)
    ? selectedSlot
    : availableTimeSlots[0] ?? TIME_SLOTS[0].label;
  const [orderCompleted, setOrderCompleted] = useState(false);

  const minDateStr = useMemo(() => {
    const now = new Date();
    const offsetDays = minLeadHours >= 24 ? 1 : 0;
    now.setDate(now.getDate() + offsetDays);
    return now.toISOString().slice(0, 10);
  }, [minLeadHours]);

  useGSAP(
    () => {
      if (!isOpen || !drawerRef.current || typeof window.matchMedia !== "function") return;
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          drawerRef.current,
          { xPercent: 100 },
          { xPercent: 0, duration: 0.25, ease: "power2.out", clearProps: "transform" }
        );
      });
      return () => mm.revert();
    },
    { dependencies: [isOpen], revertOnUpdate: true }
  );

  const {
    orderType,
    setOrderType,
    customerName,
    setCustomerName,
    customerPhone,
    setCustomerPhone,
    deliveryAddress,
    setDeliveryAddress,
    setDeliverySchedule,
    orderNotes,
    setOrderNotes,
    awaitingWhatsAppConfirm,
    setAwaitingWhatsAppConfirm,
    totalAmount,
    hasValidWhatsApp,
    updateQuantity,
    removeItem,
    handleCheckout,
    handleConfirmSent,
  } = useCartDrawerState({
    cart,
    setCart,
    onClose,
    allowDelivery,
    allowWhatsAppOrdering,
    whatsappNumber,
  });

  const computedSchedule = useMemo(() => {
    const dayLabel =
      selectedDay === "today"
        ? "Hoy"
        : selectedDay === "tomorrow"
          ? "Mañana"
          : customDate
            ? customDate
            : "Fecha por confirmar";
    return `${dayLabel} · ${effectiveSlot}`;
  }, [selectedDay, customDate, effectiveSlot]);

  useEffect(() => {
    setDeliverySchedule(computedSchedule);
  }, [computedSchedule, setDeliverySchedule]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === "undefined") return null;

  const palette = resolveBakeryPaletteByAccent(brandColor);
  const cssVars = bakeryPaletteToCssVars(palette);
  if (brandColor && brandColor.trim()) {
    cssVars["--bk-accent"] = brandColor.trim();
  }
  if (buttonTextColor && buttonTextColor.trim()) {
    cssVars["--bk-accent-fg"] = buttonTextColor.trim();
  }

  const totalCount = cart.reduce((acc, item) => acc + item.quantity, 0);
  const showDeliveryOption = Boolean(allowDelivery || allowWhatsAppOrdering);
  const showTakeoutOption = Boolean(allowTakeout || allowWhatsAppOrdering);
  const showSegmentedToggle = showDeliveryOption && showTakeoutOption;
  const showNotesArea = notesExpanded || orderNotes.trim().length > 0;

  const handleCloseAfterSuccess = () => {
    setOrderCompleted(false);
    handleConfirmSent();
  };

  return createPortal(
    <div
      className={styles.overlay}
      style={cssVars as React.CSSProperties}
      role="dialog"
      aria-modal="true"
      aria-label="Tu bolsa"
      onClick={onClose}
    >
      <aside ref={drawerRef} className={styles.drawer} onClick={(e) => e.stopPropagation()}>
        <header className={styles.header}>
          <div className={styles.headerTitleGroup}>
            <h2 className={styles.title}>Tu bolsa</h2>
            <span className={styles.countBadge}>{totalCount}</span>
          </div>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Cerrar bolsa"
          >
            <X size={20} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </header>

        <div className={styles.body}>
          {orderCompleted ? (
            <div className={styles.emptyState}>
              <CheckCircle2 size={36} strokeWidth={1.5} aria-hidden="true" className={styles.successIcon} />
              <p className={styles.emptyTitle}>Pedido enviado a WhatsApp</p>
              <p className={styles.emptyDesc}>
                Tu solicitud queda pendiente hasta que la tienda confirme disponibilidad,
                valor de domicilio y medio de pago en el chat.
              </p>
              <button
                type="button"
                className={styles.emptyBtn}
                onClick={handleCloseAfterSuccess}
              >
                Volver al catálogo
              </button>
            </div>
          ) : cart.length === 0 ? (
            <div className={styles.emptyState}>
              <ShoppingBag size={30} strokeWidth={1.5} aria-hidden="true" className={styles.emptyIcon} />
              <p className={styles.emptyTitle}>Tu bolsa está vacía</p>
              <p className={styles.emptyDesc}>
                Explora el catálogo para armar tu pedido.
              </p>
              <button type="button" className={styles.emptyBtn} onClick={onClose}>
                Seguir viendo el catálogo
              </button>
            </div>
          ) : (
            <>
              <ul className={styles.itemsList}>
                {cart.map((item) => {
                  const modText = getCartItemModifiersText(item);
                  return (
                    <li key={item.id} className={styles.itemRow}>
                      <div className={styles.itemMedia}>
                        {item.menuItem.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.menuItem.imageUrl}
                            alt={item.menuItem.name}
                            className={styles.itemImg}
                          />
                        ) : (
                          <span className={styles.itemFallback} aria-hidden="true">
                            {item.menuItem.name.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                      </div>

                      <div className={styles.itemContent}>
                        <div className={styles.itemTop}>
                          <div>
                            <div className={styles.itemName}>{item.menuItem.name}</div>
                            {modText && <p className={styles.itemMods}>{modText}</p>}
                          </div>
                          <button
                            type="button"
                            className={styles.removeBtn}
                            onClick={() => removeItem(item.id)}
                            aria-label={`Eliminar ${item.menuItem.name}`}
                          >
                            <Trash2 size={16} strokeWidth={1.5} aria-hidden="true" />
                          </button>
                        </div>

                        <div className={styles.itemBottom}>
                          <div className={styles.qtyStepper}>
                            <button
                              type="button"
                              className={styles.qtyBtn}
                              onClick={() => updateQuantity(item.id, -1)}
                              aria-label="Disminuir cantidad"
                            >
                              -
                            </button>
                            <span className={styles.qtyValue}>{item.quantity}</span>
                            <button
                              type="button"
                              className={styles.qtyBtn}
                              onClick={() => updateQuantity(item.id, 1)}
                              aria-label="Aumentar cantidad"
                            >
                              +
                            </button>
                          </div>
                          <span className={styles.itemSubtotal}>{formatCOP(item.subtotal)}</span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>

              <div className={styles.sectionCard}>
                <div className={styles.scheduleHeader}>
                  <CalendarClock size={16} strokeWidth={1.75} aria-hidden="true" />
                  <span className={styles.label}>Programar entrega o recogida</span>
                </div>

                {minLeadHours > 0 && (
                  <p className={styles.leadHint}>
                    Este catálogo requiere mínimo {minLeadHours} h de anticipación.
                  </p>
                )}

                <div className={styles.scheduleDayRow}>
                  {allowToday && (
                    <button
                      type="button"
                      className={`${styles.scheduleChip} ${
                        selectedDay === "today" ? styles.scheduleChipActive : ""
                      }`}
                      onClick={() => setSelectedDay("today")}
                    >
                      Hoy
                    </button>
                  )}
                  <button
                    type="button"
                    className={`${styles.scheduleChip} ${
                      selectedDay === "tomorrow" ? styles.scheduleChipActive : ""
                    }`}
                    onClick={() => setSelectedDay("tomorrow")}
                  >
                    Mañana
                  </button>
                  <button
                    type="button"
                    className={`${styles.scheduleChip} ${
                      selectedDay === "custom" ? styles.scheduleChipActive : ""
                    }`}
                    onClick={() => setSelectedDay("custom")}
                  >
                    Otra fecha
                  </button>
                </div>

                {selectedDay === "custom" && (
                  <input
                    type="date"
                    min={minDateStr}
                    className={styles.input}
                    value={customDate}
                    onChange={(e) => setCustomDate(e.target.value)}
                    aria-label="Elegir fecha"
                  />
                )}

                <div className={styles.field}>
                  <label htmlFor={`${formId}-slot`} className={styles.label}>
                    Franja horaria
                  </label>
                  <select
                    id={`${formId}-slot`}
                    className={styles.input}
                    value={effectiveSlot}
                    onChange={(e) => setSelectedSlot(e.target.value)}
                  >
                    {availableTimeSlots.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className={styles.sectionCard}>
                {showSegmentedToggle && (
                  <div className={styles.segmented} role="tablist" aria-label="Modalidad de entrega">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={orderType === "DELIVERY"}
                      className={`${styles.segmentBtn} ${
                        orderType === "DELIVERY" ? styles.segmentBtnActive : ""
                      }`}
                      onClick={() => setOrderType("DELIVERY")}
                    >
                      Domicilio
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={orderType === "TAKEOUT"}
                      className={`${styles.segmentBtn} ${
                        orderType === "TAKEOUT" ? styles.segmentBtnActive : ""
                      }`}
                      onClick={() => setOrderType("TAKEOUT")}
                    >
                      Recoger en tienda
                    </button>
                  </div>
                )}

                {orderType === "DELIVERY" && deliveryZonesInfo && (
                  <p className={styles.zonesHint}>{deliveryZonesInfo}</p>
                )}

                <div className={styles.field}>
                  <label htmlFor={`${formId}-name`} className={styles.label}>
                    Nombre completo
                  </label>
                  <input
                    ref={nameInputRef}
                    id={`${formId}-name`}
                    type="text"
                    className={styles.input}
                    value={customerName}
                    onChange={(e) => {
                      setCustomerName(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="Ej. Laura Gómez"
                  />
                </div>

                <div className={styles.field}>
                  <label htmlFor={`${formId}-phone`} className={styles.label}>
                    Celular / WhatsApp
                  </label>
                  <input
                    id={`${formId}-phone`}
                    type="tel"
                    className={styles.input}
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="Ej. 300 123 4567"
                  />
                </div>

                {orderType === "DELIVERY" && (
                  <div className={styles.field}>
                    <label htmlFor={`${formId}-address`} className={styles.label}>
                      Dirección de entrega
                    </label>
                    <input
                      ref={addressInputRef}
                      id={`${formId}-address`}
                      type="text"
                      className={styles.input}
                      value={deliveryAddress}
                      onChange={(e) => {
                        setDeliveryAddress(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder="Barrio, calle, número, apto"
                    />
                  </div>
                )}

                <button
                  type="button"
                  className={styles.notesToggle}
                  onClick={() => setNotesExpanded((v) => !v)}
                  aria-expanded={showNotesArea}
                >
                  <span>Dedicatoria o notas del pedido</span>
                  <ChevronDown size={16} strokeWidth={1.5} aria-hidden="true" />
                </button>

                {showNotesArea && (
                  <textarea
                    className={styles.textarea}
                    value={orderNotes}
                    onChange={(e) => setOrderNotes(e.target.value)}
                    placeholder="Ej. Mensaje de dedicatoria, horario o indicaciones..."
                  />
                )}

                <div className={styles.photoHintRow}>
                  <Camera size={14} strokeWidth={1.75} aria-hidden="true" />
                  <span>
                    ¿Tienes foto de referencia? Adjúntala en el chat de WhatsApp al enviar tu pedido.
                  </span>
                </div>
              </div>
            </>
          )}
        </div>

        {cart.length > 0 && !orderCompleted && (
          <footer className={styles.footer}>
            {!isStoreOpen && (
              <div className={styles.closedBanner}>
                Actualmente fuera de horario. Puedes dejar tu pedido programado.
              </div>
            )}

            <div className={styles.summaryRow}>
              <span className={styles.summaryLabel}>Subtotal estimado</span>
              <span className={styles.summaryTotal}>{formatCOP(totalAmount)}</span>
            </div>

            {awaitingWhatsAppConfirm ? (
              <div className={styles.confirmBox}>
                <p className={styles.confirmText}>
                  ¿Ya enviaste el mensaje en WhatsApp? Confirma para registrar tu cierre.
                </p>
                <button
                  type="button"
                  className={styles.confirmBtn}
                  onClick={() => setOrderCompleted(true)}
                >
                  Ya envié mi pedido
                </button>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => setAwaitingWhatsAppConfirm(false)}
                >
                  Seguir editando
                </button>
              </div>
            ) : (
              <>
                {formError && (
                  <p className={styles.formError} role="alert">
                    {formError}
                  </p>
                )}
                <button
                  type="button"
                  className={styles.checkoutBtn}
                  onClick={() => {
                    if (!customerName.trim()) {
                      setFormError("Ingresa tu nombre para continuar con el pedido.");
                      nameInputRef.current?.focus();
                      return;
                    }
                    if (orderType === "DELIVERY" && !deliveryAddress.trim()) {
                      setFormError("Ingresa la dirección de entrega a domicilio.");
                      addressInputRef.current?.focus();
                      return;
                    }
                    setFormError(null);
                    handleCheckout();
                  }}
                  disabled={!allowWhatsAppOrdering || !hasValidWhatsApp}
                >
                  <MessageCircle size={18} strokeWidth={1.75} aria-hidden="true" />
                  <span>Enviar pedido por WhatsApp</span>
                </button>
              </>
            )}
          </footer>
        )}
      </aside>
    </div>,
    document.body
  );
}
