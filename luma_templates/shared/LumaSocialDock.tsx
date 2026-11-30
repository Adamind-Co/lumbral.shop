"use client";

import React, { useEffect, useState } from "react";
import { X } from "lucide-react";

interface LumaSocialDockProps {
  tenantId: string;
  instagramUrl: string | null;
  facebookUrl: string | null;
  tiktokUrl: string | null;
  isPreview?: boolean;
}

function InstagramIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

function FacebookIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
    </svg>
  );
}

function TikTokIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5" />
    </svg>
  );
}

/**
 * Botones flotantes discretos de redes sociales (solo IG, Facebook y TikTok)
 * en la esquina inferior izquierda. Al cerrarse con × se oculta por el resto de la sesión.
 */
export function LumaSocialDock({
  tenantId,
  instagramUrl,
  facebookUrl,
  tiktokUrl,
  isPreview = false,
}: LumaSocialDockProps) {
  const storageKey = `luma_social_dock_dismissed_${tenantId}`;
  const [dismissed, setDismissed] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      if (sessionStorage.getItem(storageKey) === "1") {
        setDismissed(true);
      }
    } catch {
      // sessionStorage unavailable
    }
  }, [storageKey]);

  const links = [
    instagramUrl ? { id: "ig", label: "Instagram", href: instagramUrl, icon: <InstagramIcon /> } : null,
    facebookUrl ? { id: "fb", label: "Facebook", href: facebookUrl, icon: <FacebookIcon /> } : null,
    tiktokUrl ? { id: "tt", label: "TikTok", href: tiktokUrl, icon: <TikTokIcon /> } : null,
  ].filter(Boolean) as Array<{ id: string; label: string; href: string; icon: React.ReactNode }>;

  if (isPreview || !mounted || dismissed || links.length === 0) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(storageKey, "1");
    } catch {
      // ignore
    }
  };

  return (
    <div
      style={{
        position: "fixed",
        left: 12,
        bottom: 16,
        zIndex: 34,
        display: "flex",
        alignItems: "center",
        gap: 6,
        padding: "5px 7px",
        borderRadius: 9999,
        background: "rgba(255, 255, 255, 0.92)",
        backdropFilter: "blur(8px)",
        border: "1px solid rgba(15, 23, 42, 0.1)",
        boxShadow: "0 4px 14px rgba(15, 23, 42, 0.12)",
      }}
      aria-label="Redes sociales"
    >
      {links.map((item) => (
        <a
          key={item.id}
          href={item.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={item.label}
          title={item.label}
          style={{
            width: 30,
            height: 30,
            borderRadius: 9999,
            background: "#F8FAFC",
            color: "#0F172A",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            textDecoration: "none",
            border: "1px solid #E2E8F0",
          }}
        >
          {item.icon}
        </a>
      ))}
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Ocultar redes sociales"
        title="Cerrar"
        style={{
          width: 22,
          height: 22,
          borderRadius: 9999,
          border: "none",
          background: "transparent",
          color: "#64748B",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          cursor: "pointer",
          padding: 0,
        }}
      >
        <X size={13} />
      </button>
    </div>
  );
}
