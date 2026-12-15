"use client";

import { useRef, type ComponentPropsWithoutRef } from "react";
import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";

gsap.registerPlugin(useGSAP);

export function withStorefrontMotion(level: string, setup: () => void | (() => void)) {
  if (level === "none" || typeof window.matchMedia !== "function") return;

  const media = gsap.matchMedia();
  media.add("(prefers-reduced-motion: no-preference)", setup);
  return () => media.revert();
}

export function ViewportMotionGrid({ children, level, ...props }: ComponentPropsWithoutRef<"div"> & { level: string }) {
  const grid = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    const element = grid.current;
    if (!element || typeof IntersectionObserver === "undefined") return;

    return withStorefrontMotion(level, () => {
      const cards = element.querySelectorAll<HTMLElement>("[data-luma-card], [data-motion-reveal]");
      const animated = new Set<Element>();
      const observer = new IntersectionObserver((entries) => {
        const visible = entries
          .filter(({ intersectionRatio, target }) => intersectionRatio >= 0.12 && !target.hasAttribute("data-luma-hidden"))
          .map(({ target }) => target);

        visible.forEach((card) => observer.unobserve(card));
        if (visible.length === 0) return;

        visible.forEach((card) => animated.add(card));
        gsap.fromTo(visible, {
          opacity: 0.74,
          y: level === "expressive" ? 10 : 5,
        }, {
          opacity: 1,
          y: 0,
          duration: level === "expressive" ? 0.32 : 0.24,
          stagger: { amount: level === "expressive" ? 0.13 : 0.08 },
          ease: "power2.out",
          overwrite: "auto",
          clearProps: "opacity,transform",
          onComplete: () => visible.forEach((card) => animated.delete(card)),
        });
      }, { threshold: 0.12 });

      cards.forEach((card) => observer.observe(card));

      // A category or search can return cards already seen earlier in the visit.
      const filterObserver = new MutationObserver((changes) => {
        for (const { target } of changes) {
          if (!(target instanceof HTMLElement) || !target.matches("[data-luma-card]")) continue;
          if (target.hasAttribute("data-luma-hidden")) {
            if (animated.delete(target)) {
              gsap.killTweensOf(target);
              gsap.set(target, { clearProps: "opacity,transform" });
            }
          } else {
            observer.unobserve(target);
            observer.observe(target);
          }
        }
      });
      filterObserver.observe(element, {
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
          gsap.set(targets, { clearProps: "opacity,transform" });
        }
      };
    });
  }, { scope: grid, dependencies: [children, level], revertOnUpdate: true });

  return <div ref={grid} {...props}>{children}</div>;
}
