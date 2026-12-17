"use client";

import React, { useId, useState } from "react";
import {
  GENERIC_PAYMENT_ICON_PATH,
  type PaymentMethodDefinition,
} from "@/lib/types/landing";

interface PaymentMethodLogoProps {
  method: PaymentMethodDefinition;
  width?: number;
  height?: number;
  color?: "original" | "white";
}

// Convert the mark to an alpha mask while removing the background of the bundled art.
// The cyan and red assets already have light lettering, so isolate it by channel.
const WHITE_LOGO_ALPHA = {
  lightBackground: "-0.638 -2.146 -0.216 0 2.8",
  cyanBackground: "3 0 0 0 -0.9",
  redBackground: "0 3 0 0 -0.9",
} as const;

function getWhiteLogoAlpha(src: string) {
  if (src === "/images/payments/mercado-pago.png") return WHITE_LOGO_ALPHA.cyanBackground;
  if (src === "/images/payments/daviplata.png") return WHITE_LOGO_ALPHA.redBackground;
  return WHITE_LOGO_ALPHA.lightBackground;
}

/**
 * Renderiza el logo limpio de un medio de pago sin recuadro contenedor,
 * soportando múltiples formatos (`.png` -> `.webp` -> `.jpg` -> `.jpeg` -> `.svg` -> `generic.png`).
 */
export function PaymentMethodLogo({
  method,
  width = 72,
  height = 40,
  color = "original",
}: PaymentMethodLogoProps) {
  const filterId = useId();
  const candidates = method.iconCandidates?.length
    ? method.iconCandidates
    : [method.iconPath];
  const [candidateIdx, setCandidateIdx] = useState(0);

  const src =
    candidateIdx < candidates.length
      ? candidates[candidateIdx]
      : method.fallbackIconPath || GENERIC_PAYMENT_ICON_PATH;
  const isWhite = color === "white";
  const isCustomVector = src === method.logoUrl && /\.svg(?:[?#]|$)/i.test(src);
  const useMask = isWhite && !isCustomVector;
  const filter = useMask ? `url("#${filterId}")` : isWhite ? "brightness(0) invert(1)" : undefined;

  return (
    <>
      {useMask && (
        <svg width="0" height="0" aria-hidden="true" style={{ position: "absolute" }}>
          <defs>
            <filter id={filterId} colorInterpolationFilters="sRGB">
              <feColorMatrix result="whiteMark" values={`
                0 0 0 0 1
                0 0 0 0 1
                0 0 0 0 1
                ${getWhiteLogoAlpha(src)}
              `} />
              <feComposite in="whiteMark" in2="SourceAlpha" operator="in" />
            </filter>
          </defs>
        </svg>
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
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
          filter,
        }}
      />
    </>
  );
}
