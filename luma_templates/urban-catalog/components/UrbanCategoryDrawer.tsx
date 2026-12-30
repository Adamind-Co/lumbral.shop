"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import {
  ChevronDown,
  ChevronRight,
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
import { UrbanHoursDisclosure } from "./UrbanHoursDisclosure";
import { useIsStoreOpen } from "../../shared/useStoreStatus";
import styles from "./UrbanCatalogTemplate.module.css";

gsap.registerPlugin(useGSAP);

interface UrbanCategoryDrawerProps {
  tenantKey: string;
  tenant: LumaTenantContext;
  categories: LumaCatalogCategory[];
  primaryColor: string;
  catalogAnchorId?: string;
  motionLevel?: string;
  isPreview?: boolean;
}

/**
 * Menú hamburguesa lateral con animación GSAP, categorías y subcategorías desplegables
 * y consulta discreta de horarios.
 */
export function UrbanCategoryDrawer({
  tenantKey,
  tenant,
  categories,
  primaryColor,
  catalogAnchorId = "uc-catalog",
  motionLevel = "subtle",
  isPreview = false,
}: UrbanCategoryDrawerProps) {
  const isStoreOpen = useIsStoreOpen(tenant);
  const [open, setOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [expandedCatIds, setExpandedCatIds] = useState<Record<string, boolean>>({});
  const { selectedCategoryId, selectedSubcategoryId } = useCatalogFilterStore(tenantKey);

  const backdropRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  const { contextSafe } = useGSAP(
    () => {
      if (!open || !backdropRef.current || !panelRef.current) return;

      const backdrop = backdropRef.current;
      const panel = panelRef.current;
      const items = panel.querySelectorAll<HTMLElement>("[data-drawer-item]");

      if (motionLevel === "none" || typeof window.matchMedia !== "function") {
        gsap.set([backdrop, panel, items], { clearProps: "all" });
        return;
      }

      const mm = gsap.matchMedia();
      mm.add(
        {
          reduceMotion: "(prefers-reduced-motion: reduce)",
          allowMotion: "(prefers-reduced-motion: no-preference)",
        },
        (context) => {
          const reduce = context.conditions?.reduceMotion;
          if (reduce) {
            gsap.set([backdrop, panel, items], { clearProps: "all" });
            return;
          }

          const tl = gsap.timeline({ defaults: { overwrite: "auto" } });
          tl.fromTo(
            backdrop,
            { autoAlpha: 0 },
            { autoAlpha: 1, duration: 0.22, ease: "power2.out" }
          )
            .fromTo(
              panel,
              { xPercent: -100 },
              {
                xPercent: 0,
                duration: 0.34,
                ease: "power3.out",
                clearProps: "transform",
              },
              0
            )
            .fromTo(
              items,
              { autoAlpha: 0, x: -12 },
              {
                autoAlpha: 1,
                x: 0,
                duration: 0.24,
                stagger: 0.03,
                ease: "power2.out",
                clearProps: "opacity,visibility,transform",
              },
              0.1
            );
        }
      );

      return () => mm.revert();
    },
    { dependencies: [open, motionLevel], revertOnUpdate: true }
  );

  const closeDrawer = useCallback(
    (onAfterClose?: () => void) => {
      if (isClosing) return;

      const finish = () => {
        setIsClosing(false);
        setOpen(false);
        onAfterClose?.();
      };

      const prefersReduced =
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      if (
        motionLevel === "none" ||
        prefersReduced ||
        !backdropRef.current ||
        !panelRef.current
      ) {
        finish();
        return;
      }

      setIsClosing(true);
      contextSafe(() => {
        const tl = gsap.timeline({
          onComplete: finish,
        });
        tl.to(panelRef.current, {
          xPercent: -100,
          duration: 0.22,
          ease: "power2.in",
        }).to(
          backdropRef.current,
          {
            autoAlpha: 0,
            duration: 0.2,
            ease: "power2.in",
          },
          0
        );
      })();
    },
    [contextSafe, isClosing, motionLevel]
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeDrawer();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, closeDrawer]);

  const toggleExpand = (catId: string) => {
    setExpandedCatIds((prev) => ({ ...prev, [catId]: !prev[catId] }));
  };

  const handleSelect = (catId: string, subId = "all") => {
    setCatalogCategory(tenantKey, catId, subId);
    closeDrawer(() => {
      if (!isPreview && typeof document !== "undefined") {
        const target = document.getElementById(catalogAnchorId);
        target?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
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
            ref={backdropRef}
            className={styles.drawerBackdrop}
            role="dialog"
            aria-modal="true"
            aria-label={`Menú de ${tenant.name}`}
            onClick={() => closeDrawer()}
          >
            <aside
              ref={panelRef}
              className={styles.drawerPanel}
              onClick={(e) => e.stopPropagation()}
            >
              <div className={styles.drawerHeader}>
                <div className={styles.drawerBrand}>
                  <span className={styles.drawerBrandName}>{tenant.name}</span>
                  <span
                    className={styles.drawerStatusDot}
                    style={{
                      background: isStoreOpen ? "#16A34A" : "#64748B",
                    }}
                  >
                    {isStoreOpen ? "Abierto" : "Cerrado"}
                  </span>
                </div>
                <button
                  type="button"
                  className={styles.drawerCloseBtn}
                  aria-label="Cerrar menú"
                  onClick={() => closeDrawer()}
                >
                  <X size={20} strokeWidth={1.75} />
                </button>
              </div>

              <div className={styles.drawerBody}>
                <button
                  type="button"
                  data-drawer-item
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

                <div className={styles.drawerSectionLabel} data-drawer-item>
                  CATEGORÍAS
                </div>

                <nav className={styles.drawerNav} aria-label="Categorías del catálogo">
                  {categories.map((cat) => {
                    const subs = cat.subcategories ?? [];
                    const hasSubs = subs.length > 0;
                    const isExpanded = Boolean(expandedCatIds[cat.id]);
                    const isActiveCat = selectedCategoryId === cat.id;

                    return (
                      <div key={cat.id} className={styles.drawerCatGroup} data-drawer-item>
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
                  <div className={styles.drawerInfoBox} data-drawer-item>
                    {fullAddress && (
                      <div className={styles.drawerInfoRow}>
                        <MapPin size={14} />
                        <span>{fullAddress}</span>
                      </div>
                    )}
                    <UrbanHoursDisclosure hoursRows={hoursRows} variant="drawer" />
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
