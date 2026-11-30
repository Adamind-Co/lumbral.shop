"use client";

import React from "react";
import dynamic from "next/dynamic";
import type { PopupConfig } from "@/lib/types/landing";

const DynamicWelcomePopup = dynamic(
  () => import("../LumaWelcomePopup").then((mod) => mod.LumaWelcomePopup),
  { ssr: false }
);

interface LazyWelcomePopupProps {
  tenantId: string;
  tenantSlug?: string;
  popup?: PopupConfig | null;
  primaryColor?: string;
  isPreview?: boolean;
}

/**
 * Defers downloading LumaWelcomePopup until enabled and outside preview mode.
 */
export function LazyWelcomePopup(props: LazyWelcomePopupProps) {
  const hasContent = Boolean(
    !props.isPreview &&
      props.popup?.enabled &&
      (props.popup.imageUrl || props.popup.title?.trim())
  );

  if (!hasContent) return null;

  return <DynamicWelcomePopup {...props} />;
}
