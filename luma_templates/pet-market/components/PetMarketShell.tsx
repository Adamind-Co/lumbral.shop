"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { ArrowRight, Menu, MessageCircle } from "lucide-react";
import type { MotionLevel } from "@/lib/types/landing";
import type { LumaCatalogCategory, LumaCatalogItem, LumaTenantContext } from "../../contracts";
import { LumaBrandMark } from "../../shared/LumaBrandMark";
import { CartIsland } from "../../shared/islands/CartIsland";
import type { PetTemplateConfig } from "../utils/config";
import { getCategoryItemCount } from "../utils/pet-mapping";
import { PetCategorySidebar } from "./PetCategorySidebar";
import { PetMarketBrowser } from "./PetMarketBrowser";
import type { StoreStatusSummary } from "../../shared/storeStatus";
import { useStoreStatus } from "../../shared/useStoreStatus";
import styles from "./PetMarketTemplate.module.css";

gsap.registerPlugin(useGSAP);

interface PetMarketShellProps {
  tenant: LumaTenantContext;
  categories: LumaCatalogCategory[];
  orderedItems: LumaCatalogItem[];
  config: PetTemplateConfig;
  motionLevel: MotionLevel;
  statusSummary: StoreStatusSummary;
  headline: string;
  subheadline: string;
  heroImage: string | null;
  ctaLabel?: string;
  ctaType: string;
  ctaHref: string;
  catalogSectionId: string;
  isPreview?: boolean;
}

export function PetMarketShell({
  tenant,
  categories,
  orderedItems,
  config,
  motionLevel,
  statusSummary: initialStatus,
  headline,
  subheadline,
  heroImage,
  ctaLabel,
  ctaType,
  ctaHref,
  catalogSectionId,
  isPreview = false,
}: PetMarketShellProps) {
  const statusSummary = useStoreStatus(tenant, initialStatus);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");
  const [selectedSubcategoryId, setSelectedSubcategoryId] = useState<string>("all");

  const shellRef = useRef<HTMLDivElement>(null);
  const tickerTrackRef = useRef<HTMLDivElement>(null);
  const tickerTweenRef = useRef<gsap.core.Tween | null>(null);
  const heroCardRef = useRef<HTMLDivElement>(null);

  const nonEmptyCategories = useMemo(
    () => categories.filter((c) => getCategoryItemCount(c) > 0),
    [categories]
  );

  useEffect(() => {
    if (isPreview || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const cat = params.get("cat");
    const sub = params.get("sub");
    if (!cat || !categories.some((c) => c.id === cat)) return;
    const matchedCat = categories.find((c) => c.id === cat);
    const validSub =
      sub && matchedCat?.subcategories?.some((s) => s.id === sub) ? sub : "all";

    const raf = window.requestAnimationFrame(() => {
      setSelectedCategoryId(cat);
      setSelectedSubcategoryId(validSub);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [categories, isPreview]);

  useGSAP(
    () => {
      if (motionLevel === "none" || typeof window.matchMedia !== "function") return;
      const mm = gsap.matchMedia();

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        if (tickerTrackRef.current && config.showUtilityBar) {
          tickerTweenRef.current = gsap.to(tickerTrackRef.current, {
            xPercent: -50,
            duration: 28,
            ease: "none",
            repeat: -1,
          });
        }

        if (heroCardRef.current) {
          gsap.fromTo(
            heroCardRef.current,
            { y: 12, autoAlpha: 0 },
            {
              y: 0,
              autoAlpha: 1,
              duration: 0.36,
              ease: "power2.out",
              clearProps: "transform,opacity,visibility",
            }
          );
        }
      });

      return () => {
        tickerTweenRef.current = null;
        mm.revert();
      };
    },
    { scope: shellRef, dependencies: [motionLevel, config.showUtilityBar], revertOnUpdate: true }
  );

  const handlePauseTicker = () => {
    tickerTweenRef.current?.pause();
  };

  const handleResumeTicker = () => {
    tickerTweenRef.current?.resume();
  };

  const handleSelectCategory = useCallback((catId: string, subId: string) => {
    setSelectedCategoryId(catId);
    setSelectedSubcategoryId(subId);
  }, []);

  const handleSidebarSelect = useCallback(
    (catId: string, subId: string) => {
      handleSelectCategory(catId, subId);
      if (typeof document !== "undefined") {
        const el = document.getElementById(catalogSectionId);
        el?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    },
    [catalogSectionId, handleSelectCategory]
  );

  const primaryCtaText = ctaLabel || "Ver catálogo";

  const tickerItems = (
    <div className={styles.utilityTickerGroup}>
      {[0, 1, 2].map((idx) => (
        <span key={idx} className={styles.utilityTickerItem}>
          <span
            className={`${styles.statusDot} ${
              statusSummary.isOpen ? styles.statusDotOpen : styles.statusDotClosed
            }`}
            aria-hidden="true"
          />
          <span>{statusSummary.label}</span>
          {config.utilityBarText && (
            <>
              <span className={styles.utilitySep} aria-hidden="true">
                ·
              </span>
              <span>{config.utilityBarText}</span>
            </>
          )}
        </span>
      ))}
    </div>
  );

  return (
    <div ref={shellRef} className={styles.shellContainer}>
      <a href="#pt-main" className={styles.skipLink}>
        Ir al contenido principal
      </a>

      <header className={styles.header}>
        {config.showUtilityBar && (
          <div
            className={styles.utilityBar}
            onMouseEnter={handlePauseTicker}
            onMouseLeave={handleResumeTicker}
            onFocus={handlePauseTicker}
            onBlur={handleResumeTicker}
          >
            <div className={styles.utilityTickerViewport}>
              <div ref={tickerTrackRef} className={styles.utilityTickerTrack}>
                {tickerItems}
                <div className={`${styles.utilityTickerGroup} ${styles.utilityTickerClone}`} aria-hidden="true">
                  {[0, 1, 2].map((idx) => (
                    <span key={idx} className={styles.utilityTickerItem}>
                      <span
                        className={`${styles.statusDot} ${
                          statusSummary.isOpen ? styles.statusDotOpen : styles.statusDotClosed
                        }`}
                        aria-hidden="true"
                      />
                      <span>{statusSummary.label}</span>
                      {config.utilityBarText && (
                        <>
                          <span className={styles.utilitySep} aria-hidden="true">
                            ·
                          </span>
                          <span>{config.utilityBarText}</span>
                        </>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        <div className={`${styles.wrap} ${styles.headerInner}`}>
          <div className={styles.headerLeft}>
            {nonEmptyCategories.length > 0 && (
              <button
                type="button"
                className={styles.headerMenuBtn}
                onClick={() => setSidebarOpen(true)}
                aria-label="Abrir menú de categorías"
                aria-expanded={sidebarOpen}
                aria-controls="pt-category-sidebar"
              >
                <Menu size={20} strokeWidth={2} aria-hidden="true" />
              </button>
            )}

            <LumaBrandMark
              name={tenant.name}
              logoUrl={tenant.logoUrl}
              primaryColor={config.palette.accent}
              size="sm"
              variant="default"
              href={isPreview ? undefined : `/${tenant.slug}`}
            />
          </div>

          <div className={styles.headerRight}>
            {tenant.whatsappUrl && !isPreview && (
              <a
                href={tenant.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.headerHelpLink}
              >
                <MessageCircle size={16} strokeWidth={1.85} aria-hidden="true" />
                <span>Ayuda por WhatsApp</span>
              </a>
            )}

            {!isPreview && (
              <CartIsland
                tenantId={tenant.id}
                templateId="pet-market"
                motionLevel={motionLevel}
                brandColor={config.palette.accent}
                buttonTextColor={config.palette.accentForeground}
                isStoreOpenFallback={tenant.isStoreOpen}
                businessHours={tenant.businessHours}
                catalogItems={orderedItems}
                allowTakeout={tenant.allowTakeout}
                allowDelivery={tenant.allowDelivery}
                allowWhatsAppOrdering={true}
                whatsappNumber={tenant.whatsappNumber || tenant.phone}
                isPreview={isPreview}
                pillClassName={styles.cartPill}
                badgeClassName={styles.cartBadge}
                totalClassName={styles.cartTotal}
                showPillTotal={true}
                stickyClassName={styles.stickyCart}
              />
            )}
          </div>
        </div>
      </header>

      <main id="pt-main" className={styles.main}>
        <section
          className={styles.heroSection}
          data-enter=""
          aria-label={`Presentación de ${tenant.name}`}
        >
          <div className={styles.wrap}>
            <div
              ref={heroCardRef}
              className={`${styles.heroCard} ${
                heroImage ? styles.heroWithMedia : styles.heroCompactBanner
              }`}
            >
              <div className={styles.heroContent}>
                <h1 className={styles.heroHeadline}>{headline}</h1>
                {subheadline && <p className={styles.heroSubheadline}>{subheadline}</p>}
              </div>

              {heroImage ? (
                <div className={styles.heroMediaWrap}>
                  <div className={styles.heroActions}>
                    <a
                      href={ctaHref}
                      target={ctaType === "external" || ctaType === "whatsapp" ? "_blank" : undefined}
                      rel={
                        ctaType === "external" || ctaType === "whatsapp"
                          ? "noopener noreferrer"
                          : undefined
                      }
                      className={styles.heroCta}
                    >
                      <span>{primaryCtaText}</span>
                      <ArrowRight size={17} strokeWidth={2} aria-hidden="true" />
                    </a>
                  </div>
                  <div className={styles.heroMedia}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={heroImage}
                      alt={headline}
                      width={720}
                      height={420}
                      className={styles.heroImg}
                    />
                  </div>
                </div>
              ) : (
                <div className={styles.heroActions}>
                  <a
                    href={ctaHref}
                    target={ctaType === "external" || ctaType === "whatsapp" ? "_blank" : undefined}
                    rel={
                      ctaType === "external" || ctaType === "whatsapp"
                        ? "noopener noreferrer"
                        : undefined
                    }
                    className={styles.heroCta}
                  >
                    <span>{primaryCtaText}</span>
                    <ArrowRight size={17} strokeWidth={2} aria-hidden="true" />
                  </a>
                </div>
              )}
            </div>
          </div>
        </section>

        <section
          id={catalogSectionId}
          className={styles.catalogSectionWrap}
          aria-label={`Catálogo de ${tenant.name}`}
        >
          <div className={styles.wrap}>
            <PetMarketBrowser
              tenant={tenant}
              categories={categories}
              orderedItems={orderedItems}
              config={config}
              motionLevel={motionLevel}
              selectedCategoryId={selectedCategoryId}
              selectedSubcategoryId={selectedSubcategoryId}
              onSelectCategory={handleSelectCategory}
              isPreview={isPreview}
            />
          </div>
        </section>
      </main>

      <PetCategorySidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        storeName={tenant.name}
        categories={nonEmptyCategories}
        totalCount={orderedItems.length}
        selectedCategoryId={selectedCategoryId}
        selectedSubcategoryId={selectedSubcategoryId}
        whatsappUrl={tenant.whatsappUrl}
        motionLevel={motionLevel}
        onSelect={handleSidebarSelect}
      />
    </div>
  );
}
