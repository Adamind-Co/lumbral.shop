"use client";

import React, { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ArrowDown, MessageCircle, ExternalLink, Store } from "lucide-react";
import type { HeroConfig, LandingSlide, TemplateId, ThemeConfig } from "@/lib/types/landing";
import { getTemplateById } from "@/lib/templates/registry";
import styles from "./LumaLandingHeader.module.css";

interface LumaLandingHeaderProps {
  businessName: string;
  logoUrl: string | null;
  isOpen?: boolean;
  whatsappUrl?: string;
  templateId: TemplateId;
  hero: HeroConfig;
  slides: LandingSlide[];
  theme: ThemeConfig;
  showHero?: boolean;
  showSlides?: boolean;
  hideBrandBar?: boolean;
  onCatalogClick?: () => void;
}

const RADIUS_MAP: Record<ThemeConfig["borderRadius"], string> = {
  sharp: "6px",
  rounded: "14px",
  pill: "22px",
};

const SURFACE_MAP: Record<ThemeConfig["surfaceTone"], string> = {
  light: "#FFFFFF",
  soft: "#F8FAFC",
  warm: "#FFFBF5",
  dark: "#0F172A",
};

export function LumaLandingHeader({
  businessName,
  logoUrl,
  isOpen = true,
  whatsappUrl,
  templateId,
  hero,
  slides,
  theme,
  showHero = true,
  showSlides = true,
  hideBrandBar = false,
  onCatalogClick,
}: LumaLandingHeaderProps) {
  const template = getTemplateById(templateId);
  const effectiveLayout = hero.layout || template.heroLayout;
  const radius = RADIUS_MAP[theme.borderRadius] || "14px";
  const surfaceBg = SURFACE_MAP[theme.surfaceTone] || "#FFFFFF";
  const activeSlides = slides.filter((s) => s.isActive && s.imageUrl);

  const sliderRef = useRef<HTMLDivElement>(null);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);

  const scrollToSlide = (index: number) => {
    const el = sliderRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(activeSlides.length - 1, index));
    el.scrollTo({ left: clamped * el.clientWidth, behavior: "smooth" });
    setActiveSlideIndex(clamped);
  };

  const handleSliderScroll = () => {
    const el = sliderRef.current;
    if (!el || el.clientWidth === 0) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    if (idx !== activeSlideIndex) setActiveSlideIndex(idx);
  };

  const handleCta = () => {
    if (hero.ctaType === "whatsapp" && whatsappUrl) {
      window.open(whatsappUrl, "_blank", "noopener,noreferrer");
      return;
    }
    if (hero.ctaType === "external" && hero.ctaUrl) {
      window.open(hero.ctaUrl, "_blank", "noopener,noreferrer");
      return;
    }
    if (onCatalogClick) {
      onCatalogClick();
    } else {
      document.getElementById("luma-catalog")?.scrollIntoView({ behavior: "smooth" });
    }
  };

  const renderCtaIcon = () => {
    if (hero.ctaType === "whatsapp") return <MessageCircle size={16} />;
    if (hero.ctaType === "external") return <ExternalLink size={16} />;
    return <ArrowDown size={16} />;
  };

  return (
    <section
      className={styles.wrapper}
      style={
        {
          "--luma-primary": theme.primaryColor || "#4F46E5",
          "--luma-accent": theme.accentColor || "#0D9488",
          "--luma-radius": radius,
          "--luma-surface": surfaceBg,
          "--luma-text": theme.surfaceTone === "dark" ? "#F8FAFC" : "#0F172A",
          "--luma-muted": theme.surfaceTone === "dark" ? "#CBD5E1" : "#475569",
        } as React.CSSProperties
      }
    >
      {showHero && (
        <div
          className={`${styles.hero} ${styles[`hero--${effectiveLayout}`]}`}
          style={{
            backgroundImage:
              effectiveLayout === "full-bleed" && hero.imageUrl
                ? `url(${hero.imageUrl})`
                : undefined,
          }}
        >
          {effectiveLayout === "full-bleed" && (
            <div
              className={styles.scrim}
              style={{
                background: hero.imageUrl
                  ? `linear-gradient(180deg, rgba(15,23,42,${Math.max(0.25, hero.overlayOpacity * 0.6)}) 0%, rgba(15,23,42,${Math.min(0.88, hero.overlayOpacity + 0.25)}) 100%)`
                  : `linear-gradient(135deg, ${theme.primaryColor || "#2563EB"} 0%, #0F172A 100%)`,
              }}
            />
          )}

          <div className={styles.heroInner}>
            {!hideBrandBar && (
              <div className={styles.brandBar}>
                {logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={logoUrl} alt={businessName} className={styles.logo} />
                ) : (
                  <div className={styles.logoFallback}>
                    <Store size={18} />
                  </div>
                )}
                <span className={styles.businessName}>{businessName}</span>
                <span
                  className={`${styles.statusBadge} ${
                    isOpen ? styles["statusBadge--open"] : styles["statusBadge--closed"]
                  }`}
                >
                  {isOpen ? "Abierto" : "Cerrado"}
                </span>
              </div>
            )}

            <div className={styles.heroGrid}>
              <div className={styles.heroText}>
                <h1 className={styles.headline}>{hero.headline || businessName}</h1>
                {hero.subheadline && (
                  <p className={styles.subheadline}>{hero.subheadline}</p>
                )}
                <div className={styles.heroActions}>
                  <button
                    type="button"
                    onClick={handleCta}
                    className={styles.primaryCta}
                  >
                    {renderCtaIcon()}
                    <span>{hero.ctaLabel || "Ver catálogo"}</span>
                  </button>
                </div>
              </div>

              {effectiveLayout !== "full-bleed" && hero.imageUrl && (
                <div className={styles.heroMedia}>
                  <img
                    src={hero.imageUrl}
                    alt={hero.headline || businessName}
                    className={styles.heroImg}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {showSlides && activeSlides.length > 0 && (
        <div className={styles.slidesSection}>
          <div className={styles.slidesViewport}>
            <div
              ref={sliderRef}
              className={styles.slidesTrack}
              onScroll={handleSliderScroll}
            >
              {activeSlides.map((slide) => (
                <div key={slide.id} className={styles.slideCard}>
                  <img
                    src={slide.imageUrl}
                    alt={slide.title || businessName}
                    className={styles.slideImg}
                    loading="lazy"
                  />
                  {(slide.title || slide.subtitle) && (
                    <div className={styles.slideOverlay}>
                      {slide.title && <h3 className={styles.slideTitle}>{slide.title}</h3>}
                      {slide.subtitle && (
                        <p className={styles.slideSubtitle}>{slide.subtitle}</p>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {activeSlides.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Slide anterior"
                  className={`${styles.navArrow} ${styles["navArrow--prev"]}`}
                  onClick={() => scrollToSlide(activeSlideIndex - 1)}
                  disabled={activeSlideIndex === 0}
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  type="button"
                  aria-label="Siguiente slide"
                  className={`${styles.navArrow} ${styles["navArrow--next"]}`}
                  onClick={() => scrollToSlide(activeSlideIndex + 1)}
                  disabled={activeSlideIndex === activeSlides.length - 1}
                >
                  <ChevronRight size={18} />
                </button>
              </>
            )}
          </div>

          {activeSlides.length > 1 && (
            <div className={styles.dots}>
              {activeSlides.map((slide, idx) => (
                <button
                  key={slide.id}
                  type="button"
                  aria-label={`Ir al slide ${idx + 1}`}
                  className={`${styles.dot} ${idx === activeSlideIndex ? styles["dot--active"] : ""}`}
                  onClick={() => scrollToSlide(idx)}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
