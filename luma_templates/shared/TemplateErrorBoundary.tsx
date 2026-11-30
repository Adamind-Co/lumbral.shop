"use client";

import React from "react";

interface TemplateErrorBoundaryProps {
  templateId: string;
  storeName: string;
  whatsappUrl?: string;
  children: React.ReactNode;
}

interface TemplateErrorBoundaryState {
  hasError: boolean;
}

/**
 * Isolates template rendering errors so a broken template never crashes the entire storefront.
 */
export class TemplateErrorBoundary extends React.Component<
  TemplateErrorBoundaryProps,
  TemplateErrorBoundaryState
> {
  constructor(props: TemplateErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): TemplateErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error(
      `[TemplateErrorBoundary] Error rendering template "${this.props.templateId}":`,
      error,
      info.componentStack
    );
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          style={{
            minHeight: "60vh",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: "32px 20px",
            textAlign: "center",
            fontFamily: "var(--font-family)",
          }}
        >
          <h1 style={{ fontSize: "1.25rem", fontWeight: 700, marginBottom: 8 }}>
            {this.props.storeName}
          </h1>
          <p style={{ color: "#64748B", fontSize: "0.9rem", maxWidth: 360, marginBottom: 16 }}>
            Ocurrió un inconveniente al mostrar este diseño. Puedes recargar la página o escribirnos directamente.
          </p>
          <div style={{ display: "flex", gap: 10 }}>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                padding: "9px 16px",
                borderRadius: 9999,
                border: "1px solid #CBD5E1",
                background: "#FFFFFF",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Recargar
            </button>
            {this.props.whatsappUrl && (
              <a
                href={this.props.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  padding: "9px 16px",
                  borderRadius: 9999,
                  background: "#16A34A",
                  color: "#FFFFFF",
                  fontWeight: 600,
                  textDecoration: "none",
                }}
              >
                WhatsApp
              </a>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
