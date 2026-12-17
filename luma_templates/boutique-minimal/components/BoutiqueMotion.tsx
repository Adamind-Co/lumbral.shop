"use client";

import { useRef, type ReactNode } from "react";
import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";

import { withStorefrontMotion } from "../../shared/ViewportMotion";

export function useBoutiquePhotoMotion(photo: string | null | undefined, level: string) {
  const image = useRef<HTMLImageElement>(null);
  const previousPhoto = useRef(photo);

  useGSAP(() => {
    const changed = previousPhoto.current !== photo;
    previousPhoto.current = photo;
    const target = image.current;
    if (!changed || !target) return;

    return withStorefrontMotion(level, () => {
      gsap.fromTo(target, { opacity: 0.72 }, {
        opacity: 1,
        duration: level === "expressive" ? 0.34 : 0.22,
        ease: "power2.out",
        clearProps: "opacity",
      });
    });
  }, { dependencies: [photo, level], revertOnUpdate: true });

  return image;
}

export function BoutiqueMotionDisclosure({ summary, children, className, level, reveal = false }: {
  summary: ReactNode;
  children: ReactNode;
  className: string;
  level: string;
  reveal?: boolean;
}) {
  const details = useRef<HTMLDetailsElement>(null);
  const content = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    const disclosure = details.current;
    const body = content.current;
    if (!disclosure || !body) return;

    return withStorefrontMotion(level, () => {
      let tween: gsap.core.Tween | undefined;
      const handleToggle = () => {
        tween?.revert();
        tween = undefined;
        if (!disclosure.open) return;

        tween = gsap.fromTo(body, {
          opacity: 0.68,
          y: level === "expressive" ? -7 : -4,
        }, {
          opacity: 1,
          y: 0,
          duration: level === "expressive" ? 0.28 : 0.2,
          ease: "power2.out",
          clearProps: "opacity,transform",
        });
      };

      disclosure.addEventListener("toggle", handleToggle);
      return () => {
        disclosure.removeEventListener("toggle", handleToggle);
        tween?.revert();
      };
    });
  }, { scope: details, dependencies: [level], revertOnUpdate: true });

  return (
    <details ref={details} className={className} data-motion-reveal={reveal || undefined}>
      {summary}
      <div ref={content}>{children}</div>
    </details>
  );
}
