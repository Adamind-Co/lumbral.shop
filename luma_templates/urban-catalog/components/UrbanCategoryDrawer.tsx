"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  ChevronDown,
  ChevronRight,
  Clock,
  MapPin,
  Menu,
  MessageCircle,
  X,
} from "lucide-react";
import {
  setCatalogCategory,
  useCatalogFilterStore,
} from "@/lib/storefront/core/catalog-filter-store";
import type { LumaCatalogCategory, LumaTenantContext } from "../../contracts";
import { formatBusinessHoursList } from "../utils/formatHours";
import styles from "./UrbanCatalogTemplate.module.css";

interface UrbanCategoryDrawerProps {
  tenantKey: string;
  tenant: LumaTenantContext;
  categories: LumaCatalogCategory[];
  primaryColor: string;
  catalogAnchorId?: string;
  isPreview?: boolean;
}

/**
 * Menú hamburguesa lateral con listado de categorías y subcategorías desplegables.
 * Filtra el catálogo en 1 toque y muestra información operativa de la tienda.
 */
export function UrbanCategoryDrawer({
  tenantKey,
  tenant,
  categories,
  primaryColor,
  catalogAnchorId = "uc-catalog",
  isPreview = false,
}: UrbanCategoryDrawerProps) {
  const [open, setOpen] = useState(false);
  const [expandedCatIds, setExpandedCatIds] = useState<Record<string, boolean>>({});
  const { selectedCategoryId, selectedSubcategoryId } = useCatalogFilterStore(tenantKey);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const toggleExpand = (catId: string) => {
    setExpandedCatIds((prev) => ({ ...prev, [catId]: !prev[catId] }));
  };

  const handleSelect = (catId: string, subId = "all") => {
    setCatalogCategory(tenantKey, catId, subId);
    setOpen(false);
    if (!isPreview && typeof document !== "undefined") {
      const target = document.getElementById(catalogAnchorId);
      target?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const hoursRows = formatBusinessHoursList(tenant.businessHours);
  const fullAddress = [tenant.address, tenant.city].filter(Boolean).join(", ");

  return (
    <>
      <button
        type="button"
        className={styles.iconBtn}
        aria-label="Abrir menú de categorías"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <Menu size={20} strokeWidth={1.75} />
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className={styles.drawerBackdrop}
            role="dialog"
            aria-modal="true"
            aria-label={`Menú de ${tenant.name}`}
            onClick={() => setOpen(false)}
          >
          <aside
            className={styles.drawerPanel}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.drawerHeader}>
              <div className={styles.drawerBrand}>
                <span className={styles.drawerBrandName}>{tenant.name}</span>
                <span
                  className={styles.drawerStatusDot}
                  style={{
                    background: tenant.isStoreOpen ? "#16A34A" : "#64748B",
                  }}
                >
                  {tenant.isStoreOpen ? "Abierto" : "Cerrado"}
                </span>
              </div>
              <button
                type="button"
                className={styles.drawerCloseBtn}
                aria-label="Cerrar menú"
                onClick={() => setOpen(false)}
              >
                <X size={20} strokeWidth={1.75} />
              </button>
            </div>

            <div className={styles.drawerBody}>
              <button
                type="button"
                className={`${styles.drawerAllBtn} ${
                  selectedCategoryId === "all" ? styles.drawerAllBtnActive : ""
                }`}
                style={
                  selectedCategoryId === "all"
                    ? { borderColor: primaryColor }
                    : undefined
                }
                onClick={() => handleSelect("all", "all")}
              >
                <span>VER TODO EL CATÁLOGO</span>
                <ChevronRight size={16} />
              </button>

              <div className={styles.drawerSectionLabel}>CATEGORÍAS</div>

              <nav className={styles.drawerNav} aria-label="Categorías del catálogo">
                {categories.map((cat) => {
                  const subs = cat.subcategories ?? [];
                  const hasSubs = subs.length > 0;
                  const isExpanded = Boolean(expandedCatIds[cat.id]);
                  const isActiveCat = selectedCategoryId === cat.id;

                  return (
                    <div key={cat.id} className={styles.drawerCatGroup}>
                      <div className={styles.drawerCatRow}>
                        <button
                          type="button"
                          className={`${styles.drawerCatBtn} ${
                            isActiveCat ? styles.drawerCatBtnActive : ""
                          }`}
                          onClick={() => {
                            if (hasSubs) {
                              toggleExpand(cat.id);
                            } else {
                              handleSelect(cat.id, "all");
                            }
                          }}
                        >
                          <span className={styles.drawerCatName}>{cat.name}</span>
                          {!hasSubs && (
                            <span className={styles.drawerCatCount}>
                              {cat.items.length}
                            </span>
                          )}
                        </button>

                        {hasSubs && (
                          <button
                            type="button"
                            className={styles.drawerExpandBtn}
                            aria-label={
                              isExpanded
                                ? `Contraer ${cat.name}`
                                : `Expandir ${cat.name}`
                            }
                            aria-expanded={isExpanded}
                            onClick={() => toggleExpand(cat.id)}
                          >
                            <ChevronDown
                              size={17}
                              className={
                                isExpanded ? styles.chevronRotated : styles.chevronIdle
                              }
                            />
                          </button>
                        )}
                      </div>

                      {hasSubs && isExpanded && (
                        <div className={styles.drawerSubList}>
                          <button
                            type="button"
                            className={`${styles.drawerSubBtn} ${
                              isActiveCat && selectedSubcategoryId === "all"
                                ? styles.drawerSubBtnActive
                                : ""
                            }`}
                            onClick={() => handleSelect(cat.id, "all")}
                          >
                            Todo en {cat.name}
                          </button>
                          {subs.map((sub) => {
                            const isSubActive =
                              isActiveCat && selectedSubcategoryId === sub.id;
                            return (
                              <button
                                key={sub.id}
                                type="button"
                                className={`${styles.drawerSubBtn} ${
                                  isSubActive ? styles.drawerSubBtnActive : ""
                                }`}
                                onClick={() => handleSelect(cat.id, sub.id)}
                              >
                                <span>{sub.name}</span>
                                <span className={styles.drawerSubCount}>
                                  {sub.items.length}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </nav>

              {(fullAddress || hoursRows.length > 0 || tenant.whatsappUrl) && (
                <div className={styles.drawerInfoBox}>
                  {fullAddress && (
                    <div className={styles.drawerInfoRow}>
                      <MapPin size={14} />
                      <span>{fullAddress}</span>
                    </div>
                  )}
                  {hoursRows.length > 0 && (
                    <div className={styles.drawerHoursWrap}>
                      <div className={styles.drawerInfoRow}>
                        <Clock size={14} />
                        <span>Horarios de atención</span>
                      </div>
                      <div className={styles.drawerHoursGrid}>
                        {hoursRows.map((row) => (
                          <div key={row.dayLabel} className={styles.drawerHourItem}>
                            <span>{row.dayLabel}</span>
                            <span>{row.hoursLabel}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {tenant.whatsappUrl && !isPreview && (
                    <a
                      href={tenant.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.drawerWhatsappBtn}
                    >
                      <MessageCircle size={15} />
                      <span>Escribir por WhatsApp</span>
                    </a>
                  )}
                </div>
              )}
            </div>
          </aside>
        </div>,
          document.body
        )}
    </>
  );
}
