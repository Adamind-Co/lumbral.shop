"use client";

import React, { useState } from "react";
import QRCode from "qrcode";
import { Copy, Check, Share2, QrCode, ExternalLink, Download, X } from "lucide-react";
import { toast } from "sonner";

interface SharePageCardProps {
  slug: string;
  businessName: string;
}

export function SharePageCard({ slug, businessName }: SharePageCardProps) {
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(false);

  const getPublicUrl = () => {
    if (typeof window !== "undefined") {
      return `${window.location.origin}/${slug}`;
    }
    return `https://luma.co/${slug}`;
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(getPublicUrl());
      setCopied(true);
      toast.success("Enlace copiado al portapapeles");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("No se pudo copiar el enlace");
    }
  };

  const handleShare = async () => {
    const url = getPublicUrl();
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: businessName,
          text: `Visita la página de ${businessName}`,
          url,
        });
        return;
      } catch {
        // User cancelled or Web Share unavailable; fallback to WhatsApp
      }
    }
    const waText = encodeURIComponent(`Mira nuestra página y catálogo en Luma: ${url}`);
    window.open(`https://wa.me/?text=${waText}`, "_blank");
  };

  const handleToggleQr = async () => {
    if (showQr) {
      setShowQr(false);
      return;
    }
    if (!qrDataUrl) {
      try {
        const dataUrl = await QRCode.toDataURL(getPublicUrl(), {
          width: 320,
          margin: 2,
          color: { dark: "#0F172A", light: "#FFFFFF" },
        });
        setQrDataUrl(dataUrl);
      } catch {
        toast.error("No se pudo generar el código QR");
        return;
      }
    }
    setShowQr(true);
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const link = document.createElement("a");
    link.href = qrDataUrl;
    link.download = `${slug}-luma-qr.png`;
    link.click();
  };

  return (
    <div
      style={{
        padding: "20px",
        borderRadius: "14px",
        border: "1px solid #E2E8F0",
        background: "#FFFFFF",
        display: "flex",
        flexDirection: "column",
        gap: "14px",
        marginTop: "12px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.04em" }}>
            Tu enlace público
          </div>
          <div style={{ fontSize: "0.95rem", fontWeight: 700, color: "#0F172A", marginTop: "2px", wordBreak: "break-all" }}>
            /{slug}
          </div>
        </div>
        <a
          href={`/${slug}`}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: "8px 12px",
            borderRadius: "10px",
            background: "#EFF6FF",
            color: "#1D4ED8",
            fontSize: "0.8125rem",
            fontWeight: 600,
            textDecoration: "none",
          }}
        >
          <ExternalLink size={14} />
          Abrir
        </a>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "8px" }}>
        <button
          type="button"
          onClick={handleCopy}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "6px",
            minHeight: "44px",
            padding: "10px 8px",
            borderRadius: "10px",
            border: copied ? "1px solid #86EFAC" : "1px solid #E2E8F0",
            background: copied ? "#DCFCE7" : "#F8FAFC",
            color: copied ? "#15803D" : "#0F172A",
            fontSize: "0.8125rem",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          {copied ? <Check size={16} /> : <Copy size={16} />}
          {copied ? "Copiado" : "Copiar"}
        </button>

        <button
          type="button"
          onClick={handleShare}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "6px",
            minHeight: "44px",
            padding: "10px 8px",
            borderRadius: "10px",
            border: "1px solid #E2E8F0",
            background: "#F8FAFC",
            color: "#0F172A",
            fontSize: "0.8125rem",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          <Share2 size={16} />
          Compartir
        </button>

        <button
          type="button"
          onClick={handleToggleQr}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "6px",
            minHeight: "44px",
            padding: "10px 8px",
            borderRadius: "10px",
            border: showQr ? "1px solid #2563EB" : "1px solid #E2E8F0",
            background: showQr ? "#EFF6FF" : "#F8FAFC",
            color: showQr ? "#1D4ED8" : "#0F172A",
            fontSize: "0.8125rem",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          <QrCode size={16} />
          Código QR
        </button>
      </div>

      {showQr && qrDataUrl && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "10px",
            padding: "16px",
            borderRadius: "12px",
            background: "#F8FAFC",
            border: "1px solid #E2E8F0",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", width: "100%", alignItems: "center" }}>
            <span style={{ fontSize: "0.8125rem", fontWeight: 600, color: "#334155" }}>
              QR de tu página
            </span>
            <button
              type="button"
              onClick={() => setShowQr(false)}
              aria-label="Cerrar QR"
              style={{ background: "none", border: "none", color: "#64748B", cursor: "pointer", padding: 4 }}
            >
              <X size={16} />
            </button>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={qrDataUrl}
            alt={`Código QR de ${businessName}`}
            width={180}
            height={180}
            style={{ borderRadius: "10px", background: "#FFFFFF", padding: "8px", border: "1px solid #E2E8F0" }}
          />
          <button
            type="button"
            onClick={handleDownloadQr}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "9px 14px",
              borderRadius: "10px",
              background: "#0F172A",
              color: "#FFFFFF",
              border: "none",
              fontSize: "0.8125rem",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            <Download size={15} />
            Descargar QR
          </button>
        </div>
      )}
    </div>
  );
}
