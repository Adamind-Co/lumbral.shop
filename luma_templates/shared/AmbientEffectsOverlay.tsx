"use client";

import React from "react";
import type { AmbientEffect } from "@/lib/types/landing";
import styles from "./AmbientEffectsOverlay.module.css";

interface AmbientEffectsOverlayProps {
  effect?: AmbientEffect;
  /** En vista previa usa posicionamiento absoluto dentro del marco; en vivo usa fixed */
  contained?: boolean;
}

const PARTICLE_SEEDS = [
  { left: "4%", delay: "0s", duration: "7.5s", size: 6, top: "12%" },
  { left: "11%", delay: "1.2s", duration: "9s", size: 8, top: "28%" },
  { left: "18%", delay: "2.4s", duration: "6.8s", size: 5, top: "45%" },
  { left: "24%", delay: "0.6s", duration: "8.4s", size: 7, top: "68%" },
  { left: "31%", delay: "3.1s", duration: "7.2s", size: 6, top: "18%" },
  { left: "38%", delay: "1.8s", duration: "9.5s", size: 9, top: "55%" },
  { left: "45%", delay: "0.3s", duration: "7.9s", size: 5, top: "36%" },
  { left: "52%", delay: "2.9s", duration: "6.6s", size: 7, top: "74%" },
  { left: "59%", delay: "1.1s", duration: "8.8s", size: 6, top: "22%" },
  { left: "66%", delay: "3.6s", duration: "7.4s", size: 8, top: "48%" },
  { left: "73%", delay: "0.9s", duration: "9.1s", size: 5, top: "64%" },
  { left: "80%", delay: "2.2s", duration: "7.0s", size: 7, top: "15%" },
  { left: "87%", delay: "1.5s", duration: "8.3s", size: 6, top: "40%" },
  { left: "93%", delay: "2.7s", duration: "7.7s", size: 8, top: "78%" },
  { left: "15%", delay: "4.0s", duration: "8.6s", size: 6, top: "82%" },
  { left: "49%", delay: "3.4s", duration: "7.3s", size: 7, top: "9%" },
  { left: "70%", delay: "4.3s", duration: "8.0s", size: 6, top: "33%" },
  { left: "89%", delay: "0.4s", duration: "6.9s", size: 5, top: "58%" },
];

const CONFETTI_COLORS = ["#4F46E5", "#EC4899", "#F59E0B", "#10B981", "#3B82F6", "#8B5CF6"];

/**
 * Capa de efectos ambientales 100% CSS, no-bloqueante y con pointer-events: none.
 * Respeta prefers-reduced-motion automáticamente.
 */
export function AmbientEffectsOverlay({
  effect = "none",
  contained = false,
}: AmbientEffectsOverlayProps) {
  if (!effect || effect === "none") return null;

  const effectClass =
    effect === "snow"
      ? styles.snow
      : effect === "sparkles"
      ? styles.sparkles
      : styles.confetti;

  return (
    <div
      className={contained ? styles.overlay : styles.overlayFixed}
      aria-hidden="true"
    >
      {PARTICLE_SEEDS.map((p, idx) => (
        <span
          key={idx}
          className={`${styles.particle} ${effectClass}`}
          style={{
            left: p.left,
            top: effect === "sparkles" ? p.top : undefined,
            width: effect === "confetti" ? p.size + 2 : p.size,
            height: effect === "confetti" ? p.size + 4 : p.size,
            animationDelay: p.delay,
            animationDuration: p.duration,
            backgroundColor:
              effect === "confetti"
                ? CONFETTI_COLORS[idx % CONFETTI_COLORS.length]
                : undefined,
          }}
        />
      ))}
    </div>
  );
}
