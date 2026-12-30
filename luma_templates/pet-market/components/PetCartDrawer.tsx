"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { ChevronDown, MessageCircle, ShoppingBag, Trash2, X } from "lucide-react";
import { formatCOP, getCartItemModifiersText } from "@/lib/storefront/core/whatsapp-message";
import type { LumaCartDrawerProps } from "../../contracts";
import { useCartDrawerState } from "../../shared/useCartDrawerState";
import { petPaletteToCssVars, resolvePetPaletteByAccent } from "../utils/palettes";
import styles from "./PetCartDrawer.module.css";

gsap.registerPlugin(useGSAP);

export function PetCartDrawer({
  isOpen,
  onClose,
  cart,
  setCart,
  brandColor,
  buttonTextColor,
  motionLevel = "subtle",
  isStoreOpen = true,
  allowTakeout = true,
  allowDelivery = true,
  allowWhatsAppOrdering = true,
  whatsappNumber = null,
}: LumaCartDrawerProps) {
  const formId = useId();
  const [notesExpanded, setNotesExpanded] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLElement>(null);

  const {
    orderType,
    setOrderType,
    customerName,
    setCustomerName,
    customerPhone,
    setCustomerPhone,
    deliveryAddress,
    setDeliveryAddress,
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

  useGSAP(
    () => {
      if (
        !isOpen ||
        !drawerRef.current ||
        motionLevel === "none" ||
        typeof window.matchMedia !== "function"
      ) {
        return;
      }
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        if (overlayRef.current) {
          gsap.fromTo(
            overlayRef.current,
            { opacity: 0 },
            { opacity: 1, duration: 0.2, ease: "power2.out", clearProps: "opacity" }
          );
        }
        gsap.fromTo(
          drawerRef.current,
          { xPercent: 100 },
          { xPercent: 0, duration: 0.26, ease: "power3.out", clearProps: "transform" }
        );
      });
      return () => mm.revert();
    },
    { scope: overlayRef, dependencies: [isOpen, motionLevel], revertOnUpdate: true }
  );

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === "undefined") return null;

  const palette = resolvePetPaletteByAccent(brandColor);
  const cssVars = petPaletteToCssVars(palette);
  if (brandColor && brandColor.trim()) {
    cssVars["--pt-accent"] = brandColor.trim();
  }
  if (buttonTextColor && buttonTextColor.trim()) {
    cssVars["--pt-accent-fg"] = buttonTextColor.trim();
  }

  const totalCount = cart.reduce((acc, item) => acc + item.quantity, 0);
  const showDeliveryOption = Boolean(allowDelivery);
  const showTakeoutOption = Boolean(allowTakeout) || !showDeliveryOption;
  const showSegmentedToggle = showDeliveryOption && showTakeoutOption;
  const showNotesArea = notesExpanded || orderNotes.trim().length > 0;

  return createPortal(
    <div
      ref={overlayRef}
      className={styles.overlay}
      style={cssVars as React.CSSProperties}
      role="dialog"
      aria-modal="true"
      aria-label="Tu Carrito"
      onClick={onClose}
    >
      <aside ref={drawerRef} className={styles.drawer} onClick={(e) => e.stopPropagation()}>
        <header className={styles.header}>
          <div className={styles.headerTitleGroup}>
            <h2 className={styles.title}>Tu Carrito</h2>
            <span className={styles.countBadge}>{totalCount}</span>
          </div>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Cerrar carrito"
          >
            <X size={20} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </header>

        <div className={styles.body}>
          {cart.length === 0 ? (
            <div className={styles.emptyState}>
              <ShoppingBag size={30} strokeWidth={1.5} aria-hidden="true" className={styles.emptyIcon} />
              <p className={styles.emptyTitle}>Tu carrito está vacío</p>
              <p className={styles.emptyDesc}>
                Agrega alimento, snacks o accesorios para tu mascota.
              </p>
              <button type="button" className={styles.emptyBtn} onClick={onClose}>
                Explorar tienda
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
                            width={72}
                            height={72}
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
                            {item.suggestedSlot && (
                              <p className={styles.itemMods}>
                                Horario sugerido: {item.suggestedSlot} · por confirmar
                              </p>
                            )}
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

                <div className={styles.field}>
                  <label htmlFor={`${formId}-name`} className={styles.label}>
                    Nombre completo
                  </label>
                  <input
                    id={`${formId}-name`}
                    type="text"
                    className={styles.input}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Ej. Carlos Ramírez"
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
                    placeholder="Ej. 310 555 1234"
                  />
                </div>

                {orderType === "DELIVERY" && (
                  <div className={styles.field}>
                    <label htmlFor={`${formId}-address`} className={styles.label}>
                      Dirección de entrega
                    </label>
                    <input
                      id={`${formId}-address`}
                      type="text"
                      className={styles.input}
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder="Barrio, calle, número, torre/apto"
                    />
                  </div>
                )}

                <button
                  type="button"
                  className={styles.notesToggle}
                  onClick={() => setNotesExpanded((v) => !v)}
                  aria-expanded={showNotesArea}
                >
                  <span>Indicaciones para tu mascota o entrega</span>
                  <ChevronDown size={16} strokeWidth={1.5} aria-hidden="true" />
                </button>

                {showNotesArea && (
                  <textarea
                    className={styles.textarea}
                    value={orderNotes}
                    onChange={(e) => setOrderNotes(e.target.value)}
                    placeholder="Ej. Portería, horario preferido o raza/edad de tu mascota..."
                  />
                )}
              </div>
            </>
          )}
        </div>

        {cart.length > 0 && (
          <footer className={styles.footer}>
            {!isStoreOpen && (
              <div className={styles.closedBanner}>
                Actualmente fuera de horario. Tu pedido será atendido al abrir.
              </div>
            )}

            <div className={styles.summaryRow}>
              <span className={styles.summaryLabel}>Subtotal estimado</span>
              <span className={styles.summaryTotal}>{formatCOP(totalAmount)}</span>
            </div>

            {awaitingWhatsAppConfirm ? (
              <div className={styles.confirmBox}>
                <p className={styles.confirmText}>
                  ¿Ya enviaste el pedido en WhatsApp? Confirma para limpiar el carrito.
                </p>
                <button type="button" className={styles.confirmBtn} onClick={handleConfirmSent}>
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
              <button
                type="button"
                className={styles.checkoutBtn}
                onClick={handleCheckout}
                disabled={!allowWhatsAppOrdering || !hasValidWhatsApp}
              >
                <MessageCircle size={18} strokeWidth={1.75} aria-hidden="true" />
                <span>Confirmar por WhatsApp</span>
              </button>
            )}
          </footer>
        )}
      </aside>
    </div>,
    document.body
  );
}
