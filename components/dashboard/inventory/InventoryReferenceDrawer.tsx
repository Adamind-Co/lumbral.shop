"use client";

import React, { useEffect, useState } from "react";
import { ArrowLeftRight, Minus, Package, Plus, ShieldCheck, X } from "lucide-react";
import {
  MOVEMENT_TYPE_LABELS,
  REASON_CODE_LABELS,
  type StockBalanceDTO,
  type StockMovementDTO,
  type StorageLocationDTO,
} from "@/lib/modules/inventory/domain/inventory.types";
import type { MasterProductDTO } from "@/lib/modules/products/domain/product.types";
import styles from "./InventoryReferenceDrawer.module.css";

interface InventoryReferenceDrawerProps {
  open: boolean;
  hasModalAbove: boolean;
  onClose: () => void;
  product: MasterProductDTO | null;
  balances: StockBalanceDTO[];
  movements: StockMovementDTO[];
  locations: StorageLocationDTO[];
  referenceNowMs: number;
  isSavingConfig: boolean;
  onSaveProductConfig: (
    productId: string,
    config: { trackInventory: boolean; trackLots: boolean; minStockAlert: number | null }
  ) => void;
  onStartMovement: (params: {
    mode: "IN" | "OUT" | "TRANSFER";
    variantId: string;
    locationId?: string;
    lotId?: string;
  }) => void;
}

function formatCOP(amount: number): string {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

export function InventoryReferenceDrawer({
  open,
  hasModalAbove,
  onClose,
  product,
  balances,
  movements,
  locations,
  referenceNowMs,
  isSavingConfig,
  onSaveProductConfig,
  onStartMovement,
}: InventoryReferenceDrawerProps) {
  const [showRules, setShowRules] = useState(false);
  const [minStockDraft, setMinStockDraft] = useState<string>("");

  useEffect(() => {
    if (!product) return;
    setMinStockDraft(product.minStockAlert !== null ? String(product.minStockAlert) : "");
  }, [product]);

  useEffect(() => {
    if (!open || hasModalAbove) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, hasModalAbove, onClose]);

  if (!open || !product) return null;

  const activeVariants = product.variants.filter((v) => v.isActive);
  const variantById = new Map(activeVariants.map((v) => [v.id, v]));
  const locationById = new Map(locations.map((l) => [l.id, l]));

  const productBalances = balances.filter(
    (b) => variantById.has(b.variantId) && (b.qtyOnHand !== 0 || b.qtyReserved !== 0)
  );
  const productMovements = movements
    .filter((m) => variantById.has(m.variantId))
    .slice(0, 12);

  const totalAvailable =
    Math.round(productBalances.reduce((acc, b) => acc + b.qtyAvailable, 0) * 100) / 100;
  const totalValue = productBalances.reduce((acc, b) => acc + b.qtyOnHand * b.avgUnitCost, 0);
  const uniqueLocationsCount = new Set(productBalances.map((b) => b.locationId)).size;
  const lotsCount = productBalances.filter((b) => Boolean(b.lotId)).length;
  const defaultVariantId = activeVariants[0]?.id ?? "";

  const isLowStock =
    product.trackInventory &&
    product.minStockAlert !== null &&
    totalAvailable > 0 &&
    totalAvailable <= product.minStockAlert;

  return (
    <div className={styles.backdrop} onClick={onClose}>
      <aside
        className={styles.drawer}
        role="dialog"
        aria-modal="true"
        aria-label={`Detalle de inventario: ${product.name}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.header}>
          <div className={styles.headerIdentity}>
            {product.imageUrl ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={product.imageUrl} alt={product.name} className={styles.thumb} />
              </>
            ) : (
              <div className={styles.thumbPlaceholder}>
                <Package size={20} />
              </div>
            )}
            <div style={{ minWidth: 0 }}>
              <h2 className={styles.title}>{product.name}</h2>
              <div className={styles.subtitleMeta}>
                <span>{product.internalCode}</span>
                {product.barcode && <span>· EAN {product.barcode}</span>}
                {!product.trackInventory ? (
                  <span className={`${styles.pill} ${styles.pillNeutral}`}>Sin control</span>
                ) : totalAvailable <= 0 ? (
                  <span className={`${styles.pill} ${styles.pillRed}`}>Agotado</span>
                ) : isLowStock ? (
                  <span className={`${styles.pill} ${styles.pillAmber}`}>Stock bajo</span>
                ) : (
                  <span className={`${styles.pill} ${styles.pillGreen}`}>Disponible</span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Cerrar detalle"
          >
            <X size={18} />
          </button>
        </div>

        <div className={styles.body}>
          <div className={styles.summaryGrid}>
            <div className={styles.summaryCard}>
              <span className={styles.summaryLabel}>Disponible total</span>
              <span className={styles.summaryValue}>
                {totalAvailable} {product.unitOfMeasure}
              </span>
            </div>
            <div className={styles.summaryCard}>
              <span className={styles.summaryLabel}>Valor en bodega</span>
              <span className={styles.summaryValue}>{formatCOP(totalValue)}</span>
            </div>
            <div className={styles.summaryCard}>
              <span className={styles.summaryLabel}>Ubicaciones / Lotes</span>
              <span className={styles.summaryValue}>
                {uniqueLocationsCount} · {lotsCount} {lotsCount === 1 ? "lote" : "lotes"}
              </span>
            </div>
          </div>

          {/* Desglose por ubicación y lote */}
          <div className={styles.section}>
            <div className={styles.sectionHeaderRow}>
              <h3 className={styles.sectionTitle}>Desglose por ubicación y lote</h3>
            </div>

            <div className={styles.tableBox}>
              {productBalances.length === 0 ? (
                <div className={styles.emptyInline}>
                  Esta referencia no tiene existencias en esta bodega todavía. Usa{" "}
                  <strong>Registrar entrada</strong> para cargar unidades.
                </div>
              ) : (
                <table className={styles.table}>
                  <thead>
                    <tr>
                      {activeVariants.length > 1 && <th>Presentación</th>}
                      <th>Ubicación</th>
                      <th>Lote y vencimiento</th>
                      <th>Disp.</th>
                      <th>Costo prom.</th>
                      <th style={{ textAlign: "right" }}>Operar</th>
                    </tr>
                  </thead>
                  <tbody>
                    {productBalances.map((b) => {
                      const variant = variantById.get(b.variantId);
                      const loc = locationById.get(b.locationId);
                      const expText = b.lot?.expiresAt ? b.lot.expiresAt.slice(0, 10) : null;
                      const daysLeft = b.lot?.expiresAt
                        ? Math.ceil(
                            (new Date(b.lot.expiresAt).getTime() - referenceNowMs) /
                              (1000 * 60 * 60 * 24)
                          )
                        : null;
                      const isExpired = daysLeft !== null && daysLeft < 0;

                      return (
                        <tr key={b.id}>
                          {activeVariants.length > 1 && (
                            <td>
                              <div style={{ fontWeight: 600 }}>{variant?.title ?? "Estándar"}</div>
                              <div className={styles.mono} style={{ color: "#64748b" }}>
                                {variant?.sku ?? ""}
                              </div>
                            </td>
                          )}
                          <td>
                            <span className={`${styles.pill} ${styles.pillBlue} ${styles.mono}`}>
                              {loc?.code ?? "GENERAL"}
                            </span>
                          </td>
                          <td>
                            {b.lot ? (
                              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                                <span className={styles.mono} style={{ fontWeight: 600 }}>
                                  {b.lot.lotNumber}
                                </span>
                                {expText && (
                                  <span
                                    className={`${styles.pill} ${
                                      isExpired
                                        ? styles.pillRed
                                        : daysLeft !== null && daysLeft <= 30
                                        ? styles.pillAmber
                                        : styles.pillNeutral
                                    }`}
                                    style={{ width: "fit-content" }}
                                  >
                                    {isExpired
                                      ? `Vencido (${expText})`
                                      : `Vence ${expText}`}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span style={{ color: "#94a3b8" }}>Sin lote</span>
                            )}
                          </td>
                          <td style={{ fontWeight: 700 }}>{b.qtyAvailable}</td>
                          <td>{formatCOP(b.avgUnitCost)}</td>
                          <td style={{ textAlign: "right" }}>
                            <div className={styles.miniActionRow}>
                              <button
                                type="button"
                                className={styles.miniBtn}
                                onClick={() =>
                                  onStartMovement({
                                    mode: "OUT",
                                    variantId: b.variantId,
                                    locationId: b.locationId,
                                    lotId: b.lotId ?? undefined,
                                  })
                                }
                              >
                                <Minus size={12} /> Salida
                              </button>
                              {locations.length > 1 && (
                                <button
                                  type="button"
                                  className={styles.miniBtn}
                                  onClick={() =>
                                    onStartMovement({
                                      mode: "TRANSFER",
                                      variantId: b.variantId,
                                      locationId: b.locationId,
                                      lotId: b.lotId ?? undefined,
                                    })
                                  }
                                >
                                  <ArrowLeftRight size={12} /> Mover
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* Historial de esta referencia */}
          <div className={styles.section}>
            <h3 className={styles.sectionTitle}>Últimos movimientos de esta referencia</h3>
            <div className={styles.tableBox}>
              {productMovements.length === 0 ? (
                <div className={styles.emptyInline}>
                  Aún no hay movimientos registrados para este producto.
                </div>
              ) : (
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Fecha</th>
                      <th>Movimiento</th>
                      <th>Cant.</th>
                      <th>Saldo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {productMovements.map((m) => {
                      const isPositive = m.quantityDelta >= 0;
                      return (
                        <tr key={m.id}>
                          <td style={{ fontSize: "0.76rem", color: "#475569" }}>
                            {new Date(m.createdAt).toLocaleString("es-CO", {
                              dateStyle: "short",
                              timeStyle: "short",
                            })}
                          </td>
                          <td>
                            <span
                              className={`${styles.pill} ${
                                isPositive ? styles.pillGreen : styles.pillRed
                              }`}
                            >
                              {MOVEMENT_TYPE_LABELS[m.movementType] ?? m.movementType}
                            </span>
                            <div style={{ fontSize: "0.74rem", color: "#475569", marginTop: 2 }}>
                              {REASON_CODE_LABELS[m.reasonCode] ?? m.reasonCode}
                              {m.lotNumber ? ` · Lote ${m.lotNumber}` : ""}
                            </div>
                          </td>
                          <td
                            style={{
                              fontWeight: 700,
                              color: isPositive ? "#166534" : "#991b1b",
                            }}
                          >
                            {isPositive ? `+${m.quantityDelta}` : m.quantityDelta}
                          </td>
                          <td style={{ fontWeight: 600 }}>{m.balanceAfter}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* Reglas de control del producto */}
          <div className={styles.section}>
            <div className={styles.sectionHeaderRow}>
              <h3 className={styles.sectionTitle}>Reglas de control de este producto</h3>
              <button
                type="button"
                className={styles.miniBtn}
                onClick={() => setShowRules((prev) => !prev)}
              >
                <ShieldCheck size={13} />
                {showRules ? "Ocultar" : "Ajustar reglas"}
              </button>
            </div>

            {showRules && (
              <div className={styles.rulesCard}>
                <label className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>Controlar existencias</div>
                    <div className={styles.toggleDesc}>
                      Habilita alertas de stock bajo y seguimiento por bodega.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={product.trackInventory}
                    disabled={isSavingConfig || product.productType === "SERVICE"}
                    onChange={(e) => {
                      const nextTrack = e.target.checked;
                      onSaveProductConfig(product.id, {
                        trackInventory: nextTrack,
                        trackLots: nextTrack ? product.trackLots : false,
                        minStockAlert: product.minStockAlert,
                      });
                    }}
                  />
                </label>

                {product.trackInventory && product.productType !== "SERVICE" && (
                  <>
                    <label className={styles.toggleRow}>
                      <div>
                        <div className={styles.toggleLabel}>Controlar lotes y vencimientos</div>
                        <div className={styles.toggleDesc}>
                          Exige número de lote al recibir mercancía y alerta antes de vencer.
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={product.trackLots}
                        disabled={isSavingConfig}
                        onChange={(e) =>
                          onSaveProductConfig(product.id, {
                            trackInventory: true,
                            trackLots: e.target.checked,
                            minStockAlert: product.minStockAlert,
                          })
                        }
                      />
                    </label>

                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 10,
                        flexWrap: "wrap",
                      }}
                    >
                      <div>
                        <div className={styles.toggleLabel}>Stock mínimo personalizado</div>
                        <div className={styles.toggleDesc}>
                          Deja vacío para usar el mínimo global configurado.
                        </div>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          placeholder="Global"
                          className={styles.inputSmall}
                          value={minStockDraft}
                          onChange={(e) => setMinStockDraft(e.target.value)}
                        />
                        <button
                          type="button"
                          className={styles.miniBtn}
                          disabled={isSavingConfig}
                          onClick={() => {
                            const parsed = minStockDraft.trim() === "" ? null : Number(minStockDraft);
                            onSaveProductConfig(product.id, {
                              trackInventory: product.trackInventory,
                              trackLots: product.trackLots,
                              minStockAlert:
                                parsed !== null && Number.isFinite(parsed) && parsed >= 0
                                  ? parsed
                                  : null,
                            });
                          }}
                        >
                          Aplicar
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        <div className={styles.footer}>
          {locations.length > 1 && totalAvailable > 0 && defaultVariantId && (
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() =>
                onStartMovement({
                  mode: "TRANSFER",
                  variantId: defaultVariantId,
                  locationId: productBalances[0]?.locationId,
                })
              }
            >
              <ArrowLeftRight size={15} />
              Trasladar
            </button>
          )}
          <button
            type="button"
            className={styles.secondaryBtn}
            disabled={!defaultVariantId || totalAvailable <= 0}
            onClick={() =>
              onStartMovement({
                mode: "OUT",
                variantId: defaultVariantId,
                locationId: productBalances[0]?.locationId,
                lotId: productBalances[0]?.lotId ?? undefined,
              })
            }
          >
            <Minus size={15} />
            Registrar salida
          </button>
          <button
            type="button"
            className={styles.primaryBtn}
            disabled={!defaultVariantId}
            onClick={() =>
              onStartMovement({
                mode: "IN",
                variantId: defaultVariantId,
                locationId: productBalances[0]?.locationId,
              })
            }
          >
            <Plus size={15} />
            Registrar entrada
          </button>
        </div>
      </aside>
    </div>
  );
}
