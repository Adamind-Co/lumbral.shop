"use client";

import React from "react";
import { X, ShoppingBag, Bike, MessageSquare } from "lucide-react";
import styles from "./CartDrawer.module.css";
import type { LumaCartDrawerProps } from "@/luma_templates/contracts";
import { useCartDrawerState } from "@/luma_templates/shared/useCartDrawerState";
import {
  formatCOP,
  getCartItemModifiersText,
} from "@/lib/storefront/core/whatsapp-message";

export function CartDrawer({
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

  if (!isOpen) return null;

  const showDeliveryOption = Boolean(allowDelivery);
  const showTakeoutOption = Boolean(allowTakeout) || !showDeliveryOption;

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.drawer} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <h2 className={styles.title}>Tu Pedido</h2>
          <button className={styles.closeBtn} onClick={onClose} aria-label="Cerrar carrito">
            <X size={20} />
          </button>
        </div>

        <div className={styles.content}>
          {cart.length === 0 ? (
            <div className={styles.emptyState}>
              <ShoppingBag size={48} color="#cbd5e1" />
              <p>Tu carrito está vacío</p>
            </div>
          ) : (
            <>
              <div style={{ marginBottom: 16 }}>
                <label style={{ fontSize: "0.75rem", fontWeight: 700, color: "#64748B" }}>
                  ¿CÓMO DESEAS RECIBIR TU PEDIDO?
                </label>
                <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
                  {showTakeoutOption && (
                    <button
                      type="button"
                      onClick={() => setOrderType("TAKEOUT")}
                      style={{
                        flex: 1,
                        padding: "9px 6px",
                        fontSize: "0.825rem",
                        fontWeight: 700,
                        borderRadius: 8,
                        border: orderType === "TAKEOUT" ? `2px solid ${brandColor || "#0066FF"}` : "1px solid #CBD5E1",
                        background: orderType === "TAKEOUT" ? "#EFF6FF" : "#FFFFFF",
                        color: orderType === "TAKEOUT" ? brandColor || "#0066FF" : "#475569",
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 6,
                      }}
                    >
                      <ShoppingBag size={15} /> Para Recoger
                    </button>
                  )}
                  {showDeliveryOption && (
                    <button
                      type="button"
                      onClick={() => setOrderType("DELIVERY")}
                      style={{
                        flex: 1,
                        padding: "9px 6px",
                        fontSize: "0.825rem",
                        fontWeight: 700,
                        borderRadius: 8,
                        border: orderType === "DELIVERY" ? `2px solid ${brandColor || "#0066FF"}` : "1px solid #CBD5E1",
                        background: orderType === "DELIVERY" ? "#EFF6FF" : "#FFFFFF",
                        color: orderType === "DELIVERY" ? brandColor || "#0066FF" : "#475569",
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 6,
                      }}
                    >
                      <Bike size={15} /> Domicilio
                    </button>
                  )}
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                  marginBottom: 16,
                  background: "#F8FAFC",
                  padding: 14,
                  borderRadius: 8,
                  border: "1px solid #E2E8F0",
                }}
              >
                <div>
                  <label style={{ fontSize: "0.775rem", fontWeight: 700, color: "#334155" }}>
                    Nombre completo *
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. Juan Pérez"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "7px 10px",
                      fontSize: "0.85rem",
                      borderRadius: 6,
                      border: "1px solid #CBD5E1",
                      marginTop: 3,
                      boxSizing: "border-box",
                    }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: "0.775rem", fontWeight: 700, color: "#334155" }}>
                    Teléfono móvil de contacto
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. 3001234567"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "7px 10px",
                      fontSize: "0.85rem",
                      borderRadius: 6,
                      border: "1px solid #CBD5E1",
                      marginTop: 3,
                      boxSizing: "border-box",
                    }}
                  />
                </div>

                {orderType === "DELIVERY" && (
                  <div>
                    <label style={{ fontSize: "0.775rem", fontWeight: 700, color: "#334155" }}>
                      Dirección exacta de entrega *
                    </label>
                    <input
                      type="text"
                      placeholder="Ej. Calle 10 # 4-20 Apt 301"
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "7px 10px",
                        fontSize: "0.85rem",
                        borderRadius: 6,
                        border: "1px solid #CBD5E1",
                        marginTop: 3,
                        boxSizing: "border-box",
                      }}
                    />
                  </div>
                )}

                <div>
                  <label style={{ fontSize: "0.75rem", fontWeight: 600, color: "#64748B" }}>
                    Notas para el pedido (opcional)
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. Dejar en portería"
                    value={orderNotes}
                    onChange={(e) => setOrderNotes(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "6px 10px",
                      fontSize: "0.8rem",
                      borderRadius: 6,
                      border: "1px solid #E2E8F0",
                      marginTop: 2,
                      boxSizing: "border-box",
                    }}
                  />
                </div>
              </div>

              {cart.map((item) => (
                <div key={item.id} className={styles.cartItem}>
                  <div className={styles.itemHeader}>
                    <h4 className={styles.itemName}>{item.menuItem.name}</h4>
                    <span className={styles.itemPrice}>{formatCOP(item.subtotal)}</span>
                  </div>

                  {getCartItemModifiersText(item) && (
                    <p className={styles.modifiersList}>{getCartItemModifiersText(item)}</p>
                  )}

                  <div className={styles.itemFooter}>
                    <div className={styles.qtyControls}>
                      <button
                        type="button"
                        className={styles.qtyBtn}
                        onClick={() => updateQuantity(item.id, -1)}
                      >
                        −
                      </button>
                      <span className={styles.qtyValue}>{item.quantity}</span>
                      <button
                        type="button"
                        className={styles.qtyBtn}
                        onClick={() => updateQuantity(item.id, 1)}
                      >
                        +
                      </button>
                    </div>
                    <button
                      type="button"
                      className={styles.removeBtn}
                      onClick={() => removeItem(item.id)}
                    >
                      Eliminar
                    </button>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>

        {cart.length > 0 && (
          <div className={styles.footer}>
            <div className={styles.totalRow}>
              <span>Total a pagar</span>
              <span>{formatCOP(totalAmount)}</span>
            </div>

            {!isStoreOpen ? (
              <div
                style={{
                  padding: "12px",
                  backgroundColor: "#FEE2E2",
                  color: "#991B1B",
                  borderRadius: "8px",
                  textAlign: "center",
                  fontSize: "14px",
                  fontWeight: 500,
                  marginTop: "8px",
                }}
              >
                El negocio está cerrado en este momento.
              </div>
            ) : !hasValidWhatsApp ? (
              <div
                style={{
                  padding: "12px",
                  backgroundColor: "#FEF3C7",
                  color: "#92400E",
                  borderRadius: "8px",
                  textAlign: "center",
                  fontSize: "13px",
                  fontWeight: 600,
                  marginTop: "8px",
                }}
              >
                Esta tienda aún no ha configurado su número de WhatsApp para recibir pedidos.
              </div>
            ) : awaitingWhatsAppConfirm ? (
              <div
                style={{
                  padding: "12px",
                  backgroundColor: "#F0FDF4",
                  border: "1px solid #BBF7D0",
                  borderRadius: "10px",
                  marginTop: "8px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                }}
              >
                <p style={{ margin: 0, fontSize: "13px", fontWeight: 600, color: "#166534", textAlign: "center" }}>
                  ¿Ya enviaste tu pedido por WhatsApp?
                </p>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    type="button"
                    onClick={handleConfirmSent}
                    style={{
                      flex: 1,
                      padding: "9px 10px",
                      borderRadius: "8px",
                      backgroundColor: "#16A34A",
                      color: "#FFFFFF",
                      fontWeight: 700,
                      fontSize: "13px",
                      border: "none",
                      cursor: "pointer",
                    }}
                  >
                    Sí, vaciar carrito
                  </button>
                  <button
                    type="button"
                    onClick={() => setAwaitingWhatsAppConfirm(false)}
                    style={{
                      flex: 1,
                      padding: "9px 10px",
                      borderRadius: "8px",
                      backgroundColor: "#FFFFFF",
                      color: "#334155",
                      fontWeight: 600,
                      fontSize: "13px",
                      border: "1px solid #CBD5E1",
                      cursor: "pointer",
                    }}
                  >
                    Reintentar
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className={styles.checkoutBtn}
                onClick={handleCheckout}
                style={{
                  backgroundColor: brandColor || "#0066FF",
                  color: buttonTextColor || "#FFFFFF",
                  cursor: "pointer",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                  <MessageSquare size={18} /> Enviar Pedido a WhatsApp
                </div>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
