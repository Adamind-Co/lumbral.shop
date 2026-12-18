"use client";

import React, { useEffect, useMemo, useState, useTransition } from "react";
import { X } from "lucide-react";
import { toast } from "sonner";
import { recordMovementAction, recordTransferAction } from "@/app/actions/inventory";
import {
  REASON_CODE_LABELS,
  type MovementType,
  type ReasonCode,
  type StockBalanceDTO,
  type StorageLocationDTO,
  type WarehouseDTO,
} from "@/lib/modules/inventory/domain/inventory.types";
import type { MasterProductDTO } from "@/lib/modules/products/domain/product.types";
import modalStyles from "@/components/dashboard/products/ProductMasterModal.module.css";

interface InventoryMovementModalProps {
  open: boolean;
  mode: "IN" | "OUT" | "TRANSFER";
  onClose: () => void;
  products: MasterProductDTO[];
  warehouses: WarehouseDTO[];
  selectedWarehouseId: string;
  locations: StorageLocationDTO[];
  balances: StockBalanceDTO[];
  presetVariantId?: string;
  presetLocationId?: string;
  presetLotId?: string;
  onSuccess: () => Promise<void>;
}

const IN_REASONS: ReasonCode[] = ["PURCHASE", "INITIAL_LOAD", "CUSTOMER_RETURN", "MANUAL_ADJUSTMENT"];
const OUT_REASONS: ReasonCode[] = ["SALE", "DAMAGE", "SHRINKAGE", "SUPPLIER_RETURN", "MANUAL_ADJUSTMENT"];

export function InventoryMovementModal({
  open,
  mode,
  onClose,
  products,
  warehouses,
  selectedWarehouseId,
  locations,
  balances,
  presetVariantId,
  presetLocationId,
  presetLotId,
  onSuccess,
}: InventoryMovementModalProps) {
  const [isPending, startTransition] = useTransition();
  const [variantId, setVariantId] = useState("");
  const [warehouseId, setWarehouseId] = useState(selectedWarehouseId);
  const [locationId, setLocationId] = useState("");
  const [toLocationId, setToLocationId] = useState("");
  const [showLocationPicker, setShowLocationPicker] = useState(false);

  const [reasonCode, setReasonCode] = useState<ReasonCode>(mode === "IN" ? "PURCHASE" : "SALE");
  const [quantity, setQuantity] = useState("1");
  const [unitCost, setUnitCost] = useState("0");
  const [note, setNote] = useState("");

  // Lots
  const [lotId, setLotId] = useState("");
  const [addLotOptional, setAddLotOptional] = useState(false);
  const [lotNumber, setLotNumber] = useState("");
  const [expiresAt, setExpiresAt] = useState("");

  const variantChoices = useMemo(() => {
    const out: Array<{
      variantId: string;
      product: MasterProductDTO;
      label: string;
      unitCost: number;
    }> = [];
    for (const p of products) {
      for (const v of p.variants.filter((vr) => vr.isActive)) {
        out.push({
          variantId: v.id,
          product: p,
          label:
            p.variants.filter((vr) => vr.isActive).length > 1
              ? `${p.name} — ${v.title} (${v.sku})`
              : `${p.name} (${p.internalCode})`,
          unitCost: v.unitCost ?? p.unitCost,
        });
      }
    }
    return out;
  }, [products]);

  const selectedChoice = useMemo(
    () => variantChoices.find((v) => v.variantId === variantId) ?? variantChoices[0] ?? null,
    [variantChoices, variantId]
  );

  const availableLotsForSelection = useMemo(
    () =>
      balances.filter(
        (b) =>
          b.variantId === variantId &&
          b.locationId === locationId &&
          b.qtyOnHand > 0 &&
          b.lot
      ),
    [balances, variantId, locationId]
  );

  useEffect(() => {
    if (!open) return;
    const initialVariant = presetVariantId || variantChoices[0]?.variantId || "";
    const choice = variantChoices.find((v) => v.variantId === initialVariant);

    setVariantId(initialVariant);
    setWarehouseId(selectedWarehouseId || warehouses[0]?.id || "");
    setLocationId(presetLocationId || locations[0]?.id || "");
    setToLocationId(locations[1]?.id || locations[0]?.id || "");
    setShowLocationPicker(locations.length > 1 || Boolean(presetLocationId));
    setReasonCode(mode === "IN" ? "PURCHASE" : "SALE");
    setQuantity("1");
    setUnitCost(String(choice?.unitCost ?? 0));
    setNote("");
    setLotId(presetLotId || "");
    setAddLotOptional(false);
    setLotNumber("");
    setExpiresAt("");
  }, [
    open,
    mode,
    presetVariantId,
    presetLocationId,
    presetLotId,
    selectedWarehouseId,
    warehouses,
    locations,
    variantChoices,
  ]);

  const currentLocationBalance = useMemo(() => {
    const matching = balances.filter(
      (b) =>
        b.variantId === variantId &&
        b.locationId === locationId &&
        (mode === "OUT" && lotId ? b.lotId === lotId : true)
    );
    return Math.round(matching.reduce((acc, b) => acc + b.qtyAvailable, 0) * 10000) / 10000;
  }, [balances, variantId, locationId, mode, lotId]);

  const parsedQty = Number(quantity);
  const validQty = Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 0;
  const projectedLocationStock =
    mode === "IN"
      ? Math.round((currentLocationBalance + validQty) * 10000) / 10000
      : mode === "OUT"
      ? Math.round((currentLocationBalance - validQty) * 10000) / 10000
      : Math.round((currentLocationBalance - validQty) * 10000) / 10000;

  const destinationLocationBalance = useMemo(() => {
    if (mode !== "TRANSFER") return 0;
    const matching = balances.filter(
      (b) => b.variantId === variantId && b.locationId === toLocationId
    );
    return Math.round(matching.reduce((acc, b) => acc + b.qtyAvailable, 0) * 10000) / 10000;
  }, [balances, variantId, toLocationId, mode]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isPending) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, isPending, onClose]);

  if (!open) return null;

  const needsLotOnInbound = Boolean(selectedChoice?.product.trackLots);
  const showLotInboundFields = mode === "IN" && (needsLotOnInbound || addLotOptional);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const qtyNum = Number(quantity);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      toast.error("Ingresa una cantidad mayor a cero.");
      return;
    }

    if (mode === "TRANSFER") {
      startTransition(async () => {
        const res = await recordTransferAction({
          variantId,
          fromWarehouseId: warehouseId,
          fromLocationId: locationId,
          toWarehouseId: warehouseId,
          toLocationId,
          quantity: qtyNum,
          lotId: lotId || null,
          note: note.trim() || null,
        });
        if (!res.success) {
          toast.error(res.message);
          return;
        }
        toast.success(res.message);
        await onSuccess();
        onClose();
      });
      return;
    }

    if (mode === "IN" && needsLotOnInbound && !lotNumber.trim()) {
      toast.error("Este producto controla lotes: escribe el número de lote.");
      return;
    }

    const movementType: MovementType = mode === "IN" ? "INBOUND" : "OUTBOUND";

    startTransition(async () => {
      const res = await recordMovementAction({
        movementType,
        reasonCode,
        warehouseId,
        locationId,
        variantId,
        quantity: qtyNum,
        unitCost: mode === "IN" ? Number(unitCost) || 0 : undefined,
        lotId: mode === "OUT" ? lotId || null : null,
        lot:
          mode === "IN" && lotNumber.trim()
            ? {
                lotNumber: lotNumber.trim(),
                expiresAt: expiresAt || null,
              }
            : null,
        note: note.trim() || null,
      });

      if (!res.success) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      await onSuccess();
      onClose();
    });
  };

  const title =
    mode === "IN"
      ? "Registrar entrada de mercancía"
      : mode === "OUT"
      ? "Registrar salida de mercancía"
      : "Mover producto de ubicación";

  const subtitle =
    mode === "IN"
      ? "Suma nuevas unidades que llegaron a tu negocio."
      : mode === "OUT"
      ? "Descuenta unidades vendidas, dañadas o vencidas."
      : "Cambia unidades de una ubicación a otra dentro de tu bodega.";

  return (
    <div className={modalStyles.backdrop}>
      <div
        className={`${modalStyles.modal} ${modalStyles.modalCompact}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className={modalStyles.header}>
          <div>
            <h2 className={modalStyles.title}>{title}</h2>
            <p className={modalStyles.subtitle}>{subtitle}</p>
          </div>
          <button type="button" className={modalStyles.closeBtn} onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className={modalStyles.body}>
            <div className={modalStyles.field}>
              <label className={modalStyles.label} htmlFor="mov-prod">
                Producto
              </label>
              <select
                id="mov-prod"
                className={modalStyles.select}
                value={variantId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setVariantId(nextId);
                  setLotId("");
                  const found = variantChoices.find((v) => v.variantId === nextId);
                  if (found) setUnitCost(String(found.unitCost));
                }}
              >
                {variantChoices.map((v) => (
                  <option key={v.variantId} value={v.variantId}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            {mode !== "TRANSFER" && (
              <div className={modalStyles.field}>
                <label className={modalStyles.label} htmlFor="mov-reason">
                  Motivo
                </label>
                <select
                  id="mov-reason"
                  className={modalStyles.select}
                  value={reasonCode}
                  onChange={(e) => setReasonCode(e.target.value as ReasonCode)}
                >
                  {(mode === "IN" ? IN_REASONS : OUT_REASONS).map((r) => (
                    <option key={r} value={r}>
                      {REASON_CODE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className={mode === "IN" ? modalStyles.grid2 : modalStyles.field}>
              <div className={modalStyles.field}>
                <label className={modalStyles.label} htmlFor="mov-qty">
                  Cantidad ({selectedChoice?.product.unitOfMeasure ?? "UND"})
                </label>
                <input
                  id="mov-qty"
                  type="number"
                  min="0.0001"
                  step="any"
                  className={modalStyles.input}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  required
                />
              </div>

              {mode === "IN" && (
                <div className={modalStyles.field}>
                  <label className={modalStyles.label} htmlFor="mov-cost">
                    Costo por unidad (COP)
                  </label>
                  <input
                    id="mov-cost"
                    type="number"
                    min="0"
                    step="0.01"
                    className={modalStyles.input}
                    value={unitCost}
                    onChange={(e) => setUnitCost(e.target.value)}
                  />
                </div>
              )}
            </div>

            {mode === "TRANSFER" ? (
              <div className={modalStyles.grid2}>
                <div className={modalStyles.field}>
                  <label className={modalStyles.label}>Desde ubicación</label>
                  <select
                    className={modalStyles.select}
                    value={locationId}
                    onChange={(e) => setLocationId(e.target.value)}
                  >
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.code} · {l.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className={modalStyles.field}>
                  <label className={modalStyles.label}>Hacia ubicación</label>
                  <select
                    className={modalStyles.select}
                    value={toLocationId}
                    onChange={(e) => setToLocationId(e.target.value)}
                  >
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.code} · {l.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : showLocationPicker ? (
              <div className={modalStyles.field}>
                <label className={modalStyles.label}>Ubicación en bodega</label>
                <select
                  className={modalStyles.select}
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
                >
                  {locations.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.code} · {l.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div style={{ fontSize: "0.78rem", color: "#64748b" }}>
                Se registrará en{" "}
                <strong>
                  {warehouses.find((w) => w.id === warehouseId)?.name ?? "Bodega Principal"}
                </strong>{" "}
                ({locations[0]?.code ?? "GENERAL"}).{" "}
                {locations.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setShowLocationPicker(true)}
                    style={{
                      background: "none",
                      border: "none",
                      color: "#4f46e5",
                      cursor: "pointer",
                      padding: 0,
                      fontWeight: 600,
                    }}
                  >
                    Cambiar
                  </button>
                )}
              </div>
            )}

            {mode === "IN" && !needsLotOnInbound && (
              <label className={modalStyles.toggleRow}>
                <div>
                  <div className={modalStyles.toggleLabel}>Agregar lote o fecha de vencimiento</div>
                  <div className={modalStyles.toggleDesc}>Opcional para controlar fechas límite</div>
                </div>
                <input
                  type="checkbox"
                  checked={addLotOptional}
                  onChange={(e) => setAddLotOptional(e.target.checked)}
                />
              </label>
            )}

            {showLotInboundFields && (
              <div className={modalStyles.grid2}>
                <div className={modalStyles.field}>
                  <label className={modalStyles.label} htmlFor="mov-lot">
                    Número de lote
                  </label>
                  <input
                    id="mov-lot"
                    className={`${modalStyles.input} ${modalStyles.monoInput}`}
                    placeholder="Ej. LOTE-A12"
                    value={lotNumber}
                    onChange={(e) => setLotNumber(e.target.value)}
                    required={needsLotOnInbound}
                  />
                </div>
                <div className={modalStyles.field}>
                  <label className={modalStyles.label} htmlFor="mov-exp">
                    Fecha de vencimiento
                  </label>
                  <input
                    id="mov-exp"
                    type="date"
                    className={modalStyles.input}
                    value={expiresAt}
                    onChange={(e) => setExpiresAt(e.target.value)}
                  />
                </div>
              </div>
            )}

            {(mode === "OUT" || mode === "TRANSFER") && availableLotsForSelection.length > 0 && (
              <div className={modalStyles.field}>
                <label className={modalStyles.label} htmlFor="mov-out-lot">
                  Lote específico
                </label>
                <select
                  id="mov-out-lot"
                  className={modalStyles.select}
                  value={lotId}
                  onChange={(e) => setLotId(e.target.value)}
                >
                  <option value="">Sin lote específico</option>
                  {availableLotsForSelection.map((b) => (
                    <option key={b.id} value={b.lot!.id}>
                      {b.lot!.lotNumber} ({b.qtyOnHand} disp.
                      {b.lot!.expiresAt
                        ? ` · vence ${b.lot!.expiresAt.slice(0, 10)}`
                        : ""}
                      )
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className={modalStyles.field}>
              <label className={modalStyles.label} htmlFor="mov-note">
                Nota <span className={modalStyles.hint}>(Opcional)</span>
              </label>
              <input
                id="mov-note"
                className={modalStyles.input}
                placeholder="Ej. Factura proveedor #204"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            {selectedChoice && (
              <div
                style={{
                  borderRadius: 10,
                  border:
                    mode === "OUT" && projectedLocationStock < 0
                      ? "1px solid #fecaca"
                      : "1px solid #e2e8f0",
                  background:
                    mode === "OUT" && projectedLocationStock < 0 ? "#fef2f2" : "#f8fafc",
                  padding: "10px 14px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                  fontSize: "0.82rem",
                  color: "#334155",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                <span>
                  {mode === "TRANSFER"
                    ? "Impacto del traslado:"
                    : "Existencia en esta ubicación:"}
                </span>
                <strong style={{ color: "#0f172a" }}>
                  {mode === "TRANSFER"
                    ? `${currentLocationBalance} → ${projectedLocationStock} (origen) · ${destinationLocationBalance} → ${
                        Math.round((destinationLocationBalance + validQty) * 10000) / 10000
                      } (destino)`
                    : `${currentLocationBalance} → ${projectedLocationStock} ${selectedChoice.product.unitOfMeasure}`}
                </strong>
              </div>
            )}
          </div>

          <div className={modalStyles.footer}>
            <button type="button" className={modalStyles.secondaryBtn} onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className={modalStyles.primaryBtn} disabled={isPending}>
              {isPending ? "Guardando..." : "Guardar"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
