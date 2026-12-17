"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { ChevronLeft, ChevronRight, Menu, Search, X } from "lucide-react";
import {
  setCatalogCategory,
  setCatalogSearchResults,
  useCatalogFilterStore,
} from "@/lib/storefront/core/catalog-filter-store";
import { SearchBarIsland } from "../../shared/islands/CatalogFilterIsland";
import type { LumaCatalogCategory } from "../../contracts";
import type { LandingSlide } from "@/lib/types/landing";
import { withStorefrontMotion } from "../../shared/ViewportMotion";
import { useBoutiquePhotoMotion } from "./BoutiqueMotion";
import styles from "./BoutiqueMinimalTemplate.module.css";

function scrollToSection(id: string) {
  const target = document.getElementById(id);
  if (!target) return;
  const motion = document.querySelector<HTMLElement>('[data-template="boutique-minimal"]')?.dataset.lumaMotion;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ behavior: motion === "none" || reduced ? "auto" : "smooth" });
}

interface BoutiqueHeaderControlsProps {
  tenantKey: string;
  tenantSlug: string;
  categories: LumaCatalogCategory[];
  primaryColor: string;
  isPreview?: boolean;
  showCatalog: boolean;
  motionLevel: string;
}

export function BoutiqueHeaderSearchToggle({
  tenantKey,
  tenantSlug,
  categories,
  primaryColor,
  isPreview = false,
  showCatalog,
  motionLevel,
}: BoutiqueHeaderControlsProps) {
  const [searchOpen, setSearchOpen] = useState(false);

  return (
    <>
      <div className={styles.headerLeft}>
        {showCatalog && (
          <BoutiqueSidebar title="Colecciones" motionLevel={motionLevel}>
            {(close) => (
              <nav className={styles.sidebarCategories} aria-label="Categorías" data-boutique-menu>
                {[{ id: "all", name: "Ver todo" }, ...categories].map((category) => (
                  <button key={category.id} type="button" className={styles.sidebarCategory}
                    onClick={() => {
                      setCatalogCategory(tenantKey, category.id, "all");
                      close();
                      scrollToSection("bm-products");
                    }}>
                    {category.name}
                  </button>
                ))}
              </nav>
            )}
          </BoutiqueSidebar>
        )}
        <button
          type="button"
          className={styles.iconBtn}
          aria-label="Buscar"
          onClick={() => setSearchOpen((prev) => !prev)}
        >
          {searchOpen ? <X size={19} strokeWidth={1.75} /> : <Search size={19} strokeWidth={1.75} />}
        </button>
      </div>

      {searchOpen && (
        <div className={styles.searchBar} style={{ gridColumn: "1 / -1", order: 10 }}>
          <div style={{ flex: 1 }}>
            <SearchBarIsland
              tenantKey={tenantKey}
              tenantSlug={tenantSlug}
              categories={categories}
              primaryColor={primaryColor}
              isPreview={isPreview}
            />
          </div>
        </div>
      )}
    </>
  );
}

export function BoutiqueSidebar({
  title,
  motionLevel,
  children,
}: {
  title: string;
  motionLevel: string;
  children: (close: () => void) => React.ReactNode;
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  useGSAP(() => {
    const target = panel.current;
    if (!open || !target) return;

    return withStorefrontMotion(motionLevel, () => {
      const links = Array.from(target.querySelectorAll("[data-boutique-menu] > *")).slice(0, 8);
      const timeline = gsap.timeline({ defaults: { ease: "power2.out" } });
      timeline.fromTo(target, { x: -20, opacity: 0.82 }, {
        x: 0,
        opacity: 1,
        duration: motionLevel === "expressive" ? 0.3 : 0.22,
        clearProps: "opacity,transform",
      });
      if (links.length > 0) {
        timeline.fromTo(links, { x: -5, opacity: 0.78 }, {
          x: 0,
          opacity: 1,
          duration: 0.2,
          stagger: { amount: 0.08 },
          clearProps: "opacity,transform",
        }, 0.045);
      }
    });
  }, { scope: dialog, dependencies: [open, motionLevel], revertOnUpdate: true });

  return (
    <>
      <button type="button" className={styles.iconBtn} aria-label="Abrir menú"
        aria-haspopup="dialog" aria-expanded={open} aria-controls={id}
        onClick={() => setOpen(true)}>
        <Menu size={20} strokeWidth={1.75} />
      </button>
      <dialog id={id} ref={dialog} className={styles.editorialSidebar}
        aria-labelledby={`${id}-title`} onClose={() => setOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}>
        <div ref={panel} className={styles.sidebarPanel}>
          <div className={styles.sidebarHeader}>
            <button type="button" className={styles.iconBtn} aria-label="Cerrar menú" onClick={close}>
              <X size={20} />
            </button>
            <span id={`${id}-title`}>{title}</span>
          </div>
          {children(close)}
        </div>
      </dialog>
    </>
  );
}

interface BoutiqueHeroCarouselProps {
  slides: LandingSlide[];
  fallbackImage: string | null;
  fallbackHeadline: string;
  showHeroBadge?: boolean;
  heroBadge: string;
  primaryColor: string;
  motionLevel: string;
}

export function BoutiqueHeroCarousel({
  slides,
  fallbackImage,
  fallbackHeadline,
  showHeroBadge = true,
  heroBadge,
  primaryColor,
  motionLevel,
}: BoutiqueHeroCarouselProps) {
  const [slideIdx, setSlideIdx] = useState(0);
  const safeSlideIdx = slides.length > 0 ? slideIdx % slides.length : 0;
  const currentSlide = slides[safeSlideIdx];
  const heroBannerImage = currentSlide?.imageUrl || fallbackImage;
  const heroHeadline = currentSlide?.title || fallbackHeadline;
  const photoRef = useBoutiquePhotoMotion(heroBannerImage, motionLevel);

  return (
    <section className={styles.heroSection}>
      <div className={styles.heroViewport}>
        {heroBannerImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            ref={photoRef}
            src={heroBannerImage}
            alt={heroHeadline}
            className={styles.heroImg}
            fetchPriority="high"
          />
        ) : (
          <div
            style={{
              width: "100%",
              height: "100%",
              background: `linear-gradient(135deg, ${primaryColor} 0%, #2B1D21 100%)`,
            }}
          />
        )}

        <div className={styles.heroScrim}>
          {showHeroBadge && heroBadge.trim() && (
            <span className={styles.heroPill}>{heroBadge}</span>
          )}
          <h2 className={styles.heroHeadline}>{heroHeadline}</h2>
        </div>

        {slides.length > 1 && (
          <>
            <button
              type="button"
              className={`${styles.sliderArrow} ${styles.sliderArrowPrev}`}
              aria-label="Anterior"
              onClick={() =>
                setSlideIdx((prev) => (prev - 1 + slides.length) % slides.length)
              }
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              className={`${styles.sliderArrow} ${styles.sliderArrowNext}`}
              aria-label="Siguiente"
              onClick={() => setSlideIdx((prev) => (prev + 1) % slides.length)}
            >
              <ChevronRight size={18} />
            </button>
          </>
        )}
      </div>

      {slides.length > 1 && (
        <div className={styles.dotsRow}>
          {slides.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              aria-label={`Ir al slide ${idx + 1}`}
              className={`${styles.dot} ${idx === safeSlideIdx ? styles.dotActive : ""}`}
              onClick={() => setSlideIdx(idx)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

interface BoutiqueCategoryCardButtonProps {
  tenantKey: string;
  categoryId: string;
  className?: string;
  children: React.ReactNode;
}

export function BoutiqueCategoryCardButton({
  tenantKey,
  categoryId,
  className,
  children,
}: BoutiqueCategoryCardButtonProps) {
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        setCatalogCategory(tenantKey, categoryId, "all");
        scrollToSection("bm-products");
      }}
    >
      {children}
    </button>
  );
}

export function BoutiqueCategoryCarousel({ children, motionLevel }: {
  children: React.ReactNode;
  motionLevel: string;
}) {
  const id = useId();
  const track = useRef<HTMLDivElement>(null);
  const pageOffsets = useRef([0]);
  const [pageCount, setPageCount] = useState(1);
  const [activePage, setActivePage] = useState(0);

  useEffect(() => {
    const element = track.current;
    if (!element) return;

    const syncPage = () => {
      const currentOffset = element.scrollLeft;
      const closest = pageOffsets.current.reduce((best, offset, index, offsets) =>
        Math.abs(offset - currentOffset) < Math.abs(offsets[best] - currentOffset) ? index : best, 0);
      setActivePage(closest);
    };

    const measure = () => {
      const first = element.firstElementChild;
      const second = first?.nextElementSibling;
      const max = Math.max(0, element.scrollWidth - element.clientWidth);
      const columns = Number(getComputedStyle(element).getPropertyValue("--category-columns")) || 2;
      const offsets = [0];

      if (first && second && max > 1) {
        const step = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
        for (let index = columns; index < element.childElementCount; index += columns) {
          const offset = Math.min(index * step, max);
          if (offset > offsets[offsets.length - 1] + 1) offsets.push(offset);
        }
      }

      pageOffsets.current = offsets;
      setPageCount(offsets.length);
      syncPage();
    };

    measure();
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    resize?.observe(element);
    element.addEventListener("scroll", syncPage, { passive: true });
    return () => {
      resize?.disconnect();
      element.removeEventListener("scroll", syncPage);
    };
  }, [children]);

  const goToPage = (page: number) => {
    const offset = pageOffsets.current[page];
    if (offset === undefined) return;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    track.current?.scrollTo({
      left: offset,
      behavior: motionLevel === "none" || reduceMotion ? "instant" : "smooth",
    });
  };

  return (
    <div className={styles.categoryCarousel} role="group" aria-roledescription="carrusel" aria-label="Categorías">
      <div
        ref={track}
        id={id}
        className={styles.categoriesGrid}
        tabIndex={pageCount > 1 ? 0 : undefined}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget || pageCount === 1) return;
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          event.preventDefault();
          goToPage(activePage + (event.key === "ArrowRight" ? 1 : -1));
        }}
      >
        {children}
      </div>

      {pageCount > 1 && (
        <div className={styles.categoryPagination} role="group" aria-label="Páginas de categorías">
          <button type="button" className={styles.categoryArrow} aria-label="Categorías anteriores"
            aria-controls={id} disabled={activePage === 0} onClick={() => goToPage(activePage - 1)}>
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          {pageCount <= 4 ? (
            Array.from({ length: pageCount }, (_, page) => (
              <button key={page} type="button" className={styles.categoryPageDot}
                aria-label={`Página ${page + 1} de ${pageCount}`} aria-controls={id}
                aria-current={activePage === page ? "page" : undefined}
                onClick={() => goToPage(page)}>
                <span aria-hidden="true" />
              </button>
            ))
          ) : (
            <span className={styles.categoryPageCount} aria-live="polite">
              {activePage + 1} de {pageCount}
            </span>
          )}
          <button type="button" className={styles.categoryArrow} aria-label="Categorías siguientes"
            aria-controls={id} disabled={activePage === pageCount - 1} onClick={() => goToPage(activePage + 1)}>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

interface BoutiqueProductsHeadingProps {
  tenantKey: string;
  categories: Array<{ id: string; name: string }>;
}

export function BoutiqueProductsHeading({
  tenantKey,
  categories,
}: BoutiqueProductsHeadingProps) {
  const { selectedCategoryId, appliedSearchQuery } = useCatalogFilterStore(tenantKey);
  const activeCategoryObj =
    selectedCategoryId !== "all"
      ? categories.find((c) => c.id === selectedCategoryId)
      : undefined;

  return (
    <div className={styles.productsHeader}>
      <h3 className={styles.productsTitle}>
        {appliedSearchQuery
          ? `Resultados: "${appliedSearchQuery}"`
          : activeCategoryObj
          ? activeCategoryObj.name
          : "Todos los artículos"}
      </h3>
      {(selectedCategoryId !== "all" || appliedSearchQuery) && (
        <button
          type="button"
          className={styles.clearFilterBtn}
          onClick={() => {
            setCatalogCategory(tenantKey, "all", "all");
            setCatalogSearchResults(tenantKey, null, "");
          }}
        >
          Ver todas
        </button>
      )}
    </div>
  );
}
