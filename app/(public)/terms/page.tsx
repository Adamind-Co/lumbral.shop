import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Términos y Condiciones | Lumbral",
  description:
    "Términos y condiciones de uso de la plataforma Lumbral by Adamind Labs en Colombia.",
};

export default function TermsPage() {
  return (
    <main
      style={{
        maxWidth: 780,
        margin: "0 auto",
        padding: "48px 20px 72px",
        color: "#0F172A",
        lineHeight: 1.7,
      }}
    >
      <Link
        href="/"
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          fontSize: "0.875rem",
          fontWeight: 600,
          color: "#4F46E5",
          textDecoration: "none",
          marginBottom: 24,
        }}
      >
        ← Volver a Lumbral
      </Link>

      <h1 style={{ fontSize: "2rem", fontWeight: 800, marginBottom: 8 }}>
        Términos y Condiciones de Uso
      </h1>
      <p style={{ color: "#64748B", fontSize: "0.9rem", marginBottom: 32 }}>
        Última actualización: diciembre de 2026 · Lumbral (Adamind Labs) — https://lumbral.shop
      </p>

      <section style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: "1.2rem", fontWeight: 700, marginBottom: 8 }}>
          1. Objeto del servicio
        </h2>
        <p>
          Lumbral, operado por <strong>Adamind Labs</strong>, ofrece a comercios y emprendimientos
          una plataforma de software como servicio (SaaS) para publicar catálogos digitales de
          productos y recibir solicitudes de pedido a través de WhatsApp. Lumbral provee la
          infraestructura tecnológica y no actúa como intermediario comercial ni vendedor directo de
          los productos ofrecidos por cada comercio.
        </p>
      </section>

      <section style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: "1.2rem", fontWeight: 700, marginBottom: 8 }}>
          2. Cuentas de acceso y habilitación
        </h2>
        <p>
          El acceso a los paneles administrativos de Lumbral se realiza mediante invitación o
          habilitación directa por parte del equipo de Lumbral. Cada titular de cuenta es
          responsable por la confidencialidad de sus credenciales y por toda la información,
          precios, descripciones e imágenes publicadas en su tienda pública.
        </p>
      </section>

      <section style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: "1.2rem", fontWeight: 700, marginBottom: 8 }}>
          3. Planes, tarifas y suscripciones
        </h2>
        <p>
          Lumbral no cobra comisiones por transacción ni sobre las ventas gestionadas por el
          comercio. El servicio se rige por planes de suscripción vigentes (plan base desde
          $20.000 COP mensuales o tarifas personalizadas acordadas por escrito). La falta de
          renovación tras el periodo de gracia puede implicar la pausa temporal del catálogo
          público hasta regularizar el pago.
        </p>
      </section>

      <section style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: "1.2rem", fontWeight: 700, marginBottom: 8 }}>
          4. Contenido permitido y propiedad intelectual
        </h2>
        <p>
          El comercio declara contar con autorización sobre las marcas, fotografías y textos que
          carga en su catálogo, y se compromete a no comercializar bienes ilícitos ni contenidos
          contrarios a la legislación colombiana. Lumbral conserva los derechos sobre su código,
          diseño, marca y plantillas.
        </p>
      </section>

      <section style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: "1.2rem", fontWeight: 700, marginBottom: 8 }}>
          5. Disponibilidad y soporte
        </h2>
        <p>
          Realizamos esfuerzos continuos para mantener la disponibilidad de la plataforma y copias
          de respaldo periódicas. Para soporte técnico, solicitudes comerciales o aclaraciones,
          puedes escribirnos desde el módulo de soporte en tu panel o a{" "}
          <a href="mailto:soporte@lumbral.shop" style={{ color: "#4F46E5" }}>
            soporte@lumbral.shop
          </a>
          .
        </p>
      </section>
    </main>
  );
}
