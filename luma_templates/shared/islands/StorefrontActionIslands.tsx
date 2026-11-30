"use client";

import React, { useMemo } from "react";
import { ArrowDown, MessageCircle } from "lucide-react";
import { isStoreOpenNow } from "@/lib/utils";
import type { LumaBusinessHour } from "../../contracts";

interface HeroCtaButtonProps {
  ctaType: "catalog" | "whatsapp" | "external";
  ctaLabel: string;
  ctaUrl?: string | null;
  whatsappUrl?: string;
  catalogAnchorId: string;
  isPreview?: boolean;
  className?: string;
}

export function HeroCtaButton({
  ctaType,
  ctaLabel,
  ctaUrl,
  whatsappUrl,
  catalogAnchorId,
  isPreview = false,
  className,
}: HeroCtaButtonProps) {
  const handleClick = () => {
    if (isPreview) return;
    if (ctaType === "whatsapp" && whatsappUrl) {
      window.open(whatsappUrl, "_blank", "noopener,noreferrer");
      return;
    }
    if (ctaType === "external" && ctaUrl) {
      window.open(ctaUrl, "_blank", "noopener,noreferrer");
      return;
    }
    document.getElementById(catalogAnchorId)?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <button type="button" className={className} onClick={handleClick}>
      {ctaType === "whatsapp" ? <MessageCircle size={16} /> : <ArrowDown size={16} />}
      <span>{ctaLabel}</span>
    </button>
  );
}

interface StoreOpenBadgeProps {
  businessHours?: LumaBusinessHour[];
  fallbackOpen: boolean;
  className?: string;
}

/**
 * Computes store open/closed status on the client so ISR-cached pages never show stale hours.
 */
export function StoreOpenBadge({
  businessHours,
  fallbackOpen,
  className,
}: StoreOpenBadgeProps) {
  const isOpen = useMemo(() => {
    if (businessHours && businessHours.length > 0) {
      return isStoreOpenNow(businessHours);
    }
    return fallbackOpen;
  }, [businessHours, fallbackOpen]);

  return (
    <div className={className}>
      {isOpen ? "● Abierto ahora" : "● Cerrado temporalmente"}
    </div>
  );
}
