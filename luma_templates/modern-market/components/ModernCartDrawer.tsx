"use client";

import React, { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, MessageCircle, ShoppingBag, Trash2, X } from "lucide-react";
import { formatCOP, getCartItemModifiersText } from "@/lib/storefront/core/whatsapp-message";
import type { LumaCartDrawerProps } from "../../contracts";
import { useCartDrawerState } from "../../shared/useCartDrawerState";
import { modernMarketCssVars } from "../utils/config";
import styles from "./ModernCartDrawer.module.css";

export function ModernCartDrawer({
  isOpen,
  onClose,
  cart,
  setCart,
  brandColor = "#18181B",
  buttonTextColor = "#FFFFFF",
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

  const cssVars = modernMarketCssVars(brandColor, buttonTextColor);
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
      aria-label="Bolsa de compras"
      onClick={onClose}
    >
      <aside className={styles.drawer} onClick={(e) => e.stopPropagation()}>
        <header className={styles.header}>
          <div className={styles.headerTitleGroup}>
            <h2 className={styles.title}>Bolsa de compras</h2>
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
              <p className={styles.emptyTitle}>Tu bolsa está vacía</p>
              <p className={styles.emptyDesc}>
                Agrega productos del catálogo para iniciar tu pedido.
              </p>
              <button type="button" className={styles.emptyBtn} onClick={onClose}>
                Seguir comprando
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
                {showSegmentedToggle && (
                  <div className={styles.segmented} role="tablist" aria-label="Tipo de entrega">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={orderType === "DELIVERY"}
                      className={`${styles.segmentBtn} ${
                        orderType === "DELIVERY" ? styles.segmentBtnActive : ""
                      }`}
                      onClick={() => setOrderType("DELIVERY")}
                    >
                      Envío a domicilio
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
                    placeholder="Ej. Andrés Martínez"
                  />
                </div>

                <div className={styles.field}>
                  <label htmlFor={`${formId}-phone`} className={styles.label}>
                    Teléfono / WhatsApp
                  </label>
                  <input
                    id={`${formId}-phone`}
                    type="tel"
                    className={styles.input}
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="Ej. 300 000 0000"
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
                      placeholder="Ciudad, barrio, dirección y referencias"
                    />
                  </div>
                )}

                <button
                  type="button"
                  className={styles.notesToggle}
                  onClick={() => setNotesExpanded((v) => !v)}
                  aria-expanded={showNotesArea}
                >
                  <span>Agregar nota al pedido</span>
                  <ChevronDown size={16} strokeWidth={1.5} aria-hidden="true" />
                </button>

                {showNotesArea && (
                  <textarea
                    className={styles.textarea}
                    value={orderNotes}
                    onChange={(e) => setOrderNotes(e.target.value)}
                    placeholder="Instrucciones de entrega, regalo o método de pago preferido..."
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
                Tienda fuera de horario. Puedes enviar tu pedido para el siguiente turno.
              </div>
            )}

            <div className={styles.summaryRow}>
              <span className={styles.summaryLabel}>Total estimado</span>
              <span className={styles.summaryTotal}>{formatCOP(totalAmount)}</span>
            </div>

            {awaitingWhatsAppConfirm ? (
              <div className={styles.confirmBox}>
                <p className={styles.confirmText}>
                  ¿Ya enviaste tu pedido en WhatsApp? Confirma para vaciar la bolsa.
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
                <span>Finalizar por WhatsApp</span>
              </button>
            )}
          </footer>
        )}
      </aside>
    </div>,
    document.body
  );
}
