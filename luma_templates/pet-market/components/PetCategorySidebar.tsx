"use client";

import React, { useEffect, useRef } from "react";
import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { ChevronRight, LayoutGrid, MessageCircle, X } from "lucide-react";
import type { MotionLevel } from "@/lib/types/landing";
import type { LumaCatalogCategory } from "../../contracts";
import { getCategoryItemCount } from "../utils/pet-mapping";
import styles from "./PetMarketTemplate.module.css";

gsap.registerPlugin(useGSAP);

interface PetCategorySidebarProps {
  isOpen: boolean;
  onClose: () => void;
  storeName: string;
  categories: LumaCatalogCategory[];
  totalCount: number;
  selectedCategoryId: string;
  selectedSubcategoryId: string;
  whatsappUrl?: string | null;
  motionLevel?: MotionLevel;
  onSelect: (categoryId: string, subcategoryId: string) => void;
}

export function PetCategorySidebar({
  isOpen,
  onClose,
  storeName,
  categories,
  totalCount,
  selectedCategoryId,
  selectedSubcategoryId,
  whatsappUrl,
  motionLevel = "subtle",
  onSelect,
}: PetCategorySidebarProps) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useGSAP(
    () => {
      if (
        !isOpen ||
        !drawerRef.current ||
        motionLevel === "none" ||
        typeof window.matchMedia !== "function"
      ) {
        return;
      }
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        if (overlayRef.current) {
          gsap.fromTo(
            overlayRef.current,
            { opacity: 0 },
            { opacity: 1, duration: 0.2, ease: "power2.out", clearProps: "opacity" }
          );
        }
        gsap.fromTo(
          drawerRef.current,
          { xPercent: -100 },
          { xPercent: 0, duration: 0.26, ease: "power3.out", clearProps: "transform" }
        );
        if (navRef.current && navRef.current.children.length > 0) {
          gsap.fromTo(
            navRef.current.children,
            { x: -8, autoAlpha: 0 },
            {
              x: 0,
              autoAlpha: 1,
              duration: 0.22,
              stagger: 0.025,
              ease: "power2.out",
              clearProps: "transform,opacity,visibility",
            }
          );
        }
      });
      return () => mm.revert();
    },
    { scope: overlayRef, dependencies: [isOpen, motionLevel], revertOnUpdate: true }
  );

  useEffect(() => {
    if (!isOpen) return;
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      ref={overlayRef}
      className={styles.sidebarOverlay}
      role="dialog"
      aria-modal="true"
      aria-label={`Categorías de ${storeName}`}
      onClick={onClose}
    >
      <aside
        id="pt-category-sidebar"
        ref={drawerRef}
        className={styles.sidebarDrawer}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.sidebarHeader}>
          <div className={styles.sidebarHeaderMeta}>
            <span className={styles.sidebarStoreHint}>{storeName}</span>
            <h2 className={styles.sidebarTitle}>Explorar categorías</h2>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className={styles.sidebarCloseBtn}
            aria-label="Cerrar menú de categorías"
            onClick={onClose}
          >
            <X size={20} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <nav
          ref={navRef}
          className={styles.sidebarNav}
          aria-label="Todas las categorías y subcategorías"
        >
          <button
            type="button"
            className={`${styles.sidebarItem} ${
              selectedCategoryId === "all" ? styles.sidebarItemActive : ""
            }`}
            onClick={() => {
              onSelect("all", "all");
              onClose();
            }}
          >
            <span className={styles.sidebarItemLead}>
              <span className={styles.sidebarIconBox} aria-hidden="true">
                <LayoutGrid size={17} strokeWidth={1.85} />
              </span>
              <span>Todo el catálogo</span>
            </span>
            <span className={styles.sidebarCount}>{totalCount}</span>
          </button>

          {categories.map((cat) => {
            const catCount = getCategoryItemCount(cat);
            const isCatSelected =
              selectedCategoryId === cat.id && selectedSubcategoryId === "all";
            const subs = (cat.subcategories ?? []).filter((s) => s.items.length > 0);

            return (
              <div key={cat.id} className={styles.sidebarGroup}>
                <button
                  type="button"
                  className={`${styles.sidebarItem} ${
                    isCatSelected ? styles.sidebarItemActive : ""
                  }`}
                  onClick={() => {
                    onSelect(cat.id, "all");
                    onClose();
                  }}
                >
                  <span className={styles.sidebarItemLead}>
                    {cat.imageUrl ? (
                      <span className={styles.sidebarThumb}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={cat.imageUrl}
                          alt=""
                          width={36}
                          height={36}
                          className={styles.sidebarThumbImg}
                        />
                      </span>
                    ) : (
                      <span className={styles.sidebarIconBox} aria-hidden="true">
                        {cat.name.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                    <span>{cat.name}</span>
                  </span>
                  <span className={styles.sidebarCount}>{catCount}</span>
                </button>

                {subs.length > 0 && (
                  <div className={styles.sidebarSubList}>
                    {subs.map((sub) => {
                      const isSubSelected =
                        selectedCategoryId === cat.id &&
                        selectedSubcategoryId === sub.id;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          className={`${styles.sidebarSubItem} ${
                            isSubSelected ? styles.sidebarSubItemActive : ""
                          }`}
                          onClick={() => {
                            onSelect(cat.id, sub.id);
                            onClose();
                          }}
                        >
                          <ChevronRight size={15} strokeWidth={2} aria-hidden="true" />
                          <span>{sub.name}</span>
                          <span className={styles.sidebarCount}>{sub.items.length}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {whatsappUrl && (
          <div className={styles.sidebarFooter}>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.sidebarHelpBtn}
            >
              <MessageCircle size={17} strokeWidth={2} aria-hidden="true" />
              <span>¿Necesitas ayuda? Escríbenos</span>
            </a>
          </div>
        )}
      </aside>
    </div>
  );
}
