"use client";

import React, { useEffect, useState, useTransition } from "react";
import { Bell, Grid, MapPin, Plus, Printer, Warehouse, X } from "lucide-react";
import { toast } from "sonner";
import {
  batchGenerateLocationsAction,
  createLocationAction,
  createWarehouseAction,
  markLocationsPrintedAction,
  updateAlertRuleAction,
} from "@/app/actions/inventory";
import {
  LOCATION_TYPE_LABELS,
  type InventoryAlertRuleDTO,
  type LocationType,
  type StorageLocationDTO,
  type WarehouseDTO,
} from "@/lib/modules/inventory/domain/inventory.types";
import {
  generateLocationLabelsPdf,
  type LocationLabelFormat,
} from "@/lib/modules/inventory/printing/location-labels-pdf";
import modalStyles from "@/components/dashboard/products/ProductMasterModal.module.css";

interface InventorySettingsDrawerProps {
  open: boolean;
  initialTab?: "locations" | "labels" | "alerts";
  onClose: () => void;
  warehouses: WarehouseDTO[];
  selectedWarehouse: WarehouseDTO | null;
  locations: StorageLocationDTO[];
  alertRule: InventoryAlertRuleDTO;
  onWarehouseCreated: (wh: WarehouseDTO) => Promise<void>;
  onRefresh: () => Promise<void>;
}

export function InventorySettingsDrawer({
  open,
  initialTab = "locations",
  onClose,
  warehouses,
  selectedWarehouse,
  locations,
  alertRule,
  onWarehouseCreated,
  onRefresh,
}: InventorySettingsDrawerProps) {
  const [isPending, startTransition] = useTransition();
  const [tab, setTab] = useState<"locations" | "labels" | "alerts">(initialTab);

  // Warehouse form
  const [showNewWh, setShowNewWh] = useState(false);
  const [whCode, setWhCode] = useState("BOD-02");
  const [whName, setWhName] = useState("");
  const [whAddress, setWhAddress] = useState("");
  const [whAllowNeg, setWhAllowNeg] = useState(false);

  // Single location form
  const [showNewLoc, setShowNewLoc] = useState(false);
  const [locCode, setLocCode] = useState("");
  const [locName, setLocName] = useState("");
  const [locType, setLocType] = useState<LocationType>("STORAGE");

  // Batch shelf generator
  const [showBatchGen, setShowBatchGen] = useState(false);
  const [batchZone, setBatchZone] = useState("A");
  const [aisleFrom, setAisleFrom] = useState("1");
  const [aisleTo, setAisleTo] = useState("2");
  const [rackFrom, setRackFrom] = useState("1");
  const [rackTo, setRackTo] = useState("3");
  const [levelFrom, setLevelFrom] = useState("1");
  const [levelTo, setLevelTo] = useState("2");

  // Label printing
  const [selectedLocIds, setSelectedLocIds] = useState<Set<string>>(new Set());
  const [labelFormat, setLabelFormat] = useState<LocationLabelFormat>("a4_grid");
  const [isPrinting, setIsPrinting] = useState(false);

  // Alert rules
  const [lowStockEnabled, setLowStockEnabled] = useState(alertRule.lowStockEnabled);
  const [defaultMinStock, setDefaultMinStock] = useState(String(alertRule.defaultMinStock));
  const [expiryAlertEnabled, setExpiryAlertEnabled] = useState(alertRule.expiryAlertEnabled);
  const [expiryWarningDays, setExpiryWarningDays] = useState(String(alertRule.expiryWarningDays));
  const [expiryCriticalDays, setExpiryCriticalDays] = useState(
    String(alertRule.expiryCriticalDays)
  );

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setLowStockEnabled(alertRule.lowStockEnabled);
    setDefaultMinStock(String(alertRule.defaultMinStock));
    setExpiryAlertEnabled(alertRule.expiryAlertEnabled);
    setExpiryWarningDays(String(alertRule.expiryWarningDays));
    setExpiryCriticalDays(String(alertRule.expiryCriticalDays));
  }, [open, initialTab, alertRule]);

  if (!open) return null;

  const handleCreateWarehouse = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createWarehouseAction({
        code: whCode,
        name: whName,
        address: whAddress,
        allowNegativeStock: whAllowNeg,
      });
      if (!res.success || !res.data) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      setShowNewWh(false);
      setWhName("");
      setWhAddress("");
      await onWarehouseCreated(res.data);
    });
  };

  const handleCreateLocation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWarehouse) return;
    startTransition(async () => {
      const res = await createLocationAction(selectedWarehouse.id, {
        code: locCode,
        name: locName || locCode,
        locationType: locType,
      });
      if (!res.success) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      setShowNewLoc(false);
      setLocCode("");
      setLocName("");
      await onRefresh();
    });
  };

  const handleBatchGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWarehouse) return;
    startTransition(async () => {
      const res = await batchGenerateLocationsAction(selectedWarehouse.id, {
        zone: batchZone,
        aisleFrom: Number(aisleFrom),
        aisleTo: Number(aisleTo),
        rackFrom: Number(rackFrom),
        rackTo: Number(rackTo),
        levelFrom: Number(levelFrom),
        levelTo: Number(levelTo),
        locationType: "STORAGE",
      });
      if (!res.success) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      setShowBatchGen(false);
      await onRefresh();
    });
  };

  const handlePrintLabels = async () => {
    if (!selectedWarehouse) return;
    const targets =
      selectedLocIds.size > 0
        ? locations.filter((l) => selectedLocIds.has(l.id))
        : locations;

    if (targets.length === 0) {
      toast.error("No hay ubicaciones para imprimir.");
      return;
    }

    setIsPrinting(true);
    try {
      const blob = await generateLocationLabelsPdf(
        targets.map((loc) => ({
          id: loc.id,
          code: loc.code,
          barcodeValue: loc.barcodeValue,
          name: loc.name,
          locationType: LOCATION_TYPE_LABELS[loc.locationType] || loc.locationType,
          warehouseCode: selectedWarehouse.code,
          warehouseName: selectedWarehouse.name,
        })),
        labelFormat
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `etiquetas-${selectedWarehouse.code.toLowerCase()}-${labelFormat}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);

      await markLocationsPrintedAction(
        selectedWarehouse.id,
        targets.map((t) => t.id)
      );
      toast.success(`PDF descargado con ${targets.length} etiquetas QR.`);
      await onRefresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo generar el PDF.");
    } finally {
      setIsPrinting(false);
    }
  };

  const handleSaveAlertRule = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await updateAlertRuleAction({
        lowStockEnabled,
        defaultMinStock: Number(defaultMinStock) || 0,
        expiryAlertEnabled,
        expiryWarningDays: Number(expiryWarningDays) || 30,
        expiryCriticalDays: Number(expiryCriticalDays) || 7,
      });
      if (!res.success) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      await onRefresh();
    });
  };

  return (
    <div className={modalStyles.backdrop} onClick={onClose}>
      <div
        className={modalStyles.modal}
        role="dialog"
        aria-modal="true"
        aria-label="Configurar inventario"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={modalStyles.header}>
          <div>
            <h2 className={modalStyles.title}>Configuración de inventario</h2>
            <p className={modalStyles.subtitle}>
              Organiza tus bodegas, estantes, etiquetas QR imprimibles y reglas de alertas.
            </p>
          </div>
          <button type="button" className={modalStyles.closeBtn} onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        <div
          style={{
            display: "flex",
            gap: 8,
            padding: "12px 24px",
            borderBottom: "1px solid #e2e8f0",
            background: "#ffffff",
            flexWrap: "wrap",
          }}
        >
          <button
            type="button"
            className={modalStyles.secondaryBtn}
            style={
              tab === "locations"
                ? { background: "#eef2ff", borderColor: "#c7d2fe", color: "#4338ca" }
                : undefined
            }
            onClick={() => setTab("locations")}
          >
            <MapPin size={15} /> Bodegas y ubicaciones
          </button>
          <button
            type="button"
            className={modalStyles.secondaryBtn}
            style={
              tab === "labels"
                ? { background: "#eef2ff", borderColor: "#c7d2fe", color: "#4338ca" }
                : undefined
            }
            onClick={() => setTab("labels")}
          >
            <Printer size={15} /> Imprimir etiquetas QR
          </button>
          <button
            type="button"
            className={modalStyles.secondaryBtn}
            style={
              tab === "alerts"
                ? { background: "#eef2ff", borderColor: "#c7d2fe", color: "#4338ca" }
                : undefined
            }
            onClick={() => setTab("alerts")}
          >
            <Bell size={15} /> Reglas de alertas
          </button>
        </div>

        <div className={modalStyles.body}>
          {tab === "locations" && (
            <>
              <div className={modalStyles.section}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                    flexWrap: "wrap",
                  }}
                >
                  <h3 className={modalStyles.sectionTitle}>Tus bodegas ({warehouses.length})</h3>
                  <button
                    type="button"
                    className={modalStyles.secondaryBtn}
                    onClick={() => setShowNewWh((p) => !p)}
                  >
                    <Warehouse size={14} /> {showNewWh ? "Cerrar" : "Agregar bodega"}
                  </button>
                </div>

                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {warehouses.map((w) => (
                    <div
                      key={w.id}
                      style={{
                        padding: "8px 12px",
                        borderRadius: 10,
                        border:
                          selectedWarehouse?.id === w.id
                            ? "1.5px solid #4f46e5"
                            : "1px solid #e2e8f0",
                        background: selectedWarehouse?.id === w.id ? "#eef2ff" : "#f8fafc",
                        fontSize: "0.84rem",
                      }}
                    >
                      <strong>{w.name}</strong>{" "}
                      <span style={{ color: "#64748b", fontFamily: "monospace" }}>({w.code})</span>
                    </div>
                  ))}
                </div>

                {showNewWh && (
                  <form
                    onSubmit={handleCreateWarehouse}
                    style={{
                      padding: 14,
                      borderRadius: 12,
                      border: "1px solid #e2e8f0",
                      background: "#f8fafc",
                      display: "flex",
                      flexDirection: "column",
                      gap: 10,
                    }}
                  >
                    <div className={modalStyles.grid2}>
                      <div className={modalStyles.field}>
                        <label className={modalStyles.label}>Código corto</label>
                        <input
                          className={`${modalStyles.input} ${modalStyles.monoInput}`}
                          value={whCode}
                          onChange={(e) => setWhCode(e.target.value)}
                          required
                        />
                      </div>
                      <div className={modalStyles.field}>
                        <label className={modalStyles.label}>Nombre de la bodega / tienda</label>
                        <input
                          className={modalStyles.input}
                          placeholder="Ej. Sede Norte"
                          value={whName}
                          onChange={(e) => setWhName(e.target.value)}
                          required
                        />
                      </div>
                    </div>
                    <div className={modalStyles.field}>
                      <label className={modalStyles.label}>Dirección (opcional)</label>
                      <input
                        className={modalStyles.input}
                        value={whAddress}
                        onChange={(e) => setWhAddress(e.target.value)}
                      />
                    </div>
                    <label className={modalStyles.toggleRow}>
                      <span className={modalStyles.toggleLabel}>Permitir ventas sin existencias</span>
                      <input
                        type="checkbox"
                        checked={whAllowNeg}
                        onChange={(e) => setWhAllowNeg(e.target.checked)}
                      />
                    </label>
                    <div style={{ display: "flex", justifyContent: "flex-end" }}>
                      <button type="submit" className={modalStyles.primaryBtn} disabled={isPending}>
                        Crear bodega
                      </button>
                    </div>
                  </form>
                )}
              </div>

              <div className={modalStyles.section}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                    flexWrap: "wrap",
                  }}
                >
                  <h3 className={modalStyles.sectionTitle}>
                    Ubicaciones en {selectedWarehouse?.name ?? "bodega"} ({locations.length})
                  </h3>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className={modalStyles.secondaryBtn}
                      onClick={() => {
                        setShowNewLoc((p) => !p);
                        setShowBatchGen(false);
                      }}
                    >
                      <Plus size={14} /> Nueva ubicación
                    </button>
                    <button
                      type="button"
                      className={modalStyles.secondaryBtn}
                      onClick={() => {
                        setShowBatchGen((p) => !p);
                        setShowNewLoc(false);
                      }}
                    >
                      <Grid size={14} /> Crear estantería en lote
                    </button>
                  </div>
                </div>

                {showNewLoc && (
                  <form
                    onSubmit={handleCreateLocation}
                    style={{
                      padding: 14,
                      borderRadius: 12,
                      border: "1px solid #e2e8f0",
                      background: "#f8fafc",
                      display: "flex",
                      flexDirection: "column",
                      gap: 10,
                    }}
                  >
                    <div className={modalStyles.grid3}>
                      <div className={modalStyles.field}>
                        <label className={modalStyles.label}>Código</label>
                        <input
                          className={`${modalStyles.input} ${modalStyles.monoInput}`}
                          placeholder="EST-A1"
                          value={locCode}
                          onChange={(e) => setLocCode(e.target.value)}
                          required
                        />
                      </div>
                      <div className={modalStyles.field}>
                        <label className={modalStyles.label}>Nombre</label>
                        <input
                          className={modalStyles.input}
                          placeholder="Estante A · Nivel 1"
                          value={locName}
                          onChange={(e) => setLocName(e.target.value)}
                        />
                      </div>
                      <div className={modalStyles.field}>
                        <label className={modalStyles.label}>Uso</label>
                        <select
                          className={modalStyles.select}
                          value={locType}
                          onChange={(e) => setLocType(e.target.value as LocationType)}
                        >
                          {Object.entries(LOCATION_TYPE_LABELS).map(([k, label]) => (
                            <option key={k} value={k}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div style={{ display: "flex", justifyContent: "flex-end" }}>
                      <button type="submit" className={modalStyles.primaryBtn} disabled={isPending}>
                        Guardar ubicación
                      </button>
                    </div>
                  </form>
                )}

                {showBatchGen && (
                  <form
                    onSubmit={handleBatchGenerate}
                    style={{
                      padding: 14,
                      borderRadius: 12,
                      border: "1px solid #e2e8f0",
                      background: "#f8fafc",
                      display: "flex",
                      flexDirection: "column",
                      gap: 10,
                    }}
                  >
                    <div className={modalStyles.field}>
                      <label className={modalStyles.label}>Zona</label>
                      <input
                        className={`${modalStyles.input} ${modalStyles.monoInput}`}
                        value={batchZone}
                        onChange={(e) => setBatchZone(e.target.value)}
                        maxLength={8}
                        required
                      />
                    </div>
                    <div className={modalStyles.grid3}>
                      <div className={modalStyles.field}>
                        <label className={modalStyles.label}>Pasillo desde / hasta</label>
                        <div style={{ display: "flex", gap: 6 }}>
                          <input type="number" min="1" max="99" className={modalStyles.input} value={aisleFrom} onChange={(e) => setAisleFrom(e.target.value)} />
                          <input type="number" min="1" max="99" className={modalStyles.input} value={aisleTo} onChange={(e) => setAisleTo(e.target.value)} />
                        </div>
                      </div>
                      <div className={modalStyles.field}>
                        <label className={modalStyles.label}>Estante desde / hasta</label>
                        <div style={{ display: "flex", gap: 6 }}>
                          <input type="number" min="1" max="99" className={modalStyles.input} value={rackFrom} onChange={(e) => setRackFrom(e.target.value)} />
                          <input type="number" min="1" max="99" className={modalStyles.input} value={rackTo} onChange={(e) => setRackTo(e.target.value)} />
                        </div>
                      </div>
                      <div className={modalStyles.field}>
                        <label className={modalStyles.label}>Nivel desde / hasta</label>
                        <div style={{ display: "flex", gap: 6 }}>
                          <input type="number" min="1" max="20" className={modalStyles.input} value={levelFrom} onChange={(e) => setLevelFrom(e.target.value)} />
                          <input type="number" min="1" max="20" className={modalStyles.input} value={levelTo} onChange={(e) => setLevelTo(e.target.value)} />
                        </div>
                      </div>
                    </div>
                    <div style={{ display: "flex", justifyContent: "flex-end" }}>
                      <button type="submit" className={modalStyles.primaryBtn} disabled={isPending}>
                        Generar matriz
                      </button>
                    </div>
                  </form>
                )}

                <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 220, overflowY: "auto" }}>
                  {locations.map((loc) => (
                    <div
                      key={loc.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "8px 12px",
                        borderRadius: 9,
                        border: "1px solid #e2e8f0",
                        fontSize: "0.84rem",
                      }}
                    >
                      <div>
                        <strong style={{ fontFamily: "monospace" }}>{loc.code}</strong> · {loc.name}
                      </div>
                      <span style={{ fontSize: "0.75rem", color: "#64748b" }}>
                        {LOCATION_TYPE_LABELS[loc.locationType] || loc.locationType}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === "labels" && (
            <div className={modalStyles.section}>
              <div className={modalStyles.grid2}>
                <div className={modalStyles.field}>
                  <label className={modalStyles.label}>Tamaño de papel / impresora</label>
                  <select
                    className={modalStyles.select}
                    value={labelFormat}
                    onChange={(e) => setLabelFormat(e.target.value as LocationLabelFormat)}
                  >
                    <option value="a4_grid">Hoja normal A4 (21 etiquetas por hoja)</option>
                    <option value="thermal_100x50">Impresora térmica grande (100×50 mm)</option>
                    <option value="thermal_50x25">Impresora térmica pequeña (50×25 mm)</option>
                  </select>
                </div>
                <div style={{ display: "flex", alignItems: "flex-end" }}>
                  <button
                    type="button"
                    className={modalStyles.primaryBtn}
                    disabled={isPrinting || locations.length === 0}
                    onClick={handlePrintLabels}
                    style={{ width: "100%" }}
                  >
                    <Printer size={16} />
                    {isPrinting
                      ? "Creando PDF..."
                      : selectedLocIds.size > 0
                      ? `Descargar PDF (${selectedLocIds.size})`
                      : `Descargar todas (${locations.length})`}
                  </button>
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 280, overflowY: "auto" }}>
                {locations.map((loc) => {
                  const checked = selectedLocIds.has(loc.id);
                  return (
                    <label
                      key={loc.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "9px 12px",
                        borderRadius: 9,
                        border: checked ? "1.5px solid #4f46e5" : "1px solid #e2e8f0",
                        background: checked ? "#eef2ff" : "#ffffff",
                        cursor: "pointer",
                        fontSize: "0.84rem",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            setSelectedLocIds((prev) => {
                              const next = new Set(prev);
                              if (e.target.checked) next.add(loc.id);
                              else next.delete(loc.id);
                              return next;
                            });
                          }}
                        />
                        <span>
                          <strong style={{ fontFamily: "monospace" }}>{loc.code}</strong> · {loc.name}
                        </span>
                      </div>
                      <span style={{ fontSize: "0.75rem", color: loc.printedAt ? "#15803d" : "#64748b" }}>
                        {loc.printedAt ? "Impresa" : "Pendiente"}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {tab === "alerts" && (
            <form onSubmit={handleSaveAlertRule} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div className={modalStyles.section}>
                <h3 className={modalStyles.sectionTitle}>Alertas por pocas existencias</h3>
                <label className={modalStyles.toggleRow}>
                  <div>
                    <div className={modalStyles.toggleLabel}>Activar avisos de stock bajo</div>
                    <div className={modalStyles.toggleDesc}>
                      Te avisamos cuando un producto se agote o baje del mínimo.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={lowStockEnabled}
                    onChange={(e) => setLowStockEnabled(e.target.checked)}
                  />
                </label>

                <div className={modalStyles.field}>
                  <label className={modalStyles.label} htmlFor="al-min">
                    Cantidad mínima por defecto (si el producto no tiene una propia)
                  </label>
                  <input
                    id="al-min"
                    type="number"
                    min="0"
                    step="1"
                    className={modalStyles.input}
                    value={defaultMinStock}
                    onChange={(e) => setDefaultMinStock(e.target.value)}
                    disabled={!lowStockEnabled}
                  />
                </div>
              </div>

              <div className={modalStyles.section}>
                <h3 className={modalStyles.sectionTitle}>Alertas por fecha de vencimiento de lotes</h3>
                <label className={modalStyles.toggleRow}>
                  <div>
                    <div className={modalStyles.toggleLabel}>Activar avisos de vencimiento</div>
                    <div className={modalStyles.toggleDesc}>
                      Te alertamos antes de que venzan los lotes que tienes en bodega.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={expiryAlertEnabled}
                    onChange={(e) => setExpiryAlertEnabled(e.target.checked)}
                  />
                </label>

                <div className={modalStyles.grid2}>
                  <div className={modalStyles.field}>
                    <label className={modalStyles.label} htmlFor="al-warn">
                      Aviso preventivo (días antes)
                    </label>
                    <input
                      id="al-warn"
                      type="number"
                      min="1"
                      max="365"
                      className={modalStyles.input}
                      value={expiryWarningDays}
                      onChange={(e) => setExpiryWarningDays(e.target.value)}
                      disabled={!expiryAlertEnabled}
                    />
                  </div>
                  <div className={modalStyles.field}>
                    <label className={modalStyles.label} htmlFor="al-crit">
                      Alerta urgente (días antes)
                    </label>
                    <input
                      id="al-crit"
                      type="number"
                      min="0"
                      max="365"
                      className={modalStyles.input}
                      value={expiryCriticalDays}
                      onChange={(e) => setExpiryCriticalDays(e.target.value)}
                      disabled={!expiryAlertEnabled}
                    />
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <button type="submit" className={modalStyles.primaryBtn} disabled={isPending}>
                  {isPending ? "Guardando..." : "Guardar reglas de alertas"}
                </button>
              </div>
            </form>
          )}
        </div>

        <div className={modalStyles.footer}>
          <button type="button" className={modalStyles.secondaryBtn} onClick={onClose}>
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
