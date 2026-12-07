"use client";

import React, { useState } from "react";
import {
  GENERIC_PAYMENT_ICON_PATH,
  type PaymentMethodDefinition,
} from "@/lib/types/landing";

interface PaymentMethodLogoProps {
  method: PaymentMethodDefinition;
  width?: number;
  height?: number;
}

/**
 * Renderiza el logo limpio de un medio de pago sin recuadro contenedor,
 * soportando múltiples formatos (`.png` -> `.webp` -> `.jpg` -> `.jpeg` -> `.svg` -> `generic.png`).
 */
export function PaymentMethodLogo({
  method,
  width = 72,
  height = 40,
}: PaymentMethodLogoProps) {
  const candidates = method.iconCandidates?.length
    ? method.iconCandidates
    : [method.iconPath];
  const [candidateIdx, setCandidateIdx] = useState(0);

  const src =
    candidateIdx < candidates.length
      ? candidates[candidateIdx]
      : method.fallbackIconPath || GENERIC_PAYMENT_ICON_PATH;

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={method.label}
      loading="lazy"
      onError={() => {
        if (candidateIdx < candidates.length) {
          setCandidateIdx((prev) => prev + 1);
        }
      }}
      style={{
        height,
        width: "auto",
        maxWidth: width,
        objectFit: "contain",
        display: "block",
        flexShrink: 0,
      }}
    />
  );
}
