import Link from "next/link";
import { PauseCircle } from "lucide-react";

interface StorePausedViewProps {
  storeName: string;
}

export function StorePausedView({ storeName }: StorePausedViewProps) {
  return (
    <main
      style={{
        minHeight: "80vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "32px 20px",
      }}
    >
      <div
        style={{
          maxWidth: 480,
          width: "100%",
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 20,
          padding: "36px 28px",
          textAlign: "center",
          boxShadow: "0 12px 32px rgba(15, 23, 42, 0.06)",
        }}
      >
        <div
          style={{
            width: 56,
            height: 56,
            margin: "0 auto 16px",
            borderRadius: "999px",
            background: "#FEF3C7",
            color: "#D97706",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <PauseCircle size={30} />
        </div>

        <h1
          style={{
            fontSize: "1.35rem",
            fontWeight: 800,
            color: "#0F172A",
            marginBottom: 8,
          }}
        >
          Tienda temporalmente pausada
        </h1>
        <p
          style={{
            fontSize: "0.95rem",
            color: "#475569",
            lineHeight: 1.6,
            marginBottom: 24,
          }}
        >
          El catálogo de <strong>{storeName}</strong> no se encuentra disponible en este momento.
          Si eres el propietario, ingresa a tu panel para revisar el estado de tu tienda y
          suscripción.
        </p>

        <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
          <Link
            href="/login"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "10px 18px",
              borderRadius: 10,
              background: "#0F172A",
              color: "#FFFFFF",
              fontSize: "0.875rem",
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            Soy el dueño — Ir al panel
          </Link>
          <Link
            href="/"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "10px 18px",
              borderRadius: 10,
              background: "#F1F5F9",
              color: "#334155",
              fontSize: "0.875rem",
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            Conocer Lumbral
          </Link>
        </div>
      </div>
    </main>
  );
}
