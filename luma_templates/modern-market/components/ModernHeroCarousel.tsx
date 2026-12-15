"use client";

import React, { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { HeroConfig, LandingSlide } from "@/lib/types/landing";
import styles from "./ModernMarketTemplate.module.css";

interface ModernHeroCarouselProps {
  heroConfig: HeroConfig;
  slides: LandingSlide[];
  fallbackTitle: string;
  fallbackImage: string | null;
  whatsappUrl?: string;
  catalogHref: string;
}

interface HeroSlideItem {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string | null;
  ctaLabel: string | null;
  ctaHref: string;
  isExternal: boolean;
}

export function ModernHeroCarousel({
  heroConfig,
  slides,
  fallbackTitle,
  fallbackImage,
  whatsappUrl,
  catalogHref,
}: ModernHeroCarouselProps) {
  const activeSlides = slides.filter((s) => s.isActive && s.imageUrl);

  const primaryCtaHref =
    heroConfig.ctaType === "whatsapp"
      ? whatsappUrl || catalogHref
      : heroConfig.ctaType === "external" && heroConfig.ctaUrl
        ? heroConfig.ctaUrl
        : catalogHref;

  const items: HeroSlideItem[] =
    activeSlides.length > 0
      ? activeSlides.map((s) => ({
          id: s.id,
          title: s.title?.trim() || heroConfig.headline?.trim() || fallbackTitle,
          subtitle: s.subtitle?.trim() || heroConfig.subheadline?.trim() || "",
          imageUrl: s.imageUrl,
          ctaLabel: s.ctaLabel?.trim() || heroConfig.ctaLabel?.trim() || null,
          ctaHref: s.ctaUrl?.trim() || primaryCtaHref,
          isExternal: Boolean(s.ctaUrl?.trim()?.startsWith("http")),
        }))
      : [
          {
            id: "hero-primary",
            title: heroConfig.headline?.trim() || fallbackTitle,
            subtitle: heroConfig.subheadline?.trim() || "",
            imageUrl: heroConfig.imageUrl?.trim() || fallbackImage,
            ctaLabel: heroConfig.ctaLabel?.trim() || null,
            ctaHref: primaryCtaHref,
            isExternal:
              heroConfig.ctaType === "external" || heroConfig.ctaType === "whatsapp",
          },
        ];

  const [index, setIndex] = useState(0);
  const safeIndex = index % items.length;
  const current = items[safeIndex];

  const goPrev = () => setIndex((prev) => (prev - 1 + items.length) % items.length);
  const goNext = () => setIndex((prev) => (prev + 1) % items.length);

  const hasImage = Boolean(current.imageUrl);
  const overlayAlpha = Math.min(0.75, Math.max(0.25, heroConfig.overlayOpacity ?? 0.45));

  return (
    <section
      className={`${styles.heroBanner} ${hasImage ? styles.heroBannerWithImg : styles.heroBannerPlain}`}
      aria-label="Portada principal"
    >
      {current.imageUrl && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={current.imageUrl}
            alt={current.title}
            className={styles.heroBgImg}
          />
          <div
            className={styles.heroScrim}
            style={{ background: `rgba(17, 19, 21, ${overlayAlpha})` }}
            aria-hidden="true"
          />
        </>
      )}

      <div className={styles.heroContent}>
        <h1 className={styles.heroHeadline}>{current.title}</h1>
        {current.subtitle && <p className={styles.heroSubheadline}>{current.subtitle}</p>}
        {current.ctaLabel && (
          <a
            href={current.ctaHref}
            target={current.isExternal ? "_blank" : undefined}
            rel={current.isExternal ? "noopener noreferrer" : undefined}
            className={styles.heroCta}
          >
            {current.ctaLabel}
          </a>
        )}
      </div>

      {items.length > 1 && (
        <>
          <button
            type="button"
            className={`${styles.carouselArrow} ${styles.carouselPrev}`}
            onClick={goPrev}
            aria-label="Diapositiva anterior"
          >
            <ChevronLeft size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`${styles.carouselArrow} ${styles.carouselNext}`}
            onClick={goNext}
            aria-label="Siguiente diapositiva"
          >
            <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>

          <div className={styles.carouselDots} role="tablist" aria-label="Diapositivas">
            {items.map((slide, i) => (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={i === safeIndex}
                aria-label={`Ir a diapositiva ${i + 1}`}
                className={`${styles.carouselDot} ${
                  i === safeIndex ? styles.carouselDotActive : ""
                }`}
                onClick={() => setIndex(i)}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
