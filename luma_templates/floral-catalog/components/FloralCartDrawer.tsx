"use client";

import React, { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, MessageCircle, ShoppingBag, Trash2, X } from "lucide-react";
import { formatCOP, getCartItemModifiersText } from "@/lib/storefront/core/whatsapp-message";
import type { LumaCartDrawerProps } from "../../contracts";
import { useCartDrawerState } from "../../shared/useCartDrawerState";
import { paletteToCssVars, resolvePaletteByAccent } from "../utils/palettes";
import styles from "./FloralCartDrawer.module.css";

/**
 * CartDrawer estilo Shopify concreto y al grano para `floral-catalog`.
 * Se monta en portal conservando las variables de la paleta floral activa
 * y delega validaciones y checkout a `useCartDrawerState`.
 */
export function FloralCartDrawer({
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
}: LumaCartDrawerProps) {
  const formId = useId();
  const [notesExpanded, setNotesExpanded] = useState(false);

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

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === "undefined") return null;

  const palette = resolvePaletteByAccent(brandColor);
  const cssVars = paletteToCssVars(palette);
  if (brandColor && brandColor.trim()) {
    cssVars["--fl-accent"] = brandColor.trim();
  }
  if (buttonTextColor && buttonTextColor.trim()) {
    cssVars["--fl-accent-fg"] = buttonTextColor.trim();
  }

  const totalCount = cart.reduce((acc, item) => acc + item.quantity, 0);
  const showDeliveryOption = Boolean(allowDelivery || allowWhatsAppOrdering);
  const showTakeoutOption = Boolean(allowTakeout || allowWhatsAppOrdering);
  const showSegmentedToggle = showDeliveryOption && showTakeoutOption;
  const showNotesArea = notesExpanded || orderNotes.trim().length > 0;

  return createPortal(
    <div
      className={styles.overlay}
      style={cssVars as React.CSSProperties}
      role="dialog"
      aria-modal="true"
      aria-label="Tu Pedido"
      onClick={onClose}
    >
      <aside className={styles.drawer} onClick={(e) => e.stopPropagation()}>
        <header className={styles.header}>
          <div className={styles.headerTitleGroup}>
            <h2 className={styles.title}>Tu Pedido</h2>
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
              <ShoppingBag size={28} strokeWidth={1.5} aria-hidden="true" className={styles.emptyIcon} />
              <p className={styles.emptyTitle}>Tu pedido está vacío</p>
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
                          <div className={styles.itemTitleWrap}>
                            <span className={styles.itemName}>{item.menuItem.name}</span>
                            {modText && <p className={styles.itemMods}>{modText}</p>}
                          </div>

                          <button
                            type="button"
                            className={styles.removeBtn}
                            onClick={() => removeItem(item.id)}
                            aria-label={`Eliminar ${item.menuItem.name}`}
                          >
                            <Trash2 size={15} strokeWidth={1.5} aria-hidden="true" />
                          </button>
                        </div>

                        <div className={styles.itemBottom}>
                          <div className={styles.qtyControl}>
                            <button
                              type="button"
                              className={styles.qtyBtn}
                              aria-label="Disminuir cantidad"
                              onClick={() => updateQuantity(item.id, -1)}
                            >
                              −
                            </button>
                            <span className={styles.qtyValue}>{item.quantity}</span>
                            <button
                              type="button"
                              className={styles.qtyBtn}
                              aria-label="Aumentar cantidad"
                              onClick={() => updateQuantity(item.id, 1)}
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

              <div className={styles.checkoutSection}>
                {showSegmentedToggle ? (
                  <div className={styles.segmentedBar} role="group" aria-label="Tipo de entrega">
                    <button
                      type="button"
                      aria-pressed={orderType === "DELIVERY"}
                      onClick={() => setOrderType("DELIVERY")}
                      className={`${styles.segmentBtn} ${
                        orderType === "DELIVERY" ? styles.segmentBtnActive : ""
                      }`}
                    >
                      Envío a domicilio
                    </button>
                    <button
                      type="button"
                      aria-pressed={orderType === "TAKEOUT"}
                      onClick={() => setOrderType("TAKEOUT")}
                      className={`${styles.segmentBtn} ${
                        orderType === "TAKEOUT" ? styles.segmentBtnActive : ""
                      }`}
                    >
                      Recoger en tienda
                    </button>
                  </div>
                ) : (
                  <p className={styles.singleModeNote}>
                    {showDeliveryOption ? "Envío a domicilio" : "Recoger en tienda"}
                  </p>
                )}

                <div className={styles.formFields}>
                  <div className={styles.field}>
                    <label htmlFor={`${formId}-name`} className={styles.label}>
                      Nombre de quien recibe o recoge *
                    </label>
                    <input
                      id={`${formId}-name`}
                      type="text"
                      autoComplete="name"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className={styles.input}
                    />
                  </div>

                  <div className={styles.field}>
                    <label htmlFor={`${formId}-phone`} className={styles.label}>
                      Teléfono de contacto (opcional)
                    </label>
                    <input
                      id={`${formId}-phone`}
                      type="tel"
                      autoComplete="tel"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      className={styles.input}
                    />
                  </div>

                  {orderType === "DELIVERY" && (
                    <div className={styles.field}>
                      <label htmlFor={`${formId}-address`} className={styles.label}>
                        Dirección de entrega *
                      </label>
                      <input
                        id={`${formId}-address`}
                        type="text"
                        autoComplete="street-address"
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        className={styles.input}
                      />
                    </div>
                  )}

                  <div className={styles.noteBlock}>
                    <button
                      type="button"
                      className={styles.noteToggle}
                      aria-expanded={showNotesArea}
                      onClick={() => setNotesExpanded((prev) => !prev)}
                    >
                      <span>Agregar dedicatoria o nota de entrega</span>
                      <ChevronDown
                        size={15}
                        strokeWidth={1.5}
                        aria-hidden="true"
                        className={showNotesArea ? styles.chevronOpen : styles.chevron}
                      />
                    </button>

                    {showNotesArea && (
                      <textarea
                        id={`${formId}-notes`}
                        aria-label="Dedicatoria o nota de entrega"
                        rows={2}
                        value={orderNotes}
                        onChange={(e) => setOrderNotes(e.target.value)}
                        placeholder="Mensaje para la tarjeta, horario preferido o indicaciones..."
                        className={styles.textarea}
                      />
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {cart.length > 0 && (
          <footer className={styles.footer}>
            {!isStoreOpen && (
              <p className={styles.closedNotice}>
                Tienda cerrada ahora · Coordinamos la entrega en el siguiente horario.
              </p>
            )}

            <div className={styles.subtotalRow}>
              <span className={styles.subtotalLabel}>Subtotal</span>
              <span className={styles.subtotalValue}>{formatCOP(totalAmount)}</span>
            </div>

            {orderType === "DELIVERY" && (
              <p className={styles.shippingHint}>Envío y entrega se confirman por WhatsApp</p>
            )}

            {awaitingWhatsAppConfirm ? (
              <div className={styles.confirmStack}>
                <button
                  type="button"
                  className={styles.primaryCta}
                  onClick={handleConfirmSent}
                >
                  Pedido enviado · Vaciar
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
                className={styles.primaryCta}
                disabled={!allowWhatsAppOrdering || !hasValidWhatsApp}
                onClick={handleCheckout}
              >
                <MessageCircle size={17} strokeWidth={1.5} aria-hidden="true" />
                <span>Finalizar pedido por WhatsApp</span>
              </button>
            )}
          </footer>
        )}
      </aside>
    </div>,
    document.body
  );
}
