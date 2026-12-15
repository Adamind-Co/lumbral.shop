"use client";

import React, { useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { Bike, ChevronDown, MessageSquare, ShoppingBag, Trash2, X } from "lucide-react";
import { formatCOP, getCartItemModifiersText } from "@/lib/storefront/core/whatsapp-message";
import type { LumaCartDrawerProps } from "../../contracts";
import { useCartDrawerState } from "../../shared/useCartDrawerState";
import { withStorefrontMotion } from "../../shared/ViewportMotion";
import styles from "./UrbanCartDrawer.module.css";

/**
 * CartDrawer propio de la plantilla Urban Catalog.
 * Estética minimalista de checkout directo: ítems claros, selector de entrega tipo tarjeta,
 * inputs accesibles sin fricción y nota opcional desplegable.
 */
export function UrbanCartDrawer({
  isOpen,
  motionLevel = "subtle",
  onClose,
  cart,
  setCart,
  isStoreOpen = true,
  allowTakeout = true,
  allowDelivery = true,
  allowWhatsAppOrdering = true,
  whatsappNumber = null,
}: LumaCartDrawerProps) {
  const formId = useId();
  const [showNotes, setShowNotes] = useState(false);
  const overlay = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);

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

  useGSAP(() => {
    if (!isOpen || !overlay.current || !panel.current) return;
    const backdrop = overlay.current;
    const drawer = panel.current;
    return withStorefrontMotion(motionLevel, () => {
      gsap.timeline({ defaults: { ease: "power2.out" } })
        .fromTo(backdrop, { opacity: 0 }, { opacity: 1, duration: 0.18, clearProps: "opacity" }, 0)
        .fromTo(drawer, { xPercent: 100 }, {
          xPercent: 0,
          duration: motionLevel === "expressive" ? 0.34 : 0.25,
          clearProps: "transform",
        }, 0);
    });
  }, { scope: overlay, dependencies: [isOpen, motionLevel], revertOnUpdate: true });

  if (!isOpen || typeof document === "undefined") return null;

  const totalCount = cart.reduce((acc, item) => acc + item.quantity, 0);

  return createPortal(
    <div
      ref={overlay}
      className={styles.overlay}
      data-luma-motion={motionLevel}
      role="dialog"
      aria-modal="true"
      aria-label="Tu bolsa de compras"
      onClick={onClose}
    >
      <aside ref={panel} className={styles.drawer} onClick={(e) => e.stopPropagation()}>
        <header className={styles.header}>
          <div className={styles.headerTitleWrap}>
            <h2 className={styles.title}>Tu bolsa</h2>
            <span className={styles.countTag}>{totalCount}</span>
          </div>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Cerrar carrito"
          >
            <X size={20} strokeWidth={1.75} />
          </button>
        </header>

        <div className={styles.content}>
          {cart.length === 0 ? (
            <div className={styles.emptyState}>
              <ShoppingBag size={36} strokeWidth={1.25} />
              <p>Tu bolsa está vacía</p>
              <span className={styles.emptyHint}>
                Agrega artículos del catálogo para iniciar tu pedido.
              </span>
            </div>
          ) : (
            <>
              {/* Cart Items */}
              <div className={styles.itemsList}>
                {cart.map((item) => {
                  const modText = getCartItemModifiersText(item);
                  return (
                    <div key={item.id} className={styles.itemRow}>
                      <div className={styles.itemMedia}>
                        {item.menuItem.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.menuItem.imageUrl}
                            alt={item.menuItem.name}
                            className={styles.itemImg}
                          />
                        ) : (
                          <span className={styles.itemImgFallback}>
                            {item.menuItem.name.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                      </div>

                      <div className={styles.itemInfo}>
                        <div className={styles.itemTop}>
                          <strong className={styles.itemName}>{item.menuItem.name}</strong>
                          <button
                            type="button"
                            className={styles.removeBtn}
                            aria-label={`Eliminar ${item.menuItem.name}`}
                            onClick={() => removeItem(item.id)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>

                        {modText && <p className={styles.itemMods}>{modText}</p>}

                        <div className={styles.itemBottom}>
                          <div className={styles.qtyBox}>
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

                          <span className={styles.itemSubtotal}>
                            {formatCOP(item.subtotal)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Delivery / Pickup Selector */}
              <div className={styles.sectionBlock}>
                <span className={styles.sectionHeading}>Entrega</span>
                <div className={styles.radioGroup}>
                  {(allowDelivery || allowWhatsAppOrdering) && (
                    <button
                      type="button"
                      onClick={() => setOrderType("DELIVERY")}
                      className={`${styles.radioCard} ${
                        orderType === "DELIVERY" ? styles.radioCardActive : ""
                      }`}
                    >
                      <span className={styles.radioLeft}>
                        <span
                          className={`${styles.radioDot} ${
                            orderType === "DELIVERY" ? styles.radioDotActive : ""
                          }`}
                        />
                        <span>Envío a domicilio</span>
                      </span>
                      <Bike size={16} strokeWidth={1.75} />
                    </button>
                  )}

                  {(allowTakeout || allowWhatsAppOrdering) && (
                    <button
                      type="button"
                      onClick={() => setOrderType("TAKEOUT")}
                      className={`${styles.radioCard} ${
                        orderType === "TAKEOUT" ? styles.radioCardActive : ""
                      }`}
                    >
                      <span className={styles.radioLeft}>
                        <span
                          className={`${styles.radioDot} ${
                            orderType === "TAKEOUT" ? styles.radioDotActive : ""
                          }`}
                        />
                        <span>Recoger en tienda</span>
                      </span>
                      <ShoppingBag size={16} strokeWidth={1.75} />
                    </button>
                  )}
                </div>
              </div>

              {/* Minimal Checkout Form */}
              <div className={styles.sectionBlock}>
                <span className={styles.sectionHeading}>Tus datos</span>
                <div className={styles.formStack}>
                  <div className={styles.fieldGroup}>
                    <label htmlFor={`${formId}-name`} className={styles.fieldLabel}>
                      Nombre completo
                    </label>
                    <input
                      id={`${formId}-name`}
                      type="text"
                      autoComplete="name"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Ej: Laura Gómez"
                      className={styles.input}
                    />
                  </div>

                  <div className={styles.fieldGroup}>
                    <label htmlFor={`${formId}-phone`} className={styles.fieldLabel}>
                      Teléfono <span className={styles.optionalTag}>(opcional)</span>
                    </label>
                    <input
                      id={`${formId}-phone`}
                      type="tel"
                      autoComplete="tel"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="300 123 4567"
                      className={styles.input}
                    />
                  </div>

                  {orderType === "DELIVERY" && (
                    <div className={styles.fieldGroup}>
                      <label htmlFor={`${formId}-address`} className={styles.fieldLabel}>
                        Dirección de entrega
                      </label>
                      <input
                        id={`${formId}-address`}
                        type="text"
                        autoComplete="street-address"
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        placeholder="Dirección, apto o punto de referencia"
                        className={styles.input}
                      />
                    </div>
                  )}

                  <div className={styles.notesWrap}>
                    <button
                      type="button"
                      className={styles.notesToggle}
                      aria-expanded={showNotes}
                      onClick={() => setShowNotes((prev) => !prev)}
                    >
                      <span>Agregar nota al pedido</span>
                      <ChevronDown
                        size={15}
                        className={showNotes ? styles.chevronOpen : styles.chevron}
                      />
                    </button>

                    {showNotes && (
                      <textarea
                        id={`${formId}-notes`}
                        aria-label="Notas del pedido"
                        value={orderNotes}
                        onChange={(e) => setOrderNotes(e.target.value)}
                        placeholder="Indicaciones de entrega, color o detalle..."
                        rows={2}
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
              <div className={styles.closedNotice}>
                Tienda cerrada ahora · Tu pedido quedará registrado para el próximo horario.
              </div>
            )}

            <div className={styles.totalRow}>
              <span className={styles.totalLabel}>Subtotal</span>
              <span className={styles.totalValue}>{formatCOP(totalAmount)}</span>
            </div>

            {awaitingWhatsAppConfirm ? (
              <div className={styles.confirmBox}>
                <button
                  type="button"
                  className={styles.confirmPrimaryBtn}
                  onClick={handleConfirmSent}
                >
                  Pedido enviado · Vaciar bolsa
                </button>
                <button
                  type="button"
                  className={styles.confirmSecondaryBtn}
                  onClick={() => setAwaitingWhatsAppConfirm(false)}
                >
                  Seguir editando
                </button>
              </div>
            ) : (
              <button
                type="button"
                className={styles.checkoutBtn}
                disabled={!allowWhatsAppOrdering || !hasValidWhatsApp}
                onClick={handleCheckout}
              >
                <MessageSquare size={17} />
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
