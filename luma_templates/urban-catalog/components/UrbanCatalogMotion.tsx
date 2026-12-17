"use client";

import React, { useRef, type ComponentPropsWithoutRef } from "react";
import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";

gsap.registerPlugin(useGSAP);

interface UrbanCatalogMotionGridProps extends ComponentPropsWithoutRef<"div"> {
  level: string;
}

/**
 * Grilla animada con GSAP para `urban-catalog`:
 * - Respeta `level === "none"` y `prefers-reduced-motion` vía `gsap.matchMedia()`.
 * - Anima la entrada escalonada de tarjetas visibles y re-anima cuando un filtro
 *   de categoría o búsqueda vuelve a mostrar tarjetas previamente ocultas.
 */
export function UrbanCatalogMotionGrid({
  children,
  level,
  ...props
}: UrbanCatalogMotionGridProps) {
  const gridRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const container = gridRef.current;
      if (!container || level === "none" || typeof IntersectionObserver === "undefined") {
        return;
      }

      const mm = gsap.matchMedia();

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const cards = container.querySelectorAll<HTMLElement>(
          "[data-luma-card], [data-motion-reveal]"
        );
        const animated = new Set<Element>();
        const isExpressive = level === "expressive";

        const observer = new IntersectionObserver(
          (entries) => {
            const visible = entries
              .filter(
                ({ intersectionRatio, target }) =>
                  intersectionRatio >= 0.08 && !target.hasAttribute("data-luma-hidden")
              )
              .map(({ target }) => target);

            visible.forEach((card) => observer.unobserve(card));
            if (visible.length === 0) return;

            visible.forEach((card) => animated.add(card));
            gsap.fromTo(
              visible,
              {
                autoAlpha: 0,
                y: isExpressive ? 22 : 14,
                scale: isExpressive ? 0.97 : 0.985,
              },
              {
                autoAlpha: 1,
                y: 0,
                scale: 1,
                duration: isExpressive ? 0.48 : 0.36,
                stagger: { amount: isExpressive ? 0.24 : 0.16, from: "start" },
                ease: "power3.out",
                overwrite: "auto",
                clearProps: "opacity,visibility,transform",
                onComplete: () => visible.forEach((card) => animated.delete(card)),
              }
            );
          },
          { threshold: 0.08 }
        );

        cards.forEach((card) => observer.observe(card));

        const filterObserver = new MutationObserver((changes) => {
          for (const { target } of changes) {
            if (!(target instanceof HTMLElement) || !target.matches("[data-luma-card]")) {
              continue;
            }
            if (target.hasAttribute("data-luma-hidden")) {
              if (animated.delete(target)) {
                gsap.killTweensOf(target);
                gsap.set(target, { clearProps: "opacity,visibility,transform" });
              }
            } else {
              observer.unobserve(target);
              observer.observe(target);
            }
          }
        });

        filterObserver.observe(container, {
          subtree: true,
          attributes: true,
          attributeFilter: ["data-luma-hidden"],
        });

        return () => {
          observer.disconnect();
          filterObserver.disconnect();
          if (animated.size > 0) {
            const targets = Array.from(animated);
            gsap.killTweensOf(targets);
            gsap.set(targets, { clearProps: "opacity,visibility,transform" });
          }
        };
      });

      return () => mm.revert();
    },
    { scope: gridRef, dependencies: [children, level], revertOnUpdate: true }
  );

  return (
    <div ref={gridRef} {...props}>
      {children}
    </div>
  );
}
