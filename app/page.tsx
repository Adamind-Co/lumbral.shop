import { getSession } from "@/lib/session";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import LandingClient from "./LandingClient";

/* ─── SEO METADATA ──────────────────────────────────────────────────────────
   Luma — Catálogos Online Flexibles para Negocios que Venden por WhatsApp
───────────────────────────────────────────────────────────────────────────── */
export const metadata: Metadata = {
  title: "Luma — Catálogos Online Flexibles para Vender por WhatsApp",
  description:
    "Publica tus productos online, ahorra tiempo dejando de enviar catálogos largos en PDF y actualiza precios o stock en segundos. Comparte un solo enlace y recibe pedidos en tu WhatsApp.",
  keywords: [
    "catálogo online WhatsApp",
    "catálogo digital para negocios",
    "catálogo virtual sin PDF",
    "vender por WhatsApp Colombia",
    "catálogo de productos online",
    "link de productos para negocios",
    "catálogo flexible ecommerce",
    "Luma catálogos",
  ],
  authors: [{ name: "Luma", url: "https://adamind.co" }],
  creator: "Luma",
  publisher: "Luma",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    type: "website",
    locale: "es_CO",
    url: process.env.NEXT_PUBLIC_APP_URL,
    siteName: "Luma",
    title: "Luma — Tu Catálogo Online Flexible en un Solo Enlace",
    description:
      "Deja de enviar catálogos largos. Publica tus productos online, actualízalos al instante y recibe pedidos directo en tu WhatsApp.",
    images: [
      {
        url: "/images/og-image.png",
        width: 1200,
        height: 630,
        alt: "Luma — Catálogos Online Flexibles para Negocios",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Luma — Tu Catálogo Online Flexible en un Solo Enlace",
    description:
      "Ahorra tiempo enviando catálogos largos. Publica tus productos online y vende directo por WhatsApp.",
    images: ["/images/og-image.png"],
  },
  alternates: {
    canonical: process.env.NEXT_PUBLIC_APP_URL,
    languages: {
      "es-CO": process.env.NEXT_PUBLIC_APP_URL,
      es: process.env.NEXT_PUBLIC_APP_URL,
    },
  },
  category: "technology",
};

/* ─── JSON-LD STRUCTURED DATA ─────────────────────────────────────────────── */
const organizationSchema = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Luma",
  url: process.env.NEXT_PUBLIC_APP_URL ?? "https://luma.adamind.cloud",
  logo: `${process.env.NEXT_PUBLIC_APP_URL ?? "https://luma.adamind.cloud"}/favicon.ico`,
  contactPoint: {
    "@type": "ContactPoint",
    contactType: "sales",
    availableLanguage: "Spanish",
  },
};

const softwareSchema = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Luma",
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web, iOS, Android",
  description:
    "Plataforma para que negocios publiquen sus productos online con catálogos flexibles, ahorren tiempo frente a catálogos largos y reciban pedidos por WhatsApp.",
};

const faqSchema = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: [
    {
      "@type": "Question",
      name: "¿Cuánto cuesta usar Luma o cobran comisión por cada venta?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "No cobramos comisiones por tus ventas. Cada negocio es distinto, por eso manejamos planes flexibles que se ajustan a tu etapa y tamaño, empezando desde $19.900/mes.",
      },
    },
    {
      "@type": "Question",
      name: "¿Sirve si apenas estoy empezando mi emprendimiento?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Sí. Luma está pensado justamente para ayudar a emprendimientos y negocios pequeños a digitalizarse con una imagen profesional, sin pagar costos de agencia ni desarrollos a la medida.",
      },
    },
    {
      "@type": "Question",
      name: "¿Cómo me ayuda Luma a ahorrar tiempo frente a los catálogos en PDF?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "En lugar de enviar decenas de fotos o archivos PDF pesados a cada cliente, compartes un único enlace ligero. Tu cliente navega por categorías, filtra productos y arma su pedido en segundos.",
      },
    },
    {
      "@type": "Question",
      name: "¿Qué tan flexible es el catálogo si cambian mis precios o el inventario?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Totalmente flexible. Puedes cambiar precios, ocultar productos agotados, crear colecciones temporales o agregar nuevos artículos en segundos, y el enlace que ya compartiste se actualiza automáticamente.",
      },
    },
    {
      "@type": "Question",
      name: "¿Mis clientes necesitan descargar alguna aplicación?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "No. Luma funciona 100% en el navegador del celular, optimizado para cargar rápido incluso con datos móviles.",
      },
    },
    {
      "@type": "Question",
      name: "¿Cómo recibo los pedidos de mis clientes?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Cuando tu cliente selecciona sus productos, Luma genera un resumen claro y ordenado que llega directamente a tu WhatsApp para que cierres la venta sin enredos.",
      },
    },
  ],
};

/* ─── PAGE ──────────────────────────────────────────────────────────────── */
export default async function HomePage() {
  const session = await getSession();
  if (session) redirect("/dashboard/inicio");

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <LandingClient />
    </>
  );
}
