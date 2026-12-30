import type { Metadata, Viewport } from "next";
import { Fredoka, Inter, Plus_Jakarta_Sans } from "next/font/google";
import localFont from "next/font/local";
import { UmamiScripts } from "@/components/analytics/umami-scripts";
import { ClarityAnalytics } from "@/components/analytics/clarity";
import { GoogleTagManager } from "@/components/analytics/google-tag-manager";
import { getEnv } from "@/lib/config/env";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--bk-font-display",
  display: "swap",
});

const fredoka = Fredoka({
  subsets: ["latin"],
  weight: "variable",
  variable: "--pt-font-display",
  display: "swap",
});

const bebas = localFont({
  src: '../public/fonts/BebasNeue-Regular.ttf',
  variable: '--font-bebas',
  display: 'swap',
});


const BASE_URL = process.env.NEXT_PUBLIC_APP_URL ?? "https://lumbral.shop";

export const metadata: Metadata = {
  metadataBase: new URL(BASE_URL),
  title: {
    default: "Lumbral — Catálogos Online Flexibles para Vender por WhatsApp",
    template: "%s | Lumbral",
  },
  description:
    "Publica tu catálogo online en minutos, comparte un solo enlace y recibe pedidos ordenados directo en tu WhatsApp sin comisiones por venta.",
  keywords: [
    "Lumbral",
    "catálogo online WhatsApp",
    "catálogo digital para negocios",
    "tienda virtual Colombia",
    "vender por WhatsApp",
    "catálogo de productos online",
    "SaaS ecommerce Colombia",
  ],
  authors: [{ name: "Adamind Labs", url: "https://adamind.cloud" }],
  creator: "Adamind Labs",
  publisher: "Lumbral",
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
    alternateLocale: "es",
    url: BASE_URL,
    siteName: "Lumbral",
    title: "Lumbral — Tu Catálogo Online Flexible en un Solo Enlace",
    description:
      "Publica tus productos online, actualízalos al instante y recibe pedidos directo en tu WhatsApp sin comisiones.",
    images: [
      {
        url: "/images/og-image.png",
        width: 1200,
        height: 630,
        alt: "Lumbral — Catálogos Online para Vender por WhatsApp",
        type: "image/png",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    site: "@adamind_co",
    creator: "@adamind_co",
    title: "Lumbral — Tu Catálogo Online Flexible en un Solo Enlace",
    description:
      "Crea tu catálogo digital en minutos y vende directo por WhatsApp sin comisiones.",
    images: ["/images/og-image.png"],
  },
  alternates: {
    canonical: BASE_URL,
    languages: {
      "es-CO": BASE_URL,
      es: BASE_URL,
    },
  },
  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/android-chrome-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/android-chrome-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    shortcut: "/favicon.ico",
  },
  manifest: "/site.webmanifest",
  category: "technology",
  classification: "SaaS, Catálogos Online, Comercio Electrónico",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: "#111C18",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { analytics } = getEnv();
  return (
    <html
      lang="es"
      dir="ltr"
      data-scroll-behavior="smooth"
      className={`${inter.variable} ${bebas.variable} ${plusJakarta.variable} ${fredoka.variable}`}
    >
      <body>
        {children}
        <UmamiScripts />
        {analytics.clarityEnabled && analytics.clarityProjectId && <ClarityAnalytics projectId={analytics.clarityProjectId} />}
        {analytics.gtmEnabled && <GoogleTagManager homeIds={analytics.gtmHomeIds} storeIds={analytics.gtmStoreIds} />}
      </body>
    </html>
  );
}

