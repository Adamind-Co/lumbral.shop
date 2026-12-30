"use client";

import React, { useMemo, useState, useTransition } from "react";
import {
  AlertTriangle,
  Bell,
  ClipboardCheck,
  Eye,
  History,
  Minus,
  Package,
  Plus,
  Settings,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  createCountSessionAction,
  getInventorySnapshotAction,
  reconcileCountSessionAction,
  saveCountLinesAction,
  updateProductInventoryConfigAction,
} from "@/app/actions/inventory";
import {
  MOVEMENT_TYPE_LABELS,
  REASON_CODE_LABELS,
  type CountSessionDTO,
  type InventoryWorkspaceSnapshot,
  type StockBalanceDTO,
} from "@/lib/modules/inventory/domain/inventory.types";
import type { MasterProductDTO } from "@/lib/modules/products/domain/product.types";
import { useOptimisticQueue } from "@/lib/client/use-optimistic-queue";
import { SyncStatusPill } from "@/components/dashboard/SyncStatusPill";
import { ConfirmationModal } from "@/components/ui/ConfirmationModal";
import stack from "@/components/dashboard/stackedTable.module.css";
import modalStyles from "@/components/dashboard/products/ProductMasterModal.module.css";
import { InventoryMovementModal } from "./InventoryMovementModal";
import { InventoryReferenceDrawer } from "./InventoryReferenceDrawer";
import { InventorySettingsDrawer } from "./InventorySettingsDrawer";
import styles from "./InventoryHubClient.module.css";

interface InventoryHubClientProps {
  products: MasterProductDTO[];
  initialSnapshot: InventoryWorkspaceSnapshot;
  initialFilter?: ReferenceFilterMode;
}

type ActiveTab = "balances" | "alerts" | "history";
type ReferenceFilterMode = "ALL" | "IN_STOCK" | "LOW_OR_OUT" | "EXPIRING";

interface ReferenceSummary {
  product: MasterProductDTO;
  balances: StockBalanceDTO[];
  totalAvailable: number;
  totalOnHand: number;
  totalValue: number;
  locationCount: number;
  lotCount: number;
  hasStockIssue: boolean;
  isOutOfStock: boolean;
  hasExpiryIssue: boolean;
  hasExpiredLot: boolean;
  lotNumbersText: string;
  locationCodesText: string;
}

function formatCOP(amount: number): string {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

export function InventoryHubClient({
  products,
  initialSnapshot,
  initialFilter = "ALL",
}: InventoryHubClientProps) {
  const [localProducts, setLocalProducts] = useState<MasterProductDTO[]>(products);
  const [snapshot, setSnapshot] = useState<InventoryWorkspaceSnapshot>(initialSnapshot);
  const [referenceNowMs, setReferenceNowMs] = useState<number>(() => Date.now());
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>(
    initialSnapshot.warehouses[0]?.id ?? ""
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>("balances");
  const [historyMode, setHistoryMode] = useState<"movements" | "counts">("movements");
  const [searchQuery, setSearchQuery] = useState("");
  const [referenceFilter, setReferenceFilter] = useState<ReferenceFilterMode>(initialFilter);
  const [locationFilter, setLocationFilter] = useState<string>("ALL");
  const [historySearch, setHistorySearch] = useState("");
  const [isPending, startTransition] = useTransition();

  const { enqueue, pendingCount, isKeyPending } = useOptimisticQueue({ concurrency: 2 });

  // Consultation drawer & modals
  const [inspectingProductId, setInspectingProductId] = useState<string | null>(null);
  const [settingsState, setSettingsState] = useState<{
    open: boolean;
    tab: "locations" | "labels" | "alerts";
  }>({ open: false, tab: "locations" });

  const [movementModal, setMovementModal] = useState<{
    open: boolean;
    mode: "IN" | "OUT" | "TRANSFER";
    variantId?: string;
    locationId?: string;
    lotId?: string;
  }>({ open: false, mode: "IN" });

  const [isCountModalOpen, setIsCountModalOpen] = useState(false);
  const [countTitle, setCountTitle] = useState("");
  const [countBlind, setCountBlind] = useState(true);
  const [activeCountSession, setActiveCountSession] = useState<CountSessionDTO | null>(null);
  const [countDraftQty, setCountDraftQty] = useState<Record<string, string>>({});
  const [reconcileConfirmOpen, setReconcileConfirmOpen] = useState(false);

  const productById = useMemo(
    () => new Map(localProducts.map((p) => [p.id, p])),
    [localProducts]
  );

  const inspectingProduct = useMemo(
    () => (inspectingProductId ? productById.get(inspectingProductId) ?? null : null),
    [inspectingProductId, productById]
  );

  const variantInfoMap = useMemo(() => {
    const map = new Map<
      string,
      {
        productId: string;
        variantId: string;
        sku: string;
        productName: string;
        variantTitle: string;
        unitOfMeasure: string;
      }
    >();
    for (const p of localProducts) {
      for (const v of p.variants) {
        map.set(v.id, {
          productId: p.id,
          variantId: v.id,
          sku: v.sku,
          productName: p.name,
          variantTitle: v.title,
          unitOfMeasure: p.unitOfMeasure,
        });
      }
    }
    return map;
  }, [localProducts]);

  const locationMap = useMemo(
    () => new Map(snapshot.locations.map((l) => [l.id, l])),
    [snapshot.locations]
  );

  const selectedWarehouse = useMemo(
    () =>
      snapshot.warehouses.find((w) => w.id === selectedWarehouseId) ??
      snapshot.warehouses[0] ??
      null,
    [snapshot.warehouses, selectedWarehouseId]
  );

  const reloadSnapshot = async (whId = selectedWarehouseId) => {
    const res = await getInventorySnapshotAction(whId || undefined);
    if (res.success && res.data) {
      setSnapshot(res.data);
      setReferenceNowMs(Date.now());
    }
  };

  const handleWarehouseChange = (nextWhId: string) => {
    setSelectedWarehouseId(nextWhId);
    setLocationFilter("ALL");
    startTransition(async () => {
      await reloadSnapshot(nextWhId);
    });
  };

  const handleSaveProductConfig = (
    productId: string,
    config: { trackInventory: boolean; trackLots: boolean; minStockAlert: number | null }
  ) => {
    const existing = productById.get(productId);
    if (!existing) return;

    const prevConfig = {
      trackInventory: existing.trackInventory,
      trackLots: existing.trackLots,
      minStockAlert: existing.minStockAlert,
    };

    enqueue({
      key: `prod-config:${productId}`,
      applyOptimistic: () => {
        setLocalProducts((prev) =>
          prev.map((p) => (p.id === productId ? { ...p, ...config } : p))
        );
        return () => {
          setLocalProducts((prev) =>
            prev.map((p) => (p.id === productId ? { ...p, ...prevConfig } : p))
          );
        };
      },
      run: async () => {
        const res = await updateProductInventoryConfigAction(productId, config);
        return { ok: Boolean(res.success && res.data), data: res.data, error: res.message };
      },
      onSuccess: (updated) => {
        if (updated) {
          setLocalProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
        }
        void reloadSnapshot();
      },
      onError: (msg) => {
        toast.error(`No se pudo actualizar "${existing.name}": ${msg}`);
      },
    });
  };

  // Group balances by MasterProduct reference
  const referenceSummaries = useMemo<ReferenceSummary[]>(() => {
    const stockIssueProductIds = new Set(snapshot.alerts.stockAlerts.map((a) => a.productId));
    const expiryAlertsByProductId = new Map<string, typeof snapshot.alerts.expiryAlerts>();
    for (const a of snapshot.alerts.expiryAlerts) {
      const list = expiryAlertsByProductId.get(a.productId) ?? [];
      list.push(a);
      expiryAlertsByProductId.set(a.productId, list);
    }

    const balancesByProduct = new Map<string, StockBalanceDTO[]>();
    for (const b of snapshot.balances) {
      if (b.qtyOnHand === 0 && b.qtyReserved === 0) continue;
      if (locationFilter !== "ALL" && b.locationId !== locationFilter) continue;
      const info = variantInfoMap.get(b.variantId);
      if (!info) continue;
      const arr = balancesByProduct.get(info.productId) ?? [];
      arr.push(b);
      balancesByProduct.set(info.productId, arr);
    }

    return localProducts
      .filter((p) => p.productType !== "SERVICE")
      .map((product) => {
        const balances = balancesByProduct.get(product.id) ?? [];
        const totalAvailable =
          Math.round(balances.reduce((acc, b) => acc + b.qtyAvailable, 0) * 100) / 100;
        const totalOnHand =
          Math.round(balances.reduce((acc, b) => acc + b.qtyOnHand, 0) * 100) / 100;
        const totalValue = balances.reduce((acc, b) => acc + b.qtyOnHand * b.avgUnitCost, 0);
        const locIds = new Set(balances.map((b) => b.locationId));
        const lotIds = new Set(balances.map((b) => b.lotId).filter(Boolean));
        const expiryAlerts = expiryAlertsByProductId.get(product.id) ?? [];
        const isOutOfStock = product.trackInventory && totalAvailable <= 0;
        const threshold = product.minStockAlert ?? snapshot.alerts.rule.defaultMinStock;
        const hasStockIssue =
          stockIssueProductIds.has(product.id) ||
          (product.trackInventory &&
            snapshot.alerts.rule.lowStockEnabled &&
            totalAvailable <= threshold);

        const locationCodesText = Array.from(locIds)
          .map((id) => locationMap.get(id)?.code ?? "")
          .filter(Boolean)
          .join(" ");
        const lotNumbersText = balances
          .map((b) => b.lot?.lotNumber ?? "")
          .filter(Boolean)
          .join(" ");

        return {
          product,
          balances,
          totalAvailable,
          totalOnHand,
          totalValue,
          locationCount: locIds.size,
          lotCount: lotIds.size,
          hasStockIssue,
          isOutOfStock,
          hasExpiryIssue: expiryAlerts.length > 0,
          hasExpiredLot: expiryAlerts.some((a) => a.kind === "LOT_EXPIRED"),
          lotNumbersText,
          locationCodesText,
        };
      });
  }, [
    localProducts,
    snapshot.balances,
    snapshot.alerts,
    locationFilter,
    variantInfoMap,
    locationMap,
  ]);

  const filterCounts = useMemo(
    () => ({
      all: referenceSummaries.length,
      inStock: referenceSummaries.filter((r) => r.totalAvailable > 0).length,
      lowOrOut: referenceSummaries.filter((r) => r.hasStockIssue).length,
      expiring: referenceSummaries.filter((r) => r.hasExpiryIssue).length,
    }),
    [referenceSummaries]
  );

  const filteredReferences = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return referenceSummaries.filter((row) => {
      if (referenceFilter === "IN_STOCK" && row.totalAvailable <= 0) return false;
      if (referenceFilter === "LOW_OR_OUT" && !row.hasStockIssue) return false;
      if (referenceFilter === "EXPIRING" && !row.hasExpiryIssue) return false;

      if (!q) return true;
      return (
        row.product.name.toLowerCase().includes(q) ||
        row.product.internalCode.toLowerCase().includes(q) ||
        (row.product.barcode && row.product.barcode.toLowerCase().includes(q)) ||
        row.lotNumbersText.toLowerCase().includes(q) ||
        row.locationCodesText.toLowerCase().includes(q) ||
        row.product.variants.some((v) => v.sku.toLowerCase().includes(q))
      );
    });
  }, [referenceSummaries, referenceFilter, searchQuery]);

  const filteredMovements = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return snapshot.movements;
    return snapshot.movements.filter((m) => {
      const info = variantInfoMap.get(m.variantId);
      return (
        (info &&
          (info.productName.toLowerCase().includes(q) ||
            info.sku.toLowerCase().includes(q))) ||
        (m.lotNumber && m.lotNumber.toLowerCase().includes(q)) ||
        (m.note && m.note.toLowerCase().includes(q))
      );
    });
  }, [snapshot.movements, historySearch, variantInfoMap]);

  const kpis = useMemo(() => {
    const activeBalances = snapshot.balances.filter((b) => b.qtyOnHand > 0);
    const totalUnits = activeBalances.reduce((acc, b) => acc + b.qtyAvailable, 0);
    const totalValue = activeBalances.reduce((acc, b) => acc + b.qtyOnHand * b.avgUnitCost, 0);
    return {
      referencesWithStock: referenceSummaries.filter((r) => r.totalAvailable > 0).length,
      totalUnits: Math.round(totalUnits * 100) / 100,
      totalValue,
      alertCount: snapshot.alerts.totalAlerts,
      criticalCount: snapshot.alerts.totalCritical,
    };
  }, [snapshot.balances, snapshot.alerts, referenceSummaries]);

  const countVariancesCount = useMemo(() => {
    if (!activeCountSession) return 0;
    return activeCountSession.lines.filter(
      (l) => !l.reconciled && l.countedQty !== null && l.countedQty !== l.expectedQty
    ).length;
  }, [activeCountSession]);

  const handleCreateCount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWarehouse) return;
    startTransition(async () => {
      const res = await createCountSessionAction({
        warehouseId: selectedWarehouse.id,
        title: countTitle,
        blindCount: countBlind,
      });
      if (!res.success || !res.data) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      setIsCountModalOpen(false);
      setCountTitle("");
      setActiveCountSession(res.data);
      await reloadSnapshot();
    });
  };

  const handleSaveCountLines = () => {
    if (!activeCountSession) return;
    const payload = activeCountSession.lines
      .map((line) => {
        const key = `${line.locationId}|${line.variantId}|${line.lotId ?? ""}`;
        const raw = countDraftQty[key];
        if (raw === undefined || raw === "") {
          if (line.countedQty !== null) {
            return {
              locationId: line.locationId,
              variantId: line.variantId,
              lotId: line.lotId,
              countedQty: line.countedQty,
            };
          }
          return null;
        }
        return {
          locationId: line.locationId,
          variantId: line.variantId,
          lotId: line.lotId,
          countedQty: Number(raw),
        };
      })
      .filter(
        (x): x is { locationId: string; variantId: string; lotId: string | null; countedQty: number } =>
          x !== null
      );

    if (payload.length === 0) {
      toast.error("Ingresa al menos una cantidad contada.");
      return;
    }

    startTransition(async () => {
      const res = await saveCountLinesAction(activeCountSession.id, payload);
      if (!res.success || !res.data) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      setActiveCountSession(res.data);
      await reloadSnapshot();
    });
  };

  const handleReconcileCountConfirmed = () => {
    if (!activeCountSession) return;
    setReconcileConfirmOpen(false);
    startTransition(async () => {
      const res = await reconcileCountSessionAction(activeCountSession.id);
      if (!res.success || !res.data) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      setActiveCountSession(res.data);
      await reloadSnapshot();
    });
  };

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Inventario</h1>
          <p className={styles.subtitle}>
            Consulta existencias por producto, registra entradas o salidas y controla lotes y alertas.
          </p>
        </div>

        <div className={styles.headerActions}>
          <SyncStatusPill pendingCount={pendingCount} />
          <button
            type="button"
            className={styles.primaryBtn}
            disabled={localProducts.length === 0}
            onClick={() => setMovementModal({ open: true, mode: "IN" })}
          >
            <Plus size={16} /> Registrar entrada
          </button>
          <button
            type="button"
            className={styles.secondaryBtn}
            disabled={localProducts.length === 0}
            onClick={() => setMovementModal({ open: true, mode: "OUT" })}
          >
            <Minus size={16} /> Registrar salida
          </button>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={() => setSettingsState({ open: true, tab: "locations" })}
            title="Configurar bodegas, ubicaciones, etiquetas QR y alertas"
          >
            <Settings size={16} /> Configurar
          </button>
        </div>
      </div>

      <div className={styles.kpiGrid}>
        <button
          type="button"
          className={`${styles.kpiCard} ${styles.kpiCardButton}`}
          onClick={() => {
            setActiveTab("balances");
            setReferenceFilter("IN_STOCK");
          }}
        >
          <span className={styles.kpiLabel}>Productos con existencias</span>
          <span className={styles.kpiValue}>{kpis.referencesWithStock}</span>
        </button>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Unidades disponibles</span>
          <span className={styles.kpiValue}>{kpis.totalUnits}</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Valor en bodega</span>
          <span className={styles.kpiValue}>{formatCOP(kpis.totalValue)}</span>
        </div>
        <button
          type="button"
          className={`${styles.kpiCard} ${styles.kpiCardButton}`}
          onClick={() => setActiveTab("alerts")}
          style={
            kpis.criticalCount > 0
              ? { borderColor: "#fecaca", background: "#fef2f2" }
              : kpis.alertCount > 0
              ? { borderColor: "#fde68a", background: "#fffbeb" }
              : undefined
          }
        >
          <span className={styles.kpiLabel}>Alertas activas</span>
          <span
            className={styles.kpiValue}
            style={{
              color:
                kpis.criticalCount > 0
                  ? "#991b1b"
                  : kpis.alertCount > 0
                  ? "#92400e"
                  : "#166534",
            }}
          >
            {kpis.alertCount}
          </span>
        </button>
      </div>

      <div className={styles.toolbar}>
        <div className={styles.tabs}>
          <button
            type="button"
            className={`${styles.tabBtn} ${activeTab === "balances" ? styles.tabBtnActive : ""}`}
            onClick={() => setActiveTab("balances")}
          >
            <Package size={15} /> Existencias
          </button>
          <button
            type="button"
            className={`${styles.tabBtn} ${activeTab === "alerts" ? styles.tabBtnActive : ""}`}
            onClick={() => setActiveTab("alerts")}
          >
            <Bell size={15} /> Alertas
            {kpis.alertCount > 0 && (
              <span className={styles.badgeCount}>{kpis.alertCount}</span>
            )}
          </button>
          <button
            type="button"
            className={`${styles.tabBtn} ${activeTab === "history" ? styles.tabBtnActive : ""}`}
            onClick={() => setActiveTab("history")}
          >
            <History size={15} /> Historial y conteos
          </button>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          {activeTab === "balances" && (
            <input
              type="search"
              className={styles.searchInput}
              aria-label="Buscar por producto, código, lote o ubicación"
              placeholder="Buscar producto o lote"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          )}
          {activeTab === "balances" && snapshot.locations.length > 1 && (
            <select
              aria-label="Filtrar por ubicación"
              className={styles.selectControl}
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
            >
              <option value="ALL">Todas las ubicaciones</option>
              {snapshot.locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.code} · {loc.name}
                </option>
              ))}
            </select>
          )}
          {snapshot.warehouses.length > 1 && (
            <select
              aria-label="Seleccionar bodega"
              className={styles.selectControl}
              value={selectedWarehouse?.id ?? ""}
              onChange={(e) => handleWarehouseChange(e.target.value)}
            >
              {snapshot.warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.code})
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* TAB 1: EXISTENCIAS AGRUPADAS POR REFERENCIA */}
      {activeTab === "balances" && (
        <div className={styles.card}>
          <div className={styles.subFilterBar}>
            <div className={styles.filterChips}>
              <button
                type="button"
                className={`${styles.filterChip} ${
                  referenceFilter === "ALL" ? styles.filterChipActive : ""
                }`}
                onClick={() => setReferenceFilter("ALL")}
              >
                Todas ({filterCounts.all})
              </button>
              <button
                type="button"
                className={`${styles.filterChip} ${
                  referenceFilter === "IN_STOCK" ? styles.filterChipActive : ""
                }`}
                onClick={() => setReferenceFilter("IN_STOCK")}
              >
                Con existencias ({filterCounts.inStock})
              </button>
              <button
                type="button"
                className={`${styles.filterChip} ${
                  referenceFilter === "LOW_OR_OUT" ? styles.filterChipActive : ""
                }`}
                onClick={() => setReferenceFilter("LOW_OR_OUT")}
              >
                Stock bajo / Agotado ({filterCounts.lowOrOut})
              </button>
              <button
                type="button"
                className={`${styles.filterChip} ${
                  referenceFilter === "EXPIRING" ? styles.filterChipActive : ""
                }`}
                onClick={() => setReferenceFilter("EXPIRING")}
              >
                Lotes por vencer ({filterCounts.expiring})
              </button>
            </div>
          </div>

          {filteredReferences.length === 0 ? (
            <div className={styles.emptyBox}>
              {localProducts.length === 0 ? (
                <>
                  Primero crea productos en la sección <strong>Productos</strong> para comenzar a gestionar su inventario.
                </>
              ) : (
                <>Ningún producto coincide con este filtro o búsqueda.</>
              )}
            </div>
          ) : (
            <table className={`${styles.table} ${stack.table}`}>
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>Estado</th>
                  <th>Ubicaciones y lotes</th>
                  <th>Disponible</th>
                  <th>Valor en bodega</th>
                  <th style={{ textAlign: "right" }}>Detalle</th>
                </tr>
              </thead>
              <tbody>
                {filteredReferences.map((row) => {
                  const { product } = row;
                  const activeVariantsCount = product.variants.filter((v) => v.isActive).length;

                  return (
                    <tr
                      key={product.id}
                      className={styles.clickableRow}
                      onClick={() => setInspectingProductId(product.id)}
                    >
                      <td data-wide>
                        <div className={styles.productCell}>
                          {product.imageUrl ? (
                            <>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={product.imageUrl}
                                alt={product.name}
                                className={styles.thumb}
                              />
                            </>
                          ) : (
                            <div className={styles.thumbPlaceholder}>
                              <Package size={17} />
                            </div>
                          )}
                          <div>
                            <div style={{ fontWeight: 600 }}>{product.name}</div>
                            <div className={styles.mono} style={{ color: "#475569" }}>
                              {product.internalCode}
                              {activeVariantsCount > 1
                                ? ` · ${activeVariantsCount} presentaciones`
                                : ""}
                              {product.trackLots ? " · Control por lotes" : ""}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td data-label="Estado">
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          {!product.trackInventory ? (
                            <span className={`${styles.pill} ${styles.pillNeutral}`}>
                              Sin control
                            </span>
                          ) : row.isOutOfStock ? (
                            <span className={`${styles.pill} ${styles.pillRed}`}>Agotado</span>
                          ) : row.hasStockIssue ? (
                            <span className={`${styles.pill} ${styles.pillAmber}`}>
                              Stock bajo
                            </span>
                          ) : (
                            <span className={`${styles.pill} ${styles.pillGreen}`}>Disponible</span>
                          )}

                          {row.hasExpiryIssue && (
                            <span
                              className={`${styles.pill} ${
                                row.hasExpiredLot ? styles.pillRed : styles.pillAmber
                              }`}
                            >
                              {row.hasExpiredLot ? "Lote vencido" : "Lote por vencer"}
                            </span>
                          )}
                        </div>
                      </td>
                      <td data-label="Ubicación">
                        {row.locationCount === 0 ? (
                          <span style={{ color: "#64748b", fontSize: "0.82rem" }}>
                            Sin existencias
                          </span>
                        ) : (
                          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                            <span className={`${styles.pill} ${styles.pillBlue}`}>
                              {row.locationCount}{" "}
                              {row.locationCount === 1 ? "ubicación" : "ubicaciones"}
                            </span>
                            {row.lotCount > 0 && (
                              <span className={`${styles.pill} ${styles.pillNeutral}`}>
                                {row.lotCount} {row.lotCount === 1 ? "lote" : "lotes"}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td data-label="Disponible" style={{ fontWeight: 700 }}>
                        {row.totalAvailable} {product.unitOfMeasure}
                      </td>
                      <td data-label="Valor">{formatCOP(row.totalValue)}</td>
                      <td data-wide style={{ textAlign: "right" }}>
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          style={{ minHeight: 34, padding: "0 12px", fontSize: "0.8rem" }}
                          onClick={(e) => {
                            e.stopPropagation();
                            setInspectingProductId(product.id);
                          }}
                        >
                          <Eye size={14} /> Ver detalle
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* TAB 2: ALERTAS */}
      {activeTab === "alerts" && (
        <div className={styles.alertGrid}>
          <div className={styles.alertCard}>
            <div className={styles.sectionHeader}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700 }}>
                <AlertTriangle size={17} color="#b45309" />
                <span>Stock bajo o agotado ({snapshot.alerts.stockAlerts.length})</span>
              </div>
              <button
                type="button"
                className={styles.secondaryBtn}
                style={{ minHeight: 32, padding: "0 10px", fontSize: "0.78rem" }}
                onClick={() => setSettingsState({ open: true, tab: "alerts" })}
              >
                Configurar mínimos
              </button>
            </div>

            {snapshot.alerts.stockAlerts.length === 0 ? (
              <div className={styles.emptyBox}>
                Todos tus productos controlados tienen existencias por encima del mínimo.
              </div>
            ) : (
              <div>
                {snapshot.alerts.stockAlerts.map((alert) => (
                  <div key={alert.id} className={styles.alertRow}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <span
                          className={`${styles.pill} ${
                            alert.severity === "CRITICAL" ? styles.pillRed : styles.pillAmber
                          }`}
                        >
                          {alert.title}
                        </span>
                        <strong style={{ fontSize: "0.88rem" }}>{alert.productName}</strong>
                      </div>
                      <div style={{ fontSize: "0.78rem", color: "#475569", marginTop: 4 }}>
                        {alert.internalCode} · {alert.description}
                      </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        style={{ minHeight: 32, padding: "0 10px", fontSize: "0.78rem" }}
                        onClick={() => setInspectingProductId(alert.productId)}
                      >
                        Ver detalle
                      </button>
                      <button
                        type="button"
                        className={styles.primaryBtn}
                        style={{ minHeight: 32, padding: "0 12px", fontSize: "0.78rem" }}
                        onClick={() =>
                          setMovementModal({
                            open: true,
                            mode: "IN",
                            variantId: alert.variantId,
                          })
                        }
                      >
                        + Reponer
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className={styles.alertCard}>
            <div className={styles.sectionHeader}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700 }}>
                <Bell size={17} color="#991b1b" />
                <span>Lotes vencidos o por vencer ({snapshot.alerts.expiryAlerts.length})</span>
              </div>
              <button
                type="button"
                className={styles.secondaryBtn}
                style={{ minHeight: 32, padding: "0 10px", fontSize: "0.78rem" }}
                onClick={() => setSettingsState({ open: true, tab: "alerts" })}
              >
                Configurar días
              </button>
            </div>

            {snapshot.alerts.expiryAlerts.length === 0 ? (
              <div className={styles.emptyBox}>
                No tienes lotes vencidos ni próximos a vencer en los próximos{" "}
                {snapshot.alerts.rule.expiryWarningDays} días.
              </div>
            ) : (
              <div>
                {snapshot.alerts.expiryAlerts.map((alert) => (
                  <div key={alert.id} className={styles.alertRow}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <span
                          className={`${styles.pill} ${
                            alert.severity === "CRITICAL" ? styles.pillRed : styles.pillAmber
                          }`}
                        >
                          {alert.title}
                        </span>
                        <strong style={{ fontSize: "0.88rem" }}>{alert.productName}</strong>
                      </div>
                      <div style={{ fontSize: "0.78rem", color: "#475569", marginTop: 4 }}>
                        {alert.description}
                        {alert.locationCode ? ` · Ubicación ${alert.locationCode}` : ""}
                      </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        style={{ minHeight: 32, padding: "0 10px", fontSize: "0.78rem" }}
                        onClick={() => setInspectingProductId(alert.productId)}
                      >
                        Ver detalle
                      </button>
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        style={{ minHeight: 32, padding: "0 12px", fontSize: "0.78rem" }}
                        onClick={() =>
                          setMovementModal({
                            open: true,
                            mode: "OUT",
                            variantId: alert.variantId,
                            locationId: alert.locationId ?? undefined,
                            lotId: alert.lotId ?? undefined,
                          })
                        }
                      >
                        Dar de baja
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: HISTORIAL Y CONTEOS */}
      {activeTab === "history" && (
        <div className={styles.card}>
          <div className={styles.sectionHeader}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                className={`${styles.tabBtn} ${
                  historyMode === "movements" ? styles.tabBtnActive : ""
                }`}
                onClick={() => setHistoryMode("movements")}
              >
                <History size={14} /> Movimientos recientes
              </button>
              <button
                type="button"
                className={`${styles.tabBtn} ${
                  historyMode === "counts" ? styles.tabBtnActive : ""
                }`}
                onClick={() => setHistoryMode("counts")}
              >
                <ClipboardCheck size={14} /> Conteos físicos ({snapshot.counts.length})
              </button>
            </div>

            {historyMode === "movements" ? (
              <input
                type="search"
                className={styles.searchInput}
                placeholder="Filtrar historial por producto, lote o nota..."
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
              />
            ) : (
              !activeCountSession && (
                <button
                  type="button"
                  className={styles.primaryBtn}
                  disabled={!selectedWarehouse}
                  onClick={() => setIsCountModalOpen(true)}
                >
                  <Plus size={15} /> Nuevo conteo físico
                </button>
              )
            )}
          </div>

          {historyMode === "movements" ? (
            filteredMovements.length === 0 ? (
              <div className={styles.emptyBox}>
                {snapshot.movements.length === 0
                  ? "Aún no hay movimientos registrados."
                  : "Ningún movimiento coincide con tu búsqueda."}
              </div>
            ) : (
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Tipo / Motivo</th>
                    <th>Producto</th>
                    <th>Lote</th>
                    <th>Cantidad</th>
                    <th>Saldo final</th>
                    <th>Nota</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMovements.map((m) => {
                    const info = variantInfoMap.get(m.variantId);
                    const isPositive = m.quantityDelta >= 0;
                    return (
                      <tr key={m.id}>
                        <td style={{ fontSize: "0.78rem", color: "#475569" }}>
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
                          <div style={{ fontSize: "0.73rem", color: "#475569", marginTop: 2 }}>
                            {REASON_CODE_LABELS[m.reasonCode] ?? m.reasonCode}
                          </div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 600 }}>{info?.productName ?? m.variantId}</div>
                          <div className={styles.mono} style={{ color: "#475569" }}>
                            {info?.sku ?? ""}
                          </div>
                        </td>
                        <td className={styles.mono}>{m.lotNumber ?? "—"}</td>
                        <td
                          style={{
                            fontWeight: 700,
                            color: isPositive ? "#166534" : "#991b1b",
                          }}
                        >
                          {isPositive ? `+${m.quantityDelta}` : m.quantityDelta}
                        </td>
                        <td style={{ fontWeight: 600 }}>{m.balanceAfter}</td>
                        <td style={{ color: "#475569", fontSize: "0.8rem" }}>{m.note || "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )
          ) : activeCountSession ? (
            <div style={{ padding: 18, display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
                <div>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    style={{ marginBottom: 8 }}
                    onClick={() => setActiveCountSession(null)}
                  >
                    ← Volver a conteos
                  </button>
                  <h3 style={{ margin: 0, fontSize: "1.05rem" }}>{activeCountSession.title}</h3>
                  <span style={{ fontSize: "0.8rem", color: "#475569" }}>
                    {activeCountSession.status === "RECONCILED" ? "Aplicado" : "Abierto"} ·{" "}
                    {activeCountSession.blindCount ? "Conteo a ciegas" : "Mostrando esperado"}
                  </span>
                </div>

                {activeCountSession.status === "OPEN" && (
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      disabled={isPending}
                      onClick={handleSaveCountLines}
                    >
                      Guardar conteo
                    </button>
                    <button
                      type="button"
                      className={styles.primaryBtn}
                      disabled={isPending}
                      onClick={() => setReconcileConfirmOpen(true)}
                    >
                      Aplicar diferencias
                    </button>
                  </div>
                )}
              </div>

              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Ubicación</th>
                    <th>Producto</th>
                    <th>Lote</th>
                    {(!activeCountSession.blindCount ||
                      activeCountSession.status !== "OPEN") && <th>Esperado</th>}
                    <th>Contado</th>
                    {(!activeCountSession.blindCount ||
                      activeCountSession.status !== "OPEN") && <th>Diferencia</th>}
                  </tr>
                </thead>
                <tbody>
                  {activeCountSession.lines.map((line) => {
                    const info = variantInfoMap.get(line.variantId);
                    const loc = locationMap.get(line.locationId);
                    const key = `${line.locationId}|${line.variantId}|${line.lotId ?? ""}`;
                    const inputVal =
                      countDraftQty[key] ??
                      (line.countedQty !== null ? String(line.countedQty) : "");

                    return (
                      <tr key={line.id}>
                        <td className={styles.mono}>{loc?.code ?? "GENERAL"}</td>
                        <td>
                          <div style={{ fontWeight: 600 }}>{info?.productName ?? line.variantId}</div>
                          <div className={styles.mono} style={{ color: "#475569" }}>
                            {info?.sku ?? ""}
                          </div>
                        </td>
                        <td className={styles.mono}>{line.lotNumber ?? "—"}</td>
                        {(!activeCountSession.blindCount ||
                          activeCountSession.status !== "OPEN") && (
                          <td>{line.expectedQty ?? "—"}</td>
                        )}
                        <td>
                          {activeCountSession.status === "OPEN" ? (
                            <input
                              type="number"
                              min="0"
                              step="any"
                              className={modalStyles.input}
                              style={{ maxWidth: 120 }}
                              value={inputVal}
                              onChange={(e) =>
                                setCountDraftQty((prev) => ({ ...prev, [key]: e.target.value }))
                              }
                            />
                          ) : (
                            line.countedQty ?? "—"
                          )}
                        </td>
                        {(!activeCountSession.blindCount ||
                          activeCountSession.status !== "OPEN") && (
                          <td style={{ fontWeight: 700 }}>{line.varianceQty ?? "—"}</td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : snapshot.counts.length === 0 ? (
            <div className={styles.emptyBox}>
              Aún no has realizado conteos físicos. Úsalos para cuadrar el inventario real con el sistema.
            </div>
          ) : (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Nombre del conteo</th>
                  <th>Modalidad</th>
                  <th>Productos incluidos</th>
                  <th>Estado</th>
                  <th style={{ textAlign: "right" }}>Acción</th>
                </tr>
              </thead>
              <tbody>
                {snapshot.counts.map((cs) => (
                  <tr key={cs.id}>
                    <td style={{ fontWeight: 600 }}>{cs.title}</td>
                    <td>{cs.blindCount ? "A ciegas" : "Asistido"}</td>
                    <td>{cs.lines.length}</td>
                    <td>
                      <span
                        className={`${styles.pill} ${
                          cs.status === "RECONCILED" ? styles.pillGreen : styles.pillBlue
                        }`}
                      >
                        {cs.status === "RECONCILED" ? "Aplicado" : "Abierto"}
                      </span>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        onClick={() => setActiveCountSession(cs)}
                      >
                        Abrir
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      <InventoryReferenceDrawer
        open={Boolean(inspectingProduct)}
        hasModalAbove={movementModal.open}
        onClose={() => setInspectingProductId(null)}
        product={inspectingProduct}
        balances={snapshot.balances}
        movements={snapshot.movements}
        locations={snapshot.locations}
        referenceNowMs={referenceNowMs}
        isSavingConfig={
          inspectingProduct ? isKeyPending(`prod-config:${inspectingProduct.id}`) : false
        }
        onSaveProductConfig={handleSaveProductConfig}
        onStartMovement={({ mode, variantId, locationId, lotId }) =>
          setMovementModal({
            open: true,
            mode,
            variantId,
            locationId,
            lotId,
          })
        }
      />

      <InventoryMovementModal
        open={movementModal.open}
        mode={movementModal.mode}
        onClose={() => setMovementModal((prev) => ({ ...prev, open: false }))}
        products={localProducts}
        warehouses={snapshot.warehouses}
        selectedWarehouseId={selectedWarehouse?.id ?? ""}
        locations={snapshot.locations}
        balances={snapshot.balances}
        presetVariantId={movementModal.variantId}
        presetLocationId={movementModal.locationId}
        presetLotId={movementModal.lotId}
        onSuccess={() => reloadSnapshot()}
      />

      <InventorySettingsDrawer
        open={settingsState.open}
        initialTab={settingsState.tab}
        onClose={() => setSettingsState((prev) => ({ ...prev, open: false }))}
        warehouses={snapshot.warehouses}
        selectedWarehouse={selectedWarehouse}
        locations={snapshot.locations}
        alertRule={snapshot.alerts.rule}
        onWarehouseCreated={async (wh) => {
          setSelectedWarehouseId(wh.id);
          await reloadSnapshot(wh.id);
        }}
        onRefresh={() => reloadSnapshot()}
      />

      {isCountModalOpen && (
        <div className={modalStyles.backdrop}>
          <div
            className={`${modalStyles.modal} ${modalStyles.modalCompact}`}
            role="dialog"
            aria-modal="true"
            aria-label="Nuevo conteo físico"
          >
            <div className={modalStyles.header}>
              <div>
                <h2 className={modalStyles.title}>Nuevo conteo físico</h2>
                <p className={modalStyles.subtitle}>
                  Compara las unidades reales de tu negocio contra el sistema.
                </p>
              </div>
              <button
                type="button"
                className={modalStyles.closeBtn}
                aria-label="Cerrar"
                onClick={() => setIsCountModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateCount}>
              <div className={modalStyles.body}>
                <div className={modalStyles.field}>
                  <label className={modalStyles.label}>Nombre del conteo</label>
                  <input
                    className={modalStyles.input}
                    placeholder="Ej. Conteo fin de mes"
                    value={countTitle}
                    onChange={(e) => setCountTitle(e.target.value)}
                    required
                  />
                </div>
                <label className={modalStyles.toggleRow}>
                  <div>
                    <div className={modalStyles.toggleLabel}>Conteo a ciegas</div>
                    <div className={modalStyles.toggleDesc}>
                      Oculta las cantidades del sistema mientras cuentas.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={countBlind}
                    onChange={(e) => setCountBlind(e.target.checked)}
                  />
                </label>
              </div>
              <div className={modalStyles.footer}>
                <button
                  type="button"
                  className={modalStyles.secondaryBtn}
                  onClick={() => setIsCountModalOpen(false)}
                >
                  Cancelar
                </button>
                <button type="submit" className={modalStyles.primaryBtn} disabled={isPending}>
                  Iniciar conteo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmationModal
        isOpen={reconcileConfirmOpen}
        onClose={() => setReconcileConfirmOpen(false)}
        onConfirm={handleReconcileCountConfirmed}
        title="¿Aplicar diferencias del conteo?"
        message={
          countVariancesCount > 0
            ? `Se ajustarán automáticamente las existencias de ${countVariancesCount} ${
                countVariancesCount === 1 ? "línea con diferencia" : "líneas con diferencia"
              } y el conteo quedará cerrado.`
            : "No se detectaron diferencias en las líneas guardadas, pero el conteo quedará cerrado definitivamente."
        }
        confirmText="Sí, aplicar diferencias"
        cancelText="Volver"
        variant="warning"
        isLoading={isPending}
      />
    </div>
  );
}
