import { gsap } from "gsap";

/**
 * Anima una miniatura volando desde la tarjeta hasta el ícono de la bolsa y hace rebotar el contador (400 ms).
 * Respeta `motionLevel === "none"` y `prefers-reduced-motion`.
 */
export function animateFlyToBag(
  sourceImg: HTMLImageElement | null,
  motionLevel = "subtle"
) {
  if (
    motionLevel === "none" ||
    typeof window === "undefined" ||
    typeof document === "undefined"
  ) {
    return;
  }

  const prefersReduced =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (prefersReduced) return;

  const target =
    document.querySelector<HTMLElement>('[data-luma-cart-pill="true"]') ??
    document.querySelector<HTMLElement>('[aria-label="Abrir carrito"]');

  if (!sourceImg || !target) return;

  const srcRect = sourceImg.getBoundingClientRect();
  const dstRect = target.getBoundingClientRect();
  if (srcRect.width === 0 || dstRect.width === 0) return;

  const clone = document.createElement("img");
  clone.src = sourceImg.currentSrc || sourceImg.src;
  clone.alt = "";
  clone.setAttribute("aria-hidden", "true");
  Object.assign(clone.style, {
    position: "fixed",
    left: `${srcRect.left}px`,
    top: `${srcRect.top}px`,
    width: `${Math.min(srcRect.width, 72)}px`,
    height: `${Math.min(srcRect.height, 72)}px`,
    objectFit: "cover",
    borderRadius: "10px",
    zIndex: "90",
    pointerEvents: "none",
    boxShadow: "0 8px 20px rgba(0,0,0,0.18)",
  });
  document.body.appendChild(clone);

  const dx = dstRect.left + dstRect.width / 2 - (srcRect.left + 36);
  const dy = dstRect.top + dstRect.height / 2 - (srcRect.top + 36);

  gsap.to(clone, {
    x: dx,
    y: dy,
    scale: 0.28,
    autoAlpha: 0.2,
    duration: 0.4,
    ease: "power2.inOut",
    onComplete: () => {
      clone.remove();
      gsap.fromTo(
        target,
        { scale: 1 },
        {
          scale: 1.14,
          duration: 0.14,
          yoyo: true,
          repeat: 1,
          ease: "power2.out",
          clearProps: "transform",
        }
      );
    },
  });
}
