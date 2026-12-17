"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  Clock,
  Footprints,
  ImagePlus,
  Menu,
  MessageCircle,
  Pencil,
  Plus,
  ShoppingBag,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import { buildCatalogDisplayUrl } from "@/lib/config/catalog-url";
import styles from "./page.module.css";

import type { ShoeVariant } from "@/components/landing/ShoeShowcase3D";

const ShoeShowcase3D = dynamic(
  () => import("@/components/landing/ShoeShowcase3D"),
  { ssr: false }
);

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger, useGSAP);
}

const WHATSAPP_NUMBER =
  process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ||
  process.env.NEXT_PUBLIC_LUMBRAL_WHATSAPP_NUMBER ||
  "573193035676";

function buildCatalogPreviewUrl(slug: string) {
  return buildCatalogDisplayUrl(slug);
}

function buildWhatsAppUrl(message: string) {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

function slugifyBusinessName(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 32);
}

const CTA_MESSAGES = {
  hero: "Hola Lumbral! Quiero crear mi catálogo en un solo enlace para recibir pedidos por WhatsApp.",
  productChip:
    "Hola Lumbral! Vi la demo de Tenis Urbano Arena y quiero un catálogo así para mis productos.",
  showcase:
    "Hola Lumbral! Quiero ahorrar tiempo enviando catálogos largos y tener un catálogo flexible.",
  final: "Hola Lumbral! Quiero activar mi catálogo online por WhatsApp.",
};

type DemoCategory = "Todos" | "Calzado" | "Accesorios" | "Ofertas";

interface DemoProduct {
  id: string;
  name: string;
  category: Exclude<DemoCategory, "Todos">;
  price: string;
  tag: string;
  available: boolean;
  accent: string;
}

const INITIAL_DEMO_PRODUCTS: DemoProduct[] = [
  {
    id: "p1",
    name: "Tenis Urbano Arena",
    category: "Calzado",
    price: "$185.000",
    tag: "Más vendido",
    available: true,
    accent: "#D94E1F",
  },
  {
    id: "p2",
    name: "Bolso Minimalista Lino",
    category: "Accesorios",
    price: "$125.000",
    tag: "Nueva colección",
    available: true,
    accent: "#0B3B2E",
  },
  {
    id: "p3",
    name: "Tenis Trail Terracota",
    category: "Ofertas",
    price: "$162.000",
    tag: "15% descuento",
    available: true,
    accent: "#D97706",
  },
  {
    id: "p4",
    name: "Gorra Sarga Grafito",
    category: "Accesorios",
    price: "$48.000",
    tag: "Edición limitada",
    available: false,
    accent: "#0F172A",
  },
];

interface AssemblyStage {
  id: number;
  title: string;
  partLabel: string;
  description: string;
  catalogStatus: string;
}

const ASSEMBLY_STAGES: AssemblyStage[] = [
  {
    id: 0,
    title: "Sube tus productos sin complicarte",
    partLabel: "Paso 1 · Carga rápida desde el celular",
    description:
      "Empieza por lo esencial: agrega nombre, fotos o vista de producto y precio base en minutos, sin saber de diseño ni programación.",
    catalogStatus: "Producto creado",
  },
  {
    id: 1,
    title: "Organiza tallas, variantes y categorías",
    partLabel: "Paso 2 · Variantes claras para tu cliente",
    description:
      "Muestra tallas disponibles y categorías ordenadas para que tu cliente elija lo que busca sin preguntarte uno por uno en el chat.",
    catalogStatus: "Tallas 37 a 42 activas",
  },
  {
    id: 2,
    title: "Actualiza precios y stock al instante",
    partLabel: "Paso 3 · Control total sin reenviar PDF",
    description:
      "Si lanzas una promoción o se agota una talla, actualizas en segundos. El enlace que ya compartiste en tus redes refleja el cambio solo.",
    catalogStatus: "Precio y stock en vivo",
  },
  {
    id: 3,
    title: "Comparte un enlace y vende por WhatsApp",
    partLabel: "Paso 4 · Pedidos listos para despachar",
    description:
      "Pon tu enlace en Instagram, estados o chats y recibe cada pedido resumido y ordenado directo en tu WhatsApp.",
    catalogStatus: "Publicado en vivo",
  },
];

const faqs = [
  {
    q: "¿Cuánto cuesta usar Lumbral o cobran comisión por cada venta?",
    a: "No cobramos comisiones por tus ventas. Cada negocio es distinto, por eso manejamos planes flexibles que se ajustan a tu etapa y tamaño, empezando desde $20.000/mes.",
  },
  {
    q: "¿Sirve si apenas estoy empezando mi emprendimiento?",
    a: "Sí. Lumbral está pensado justamente para ayudar a emprendimientos y negocios pequeños a digitalizarse con una imagen profesional, sin pagar costos de agencia ni desarrollos a la medida.",
  },
  {
    q: "¿Cómo me ayuda Lumbral a ahorrar tiempo frente a los catálogos en PDF?",
    a: "En lugar de enviar decenas de fotos sueltas o PDFs pesados a cada cliente, compartes un único enlace ligero. Tu cliente explora por categorías, ve precios actualizados y arma su pedido en segundos.",
  },
  {
    q: "¿Qué tan flexible es el catálogo si cambian mis precios o inventario?",
    a: "Totalmente flexible. Puedes cambiar precios, pausar productos agotados, crear colecciones por temporada o agregar nuevos artículos desde tu celular. El mismo enlace que ya compartiste se actualiza al instante.",
  },
  {
    q: "¿Mis clientes necesitan descargar alguna aplicación?",
    a: "No. Lumbral funciona 100% en el navegador de cualquier celular, diseñado mobile-first para cargar rápido incluso con datos móviles.",
  },
  {
    q: "¿Cómo recibo los pedidos de mis clientes?",
    a: "Tu cliente selecciona los productos que quiere y Lumbral envía el resumen ordenado directamente a tu chat de WhatsApp, listo para confirmar y despachar.",
  },
];

function LumaLogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="8" fill="#0F172A" />
      <path
        d="M11 10.5C11 9.67157 11.6716 9 12.5 9H15.5C16.3284 9 17 9.67157 17 10.5V21H24.5C25.3284 21 26 21.6716 26 22.5V25.5C26 26.3284 25.3284 27 24.5 27H12.5C11.6716 27 11 26.3284 11 25.5V10.5Z"
        fill="#FFFFFF"
      />
      <circle cx="23.5" cy="12.5" r="4" fill="#D94E1F" />
    </svg>
  );
}

export default function LandingClient() {
  const containerRef = useRef<HTMLDivElement>(null);
  const assemblySectionRef = useRef<HTMLElement>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [heroImgMissing, setHeroImgMissing] = useState(false);
  const [heroAdded, setHeroAdded] = useState(false);
  const [businessName, setBusinessName] = useState("");
  const [activeAssemblyStep, setActiveAssemblyStep] = useState(0);
  const [selectedShoeSize, setSelectedShoeSize] = useState("40");
  const [selectedVariant, setSelectedVariant] = useState<ShoeVariant>("arena");
  const [showcaseInStock, setShowcaseInStock] = useState(true);
  const [activeCategory, setActiveCategory] = useState<DemoCategory>("Todos");
  const [quickEditMode, setQuickEditMode] = useState(false);
  const [demoProducts, setDemoProducts] = useState<DemoProduct[]>(
    INITIAL_DEMO_PRODUCTS
  );
  const [demoCartIds, setDemoCartIds] = useState<string[]>(["p1"]);

  const toggleProductAvailability = (id: string) => {
    setDemoProducts((prev) =>
      prev.map((p) => (p.id === id ? { ...p, available: !p.available } : p))
    );
  };

  const toggleDemoCartItem = (id: string) => {
    setDemoCartIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const renderDemoIcon = (id: string) => {
    switch (id) {
      case "p1":
        return <Footprints size={19} />;
      case "p2":
        return <ShoppingBag size={19} />;
      case "p3":
        return <Tag size={19} />;
      default:
        return <Sparkles size={19} />;
    }
  };

  const businessSlug = slugifyBusinessName(businessName);
  const previewSlug = businessSlug || "tu-negocio";
  const previewCatalogUrl = buildCatalogPreviewUrl(previewSlug);
  const heroWhatsAppMessage = businessName.trim()
    ? `Hola Lumbral! Quiero crear el catálogo online para "${businessName.trim()}" con el enlace ${previewCatalogUrl}`
    : CTA_MESSAGES.hero;

  const handleHeroBuilderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    window.open(
      buildWhatsAppUrl(heroWhatsAppMessage),
      "_blank",
      "noopener,noreferrer"
    );
  };

  const visibleDemoProducts =
    activeCategory === "Todos"
      ? demoProducts
      : demoProducts.filter((p) => p.category === activeCategory);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add(
        {
          isDesktop: "(min-width: 960px)",
          reduceMotion: "(prefers-reduced-motion: reduce)",
        },
        (context) => {
          const { isDesktop, reduceMotion } = context.conditions ?? {};

          // Navbar scroll state
          ScrollTrigger.create({
            start: "top -40",
            end: 99999,
            toggleClass: {
              className: styles.navScrolled,
              targets: `.${styles.nav}`,
            },
          });

          if (reduceMotion) {
            setActiveAssemblyStep(3);
            return;
          }

          // Cohesive Hero Entrance Timeline (single orchestrated moment)
          const heroTl = gsap.timeline({
            defaults: { ease: "power3.out", duration: 0.6 },
          });
          heroTl
            .fromTo(
              ".hero-stagger",
              { y: 20, autoAlpha: 0 },
              { y: 0, autoAlpha: 1, stagger: 0.08 }
            )
            .fromTo(
              ".hero-chip",
              { y: 14, autoAlpha: 0, scale: 0.96 },
              { y: 0, autoAlpha: 1, scale: 1, stagger: 0.1, duration: 0.45 },
              "-=0.25"
            );

          // Scroll-driven catalog & 3D Shoe progression synced to each benefit card
          if (isDesktop && assemblySectionRef.current) {
            const stepEls = gsap.utils.toArray<HTMLElement>(
              ".assembly-step-trigger"
            );
            stepEls.forEach((stepEl, idx) => {
              ScrollTrigger.create({
                trigger: stepEl,
                start: "top 58%",
                end: "bottom 58%",
                onEnter: () => setActiveAssemblyStep(idx),
                onEnterBack: () => setActiveAssemblyStep(idx),
              });
            });
          }

          // Restrained entrance for interactive comparison & demo containers
          gsap.fromTo(
            ".compare-panel",
            { y: 22, autoAlpha: 0 },
            {
              y: 0,
              autoAlpha: 1,
              duration: 0.55,
              stagger: 0.12,
              ease: "power3.out",
              scrollTrigger: {
                trigger: `.${styles.comparisonGrid}`,
                start: "top 82%",
                once: true,
              },
            }
          );

          gsap.fromTo(
            ".phone-demo-anim",
            { y: 24, autoAlpha: 0 },
            {
              y: 0,
              autoAlpha: 1,
              duration: 0.6,
              ease: "power3.out",
              scrollTrigger: {
                trigger: `.${styles.demoInner}`,
                start: "top 82%",
                once: true,
              },
            }
          );
        }
      );

      return () => mm.revert();
    },
    { scope: containerRef }
  );

  const currentStage = ASSEMBLY_STAGES[activeAssemblyStep] ?? ASSEMBLY_STAGES[0];

  return (
    <div className={styles.page} ref={containerRef}>
      {/* ── NAVBAR ── */}
      <nav className={styles.nav}>
        <div className={styles.navInner}>
          <Link href="/" className={styles.navLogo} aria-label="Lumbral Inicio">
            <LumaLogoMark size={30} />
            <span className={styles.navLogoText}>Lumbral</span>
          </Link>

          <ul className={styles.navLinks}>
            <li>
              <a href="#como-funciona" className={styles.navLink}>
                Cómo funciona
              </a>
            </li>
            <li>
              <a href="#beneficios" className={styles.navLink}>
                Beneficios
              </a>
            </li>
            <li>
              <a href="#ver-demo" className={styles.navLink}>
                Demo interactiva
              </a>
            </li>
          </ul>

          <div className={styles.navActions}>
            <Link href="/login" className={styles.navLoginLink}>
              <span>Iniciar sesión</span>
              <ArrowUpRight size={15} />
            </Link>
          </div>

          <button
            type="button"
            className={styles.mobileMenuBtn}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? "Cerrar menú" : "Abrir menú"}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className={styles.mobileDrawer}>
            <a
              href="#como-funciona"
              className={styles.mobileNavLink}
              onClick={() => setMobileMenuOpen(false)}
            >
              Cómo funciona
            </a>
            <a
              href="#beneficios"
              className={styles.mobileNavLink}
              onClick={() => setMobileMenuOpen(false)}
            >
              Beneficios
            </a>
            <a
              href="#ver-demo"
              className={styles.mobileNavLink}
              onClick={() => setMobileMenuOpen(false)}
            >
              Demo interactiva
            </a>
            <a
              href="#faq"
              className={styles.mobileNavLink}
              onClick={() => setMobileMenuOpen(false)}
            >
              Preguntas frecuentes
            </a>
            <div className={styles.mobileDrawerDivider} />
            <Link
              href="/login"
              className={styles.mobileLoginBtn}
              onClick={() => setMobileMenuOpen(false)}
            >
              <span>Iniciar sesión</span>
              <ArrowUpRight size={16} />
            </Link>
            <a
              href={buildWhatsAppUrl(CTA_MESSAGES.hero)}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.btnPrimaryFull}
              onClick={() => setMobileMenuOpen(false)}
            >
              <MessageCircle size={18} />
              <span>Crear mi catálogo</span>
            </a>
          </div>
        )}
      </nav>

      {/* ── HERO ── */}
      <header className={styles.hero}>
        <div className={styles.heroInner}>
          <div className={styles.heroTextCol}>
            <p className={`${styles.heroTrustTag} hero-stagger`}>
              Planes desde $20.000/mes sin comisiones por venta
            </p>

            <h1 className={`${styles.heroTitle} hero-stagger`}>
              Tu catálogo en un solo enlace.
            </h1>

            <p className={`${styles.heroSub} hero-stagger`}>
              Presenta tus productos con imagen profesional sin pagar costos de
              agencia. Actualiza precios o tallas desde tu celular y recibe
              pedidos ordenados por WhatsApp.
            </p>

            {/* Interactive Link Preview + WhatsApp Trigger */}
            <form
              onSubmit={handleHeroBuilderSubmit}
              className={`${styles.heroBuilderForm} hero-stagger`}
            >
              <label
                htmlFor="hero-business-name"
                className={styles.heroBuilderLabel}
              >
                ¿Cómo se llama tu negocio? Mira cómo quedaría tu enlace:
              </label>
              <div className={styles.heroBuilderRow}>
                <input
                  id="hero-business-name"
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="Ej: Calzado Arena"
                  className={styles.heroBuilderInput}
                  maxLength={48}
                />
                <button type="submit" className={styles.btnPrimaryLg}>
                  <MessageCircle size={18} />
                  <span>Crear mi catálogo</span>
                </button>
              </div>
              <div className={styles.heroLinkPreview}>
                <span className={styles.heroLinkDot} aria-hidden="true" />
                <span>Tu enlace:</span>
                <strong className={styles.heroLinkSlug}>
                  {previewCatalogUrl}
                </strong>
              </div>
            </form>

            <div className={`${styles.heroSecondaryRow} hero-stagger`}>
              <a href="#como-funciona" className={styles.heroDemoLink}>
                <span>Ver cómo se arma tu catálogo</span>
                <ArrowUpRight size={16} />
              </a>
              <span className={styles.heroHelperNote}>
                Funciona directo en el navegador, sin instalar apps.
              </span>
            </div>
          </div>

          {/* Right Column: Real Sneaker Photo + Coherent Product & WhatsApp Chips */}
          <div className={`${styles.heroMediaCol} hero-stagger`}>
            <div className={styles.heroPhotoCard}>
              {!heroImgMissing ? (
                <img
                  src="/images/luma/hero-product.jpg"
                  alt="Tenis Urbano Arena exhibido en catálogo Lumbral"
                  className={styles.heroPhotoImg}
                  onError={() => setHeroImgMissing(true)}
                />
              ) : (
                <div className={styles.heroPhotoPlaceholder}>
                  <div className={styles.heroPlaceholderBadge}>
                    <ImagePlus size={28} strokeWidth={1.75} />
                    <span>Espacio para tu foto</span>
                    <small>public/images/luma/hero-product.jpg</small>
                  </div>
                </div>
              )}

              {/* Floating Product Price Chip */}
              <div className={`${styles.floatingProductCard} hero-chip`}>
                <div className={styles.floatingProductMeta}>
                  <div className={styles.floatingProductTitleRow}>
                    <span
                      className={styles.floatingProductDot}
                      aria-hidden="true"
                    />
                    <span className={styles.floatingProductName}>
                      Tenis Urbano Arena
                    </span>
                  </div>
                  <span className={styles.floatingProductPrice}>$185.000</span>
                </div>
                <button
                  type="button"
                  onClick={() => setHeroAdded((prev) => !prev)}
                  className={`${styles.floatingAddBtn} ${
                    heroAdded ? styles.floatingAddBtnAdded : ""
                  }`}
                  aria-label={
                    heroAdded
                      ? "Quitar Tenis Urbano Arena del pedido de muestra"
                      : "Probar agregar Tenis Urbano Arena al pedido"
                  }
                  aria-pressed={heroAdded}
                >
                  {heroAdded ? (
                    <Check size={16} strokeWidth={2.75} />
                  ) : (
                    <Plus size={17} strokeWidth={2.5} />
                  )}
                </button>
              </div>

              {/* Floating WhatsApp Speech Bubble */}
              <a
                href={buildWhatsAppUrl(CTA_MESSAGES.productChip)}
                target="_blank"
                rel="noopener noreferrer"
                className={`${styles.floatingWaBubble} hero-chip`}
              >
                <MessageCircle size={17} />
                <div className={styles.floatingWaTextWrap}>
                  <span>
                    {heroAdded
                      ? "¡Hola! Quiero 1x Tenis Urbano Arena"
                      : "¡Quiero este par!"}
                  </span>
                  <span className={styles.floatingWaTime}>
                    {heroAdded
                      ? "Listo para enviar · 11:04"
                      : "Toca para pedir · 11:04"}
                  </span>
                </div>
              </a>
            </div>
          </div>
        </div>
      </header>

      {/* ── 3D SNEAKER ASSEMBLY SHOWCASE (HOW IT WORKS) ── */}
      <section
        className={styles.assemblySection}
        id="como-funciona"
        ref={assemblySectionRef}
      >
        <div className={styles.assemblyContainer}>
          <div className={styles.sectionHeaderLeft}>
            <span className={styles.sectionTag}>
              Vista de producto en vivo
            </span>
            <h2 className={styles.sectionTitleLeft}>
              Así ve tu cliente cada producto al tocarlo en tu catálogo
            </h2>
            <p className={styles.sectionSub}>
              Explora la ficha de producto haciendo scroll o tocando las
              tarjetas. Puedes girar el tenis en 3D, cambiar color y talla, y
              ver cómo el pedido llega listo a tu WhatsApp.
            </p>
          </div>

          <div className={styles.assemblyGrid}>
            {/* Sticky Product Detail View (what customers see after clicking an item) */}
            <div className={styles.stageStickyWrap}>
              <div className={styles.stageCard}>
                {/* Product Detail Top Bar */}
                <div className={styles.stageTopBar}>
                  <span className={styles.stageBackBtn}>
                    <ArrowLeft size={14} />
                    <span>Volver al catálogo</span>
                  </span>
                  <div className={styles.stageTopMeta}>
                    <span className={styles.stageProductLabel}>
                      {buildCatalogPreviewUrl("calzado-arena")}
                    </span>
                    <span className={styles.stageCartPill} aria-hidden="true">
                      <ShoppingBag size={13} />
                      <span>1</span>
                    </span>
                  </div>
                </div>

                {/* 3D Product Hero Viewport */}
                <div
                  className={`${styles.canvasBox} ${
                    activeAssemblyStep === 0 ? styles.detailSectionFocused : ""
                  }`}
                >
                  <span className={styles.canvasBadge3D}>
                    Vista 3D · Arrastra para girar
                  </span>
                  <ShoeShowcase3D
                    activeStep={activeAssemblyStep}
                    variant={selectedVariant}
                    inStock={activeAssemblyStep === 2 ? showcaseInStock : true}
                    className={styles.canvasBox}
                  />
                </div>

                {/* Full Product Detail Body */}
                <div className={styles.stageCatalogBody}>
                  {/* Category, Title, Description & Price */}
                  <div
                    className={`${styles.detailBlock} ${
                      activeAssemblyStep === 0 || activeAssemblyStep === 2
                        ? styles.detailBlockFocused
                        : ""
                    }`}
                  >
                    <div className={styles.detailMetaRow}>
                      <span className={styles.detailCategoryPill}>Calzado</span>
                      <span
                        className={`${styles.detailStockPill} ${
                          activeAssemblyStep === 2 && !showcaseInStock
                            ? styles.detailStockPillOut
                            : ""
                        }`}
                      >
                        {activeAssemblyStep === 2 && !showcaseInStock
                          ? "Agotado"
                          : "12 disponibles"}
                      </span>
                    </div>

                    <div className={styles.stageProductHeader}>
                      <span className={styles.stageProductTitle}>
                        Tenis Urbano Arena
                      </span>
                      <div className={styles.stagePriceRow}>
                        {activeAssemblyStep === 2 ? (
                          <>
                            <span className={styles.stagePriceOld}>$185.000</span>
                            <span className={styles.stagePriceCurrent}>
                              $169.000
                            </span>
                          </>
                        ) : (
                          <span className={styles.stagePriceCurrent}>
                            $185.000
                          </span>
                        )}
                      </div>
                    </div>

                    <p className={styles.detailDescription}>
                      Capellada en malla transpirable con refuerzos en gamuza y
                      suela de caucho antideslizante para uso diario.
                    </p>

                    {activeAssemblyStep === 2 && (
                      <div className={styles.stageStockRow}>
                        <span>
                          {showcaseInStock
                            ? "Precio promocional y stock activos"
                            : "Referencia pausada en tu enlace"}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowcaseInStock((prev) => !prev)}
                          className={styles.stageStockToggleBtn}
                        >
                          {showcaseInStock ? "Simular agotado" : "Reactivar stock"}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Color & Size Variants (always visible like a real Product Detail) */}
                  <div
                    className={`${styles.stageDynamicPanel} ${
                      activeAssemblyStep === 1 ? styles.detailBlockFocused : ""
                    }`}
                  >
                    <span className={styles.stagePanelLabel}>
                      Color:{" "}
                      <strong>
                        {selectedVariant === "arena"
                          ? "Arena"
                          : selectedVariant === "bosque"
                            ? "Bosque"
                            : "Grafito"}
                      </strong>{" "}
                      · Talla: <strong>{selectedShoeSize}</strong>
                    </span>
                    <div className={styles.stageVariantRow}>
                      {(
                        [
                          { id: "arena", label: "Arena", color: "#D94E1F" },
                          { id: "bosque", label: "Bosque", color: "#0B3B2E" },
                          { id: "grafito", label: "Grafito", color: "#334155" },
                        ] as const
                      ).map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setSelectedVariant(v.id)}
                          aria-pressed={selectedVariant === v.id}
                          className={`${styles.stageVariantBtn} ${
                            selectedVariant === v.id
                              ? styles.stageVariantBtnActive
                              : ""
                          }`}
                        >
                          <span
                            className={styles.stageVariantSwatch}
                            style={{ backgroundColor: v.color }}
                            aria-hidden="true"
                          />
                          <span>{v.label}</span>
                        </button>
                      ))}
                    </div>
                    <div className={styles.stageSizeRow}>
                      {["37", "38", "39", "40", "41", "42"].map((size) => (
                        <button
                          key={size}
                          type="button"
                          onClick={() => setSelectedShoeSize(size)}
                          aria-pressed={selectedShoeSize === size}
                          className={`${styles.stageSizeChip} ${
                            selectedShoeSize === size
                              ? styles.stageSizeChipActive
                              : ""
                          }`}
                        >
                          {size}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Product Detail Primary Action + Live WhatsApp Summary */}
                  <div
                    className={`${styles.detailCtaWrap} ${
                      activeAssemblyStep === 3 ? styles.detailBlockFocused : ""
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveAssemblyStep(3)}
                      className={styles.detailWhatsappBtn}
                    >
                      <MessageCircle size={16} />
                      <span>
                        Pedir por WhatsApp ·{" "}
                        {activeAssemblyStep === 2 ? "$169.000" : "$185.000"}
                      </span>
                    </button>

                    {activeAssemblyStep === 3 && (
                      <div className={styles.stageWaPreview}>
                        <MessageCircle size={15} />
                        <span>
                          &ldquo;¡Hola! Quiero pedir: Tenis Urbano (
                          {selectedVariant === "arena"
                            ? "Arena"
                            : selectedVariant === "bosque"
                              ? "Bosque"
                              : "Grafito"}{" "}
                          · Talla {selectedShoeSize}) · $185.000&rdquo;
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className={styles.stageFooter}>
                  <span>Ficha de producto · {currentStage.catalogStatus}</span>
                  <div
                    className={styles.stageDots}
                    role="tablist"
                    aria-label="Vistas de la ficha de producto"
                  >
                    {ASSEMBLY_STAGES.map((stage) => (
                      <button
                        key={stage.id}
                        type="button"
                        role="tab"
                        aria-selected={activeAssemblyStep === stage.id}
                        aria-label={stage.title}
                        onClick={() => setActiveAssemblyStep(stage.id)}
                        className={`${styles.stageDot} ${
                          activeAssemblyStep === stage.id
                            ? styles.stageDotActive
                            : ""
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* 4 Clean Benefit Cards (without step numbering or step name) */}
            <div className={styles.assemblyStepsCol}>
              {ASSEMBLY_STAGES.map((stage) => {
                const isActive = activeAssemblyStep === stage.id;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => setActiveAssemblyStep(stage.id)}
                    aria-pressed={isActive}
                    className={`assembly-step-trigger ${styles.assemblyStepBtn} ${
                      isActive ? styles.assemblyStepBtnActive : ""
                    }`}
                  >
                    <div className={styles.assemblyStepBody}>
                      <h3>{stage.title}</h3>
                      <p>{stage.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ── PROBLEM VS SOLUTION ── */}
      <section className={styles.comparisonSection} id="beneficios">
        <div className={styles.sectionHeader}>
          <span className={styles.sectionTag}>Ahorra tiempo cada día</span>
          <h2 className={styles.sectionTitle}>
            Deja atrás los catálogos largos en PDF
          </h2>
          <p className={styles.sectionSub}>
            Tus clientes deciden rápido desde el celular. Evita reenviar
            archivos cada semana cuando cambian tus precios o inventario.
          </p>
        </div>

        <div className={styles.comparisonGrid}>
          <article className={`${styles.cardBefore} compare-panel`}>
            <div className={styles.cardHeaderRow}>
              <span className={styles.badgeBefore}>Sin Lumbral</span>
              <h3>Lo que pasa hoy por chat</h3>
            </div>
            <ul className={styles.compareList}>
              <li>
                <span className={styles.crossMark} aria-hidden="true">
                  –
                </span>
                <span>
                  Enviar 25 fotos sueltas o un PDF pesado que se pierde en la
                  conversación.
                </span>
              </li>
              <li>
                <span className={styles.crossMark} aria-hidden="true">
                  –
                </span>
                <span>
                  Rehacer y reenviar el archivo cada semana cuando cambia un
                  precio o se agota una talla.
                </span>
              </li>
              <li>
                <span className={styles.crossMark} aria-hidden="true">
                  –
                </span>
                <span>
                  Responder uno por uno{" "}
                  <em>&ldquo;¿qué precio tiene?&rdquo;</em> y{" "}
                  <em>&ldquo;¿aún lo tienes?&rdquo;</em>.
                </span>
              </li>
            </ul>
          </article>

          <article className={`${styles.cardAfter} compare-panel`}>
            <div className={styles.cardHeaderRow}>
              <span className={styles.badgeAfter}>Con Lumbral</span>
              <h3>Tu catálogo vivo, sin enredos</h3>
            </div>
            <ul className={styles.compareList}>
              <li>
                <span className={styles.checkMark}>
                  <Check size={15} strokeWidth={3} />
                </span>
                <span>
                  Un único enlace ligero que abre al instante en cualquier
                  celular sin descargar apps.
                </span>
              </li>
              <li>
                <span className={styles.checkMark}>
                  <Check size={15} strokeWidth={3} />
                </span>
                <span>
                  Actualiza precios, variantes o pausa agotados en segundos sin
                  reenviar links.
                </span>
              </li>
              <li>
                <span className={styles.checkMark}>
                  <Check size={15} strokeWidth={3} />
                </span>
                <span>
                  Recibe cada pedido ordenado en tu WhatsApp, listo para
                  confirmar y despachar.
                </span>
              </li>
            </ul>
            <div className={styles.compareWaPreview}>
              <span className={styles.compareWaLabel}>
                Así llega a tu WhatsApp
              </span>
              <p className={styles.compareWaText}>
                &ldquo;¡Hola! Quiero pedir: 1x Tenis Urbano Arena ($185.000) ·
                Total: $185.000&rdquo;
              </p>
            </div>
          </article>
        </div>
      </section>

      {/* ── INTERACTIVE FLEXIBILITY DEMO ── */}
      <section className={styles.demoSection} id="ver-demo">
        <div className={styles.demoInner}>
          <div className={styles.demoTextCol}>
            <span className={styles.sectionTag}>Flexibilidad en vivo</span>
            <h2 className={styles.sectionTitleLeft}>
              Prueba lo fácil que es adaptar tu catálogo
            </h2>
            <p className={styles.demoSub}>
              Filtra por categoría o activa el <strong>Modo flexible</strong>{" "}
              para pausar y reactivar productos al instante. Así de rápido
              actualizas tu tienda desde el celular.
            </p>

            <div className={styles.demoFeatureList}>
              <div className={styles.demoFeatureItem}>
                <Clock size={18} className={styles.demoFeatureIcon} />
                <span>Ahorra horas enviando un solo link por chat o bio</span>
              </div>
              <div className={styles.demoFeatureItem}>
                <SlidersHorizontal
                  size={18}
                  className={styles.demoFeatureIcon}
                />
                <span>Edita precios y stock sin perder el mismo enlace</span>
              </div>
              <div className={styles.demoFeatureItem}>
                <Smartphone size={18} className={styles.demoFeatureIcon} />
                <span>Diseñado para navegar con el pulgar en móvil</span>
              </div>
            </div>

            <a
              href={buildWhatsAppUrl(CTA_MESSAGES.showcase)}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.btnPrimaryLg}
            >
              <MessageCircle size={18} />
              <span>Quiero mi catálogo así</span>
            </a>
          </div>

          <div className={`${styles.demoPhoneCol} phone-demo-anim`}>
            <div className={styles.phoneFrame}>
              <div className={styles.phoneNotch} aria-hidden="true" />
              <div className={styles.phoneHeader}>
                <div>
                  <span className={styles.phoneBrandTag}>
                    {buildCatalogPreviewUrl("calzado-arena")}
                  </span>
                  <h3 className={styles.phoneStoreName}>Catálogo Flexible</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setQuickEditMode((prev) => !prev)}
                  className={`${styles.quickEditPill} ${
                    quickEditMode ? styles.quickEditPillActive : ""
                  }`}
                >
                  <Pencil size={12} />
                  <span>{quickEditMode ? "Editando" : "Modo flexible"}</span>
                </button>
              </div>

              {quickEditMode && (
                <div className={styles.quickEditHint}>
                  Toca cualquier producto para pausarlo o activarlo al instante
                </div>
              )}

              <div
                className={styles.phoneCategories}
                role="tablist"
                aria-label="Categorías de demo"
              >
                {(
                  ["Todos", "Calzado", "Accesorios", "Ofertas"] as DemoCategory[]
                ).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={activeCategory === cat}
                    onClick={() => setActiveCategory(cat)}
                    className={`${styles.phoneCatBtn} ${
                      activeCategory === cat ? styles.phoneCatBtnActive : ""
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className={styles.phoneProductList}>
                {visibleDemoProducts.map((product) => {
                  const inCart = demoCartIds.includes(product.id);
                  return (
                    <div
                      key={product.id}
                      role={quickEditMode ? "button" : undefined}
                      tabIndex={quickEditMode ? 0 : undefined}
                      aria-pressed={quickEditMode ? product.available : undefined}
                      onClick={() => {
                        if (quickEditMode) toggleProductAvailability(product.id);
                      }}
                      onKeyDown={(e) => {
                        if (
                          quickEditMode &&
                          (e.key === "Enter" || e.key === " ")
                        ) {
                          e.preventDefault();
                          toggleProductAvailability(product.id);
                        }
                      }}
                      className={`${styles.phoneProductCard} ${
                        !product.available ? styles.phoneProductUnavailable : ""
                      } ${quickEditMode ? styles.phoneProductEditable : ""}`}
                    >
                      <div
                        className={styles.phoneProductThumb}
                        style={{
                          backgroundColor: `${product.accent}14`,
                          color: product.accent,
                        }}
                      >
                        {renderDemoIcon(product.id)}
                      </div>
                      <div className={styles.phoneProductInfo}>
                        <div className={styles.phoneProductTop}>
                          <span className={styles.phoneProductTag}>
                            {product.tag}
                          </span>
                          {!product.available && (
                            <span className={styles.phoneOutOfStock}>
                              Pausado
                            </span>
                          )}
                        </div>
                        <p className={styles.phoneProductName}>{product.name}</p>
                        <p className={styles.phoneProductPrice}>
                          {product.price}
                        </p>
                      </div>
                      {quickEditMode ? (
                        <span className={styles.phoneToggleBadge}>
                          {product.available ? "Activo" : "Oculto"}
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!product.available}
                          onClick={() => toggleDemoCartItem(product.id)}
                          className={`${styles.phoneAddChip} ${
                            inCart && product.available
                              ? styles.phoneAddChipActive
                              : ""
                          }`}
                          aria-label={
                            inCart
                              ? `Quitar ${product.name} de la demo`
                              : `Agregar ${product.name} a la demo`
                          }
                        >
                          {inCart && product.available ? (
                            <Check size={14} strokeWidth={2.75} />
                          ) : (
                            <Plus size={14} strokeWidth={2.5} />
                          )}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <a
                href={buildWhatsAppUrl(CTA_MESSAGES.showcase)}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.phoneBottomCta}
              >
                <MessageCircle size={16} />
                <span>
                  {demoCartIds.length > 0
                    ? `Pedir por WhatsApp (${demoCartIds.length} en carrito)`
                    : "Pedir o crear el mío por WhatsApp"}
                </span>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* ── FAQ ── */}
      <section className={styles.faqSection} id="faq">
        <div className={styles.sectionHeader}>
          <span className={styles.sectionTag}>Dudas frecuentes</span>
          <h2 className={styles.sectionTitle}>Todo lo que necesitas saber</h2>
        </div>

        <div className={styles.faqList}>
          {faqs.map((faq, i) => (
            <details key={i} className={styles.faqItem}>
              <summary className={styles.faqQuestion}>
                <span>{faq.q}</span>
                <span className={styles.faqPlus} aria-hidden="true">
                  <Plus size={17} strokeWidth={2.25} />
                </span>
              </summary>
              <p className={styles.faqAnswer}>{faq.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* ── FINAL CTA ── */}
      <section className={styles.ctaSection}>
        <div className={styles.ctaCard}>
          <p className={styles.ctaEyebrow}>
            Digitaliza tu negocio desde $20.000/mes sin comisiones por venta
          </p>
          <h2 className={styles.ctaTitle}>
            Haz crecer tu emprendimiento con un catálogo de calidad
          </h2>
          <p className={styles.ctaSub}>
            Escríbenos por WhatsApp sin compromiso. Te ayudamos a activar tu
            catálogo con un plan justo para la etapa de tu negocio.
          </p>
          <div className={styles.ctaActions}>
            <a
              href={buildWhatsAppUrl(CTA_MESSAGES.final)}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.btnWaLightLg}
            >
              <MessageCircle size={19} />
              <span>Hablar por WhatsApp ahora</span>
              <ArrowRight size={17} />
            </a>
          </div>
        </div>
      </section>

      {/* ── FOOTER ── */}
      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <div className={styles.footerBrand}>
            <div className={styles.footerLogo}>
              <LumaLogoMark size={28} />
              <span className={styles.footerLogoText}>Lumbral</span>
            </div>
            <p className={styles.footerTagline}>
              Un producto de Adamind Labs. Catálogos online flexibles para
              negocios que venden por WhatsApp.
            </p>
          </div>

          <div className={styles.footerCol}>
            <span className={styles.footerColTitle}>Explorar</span>
            <ul className={styles.footerLinks}>
              <li>
                <a href="#como-funciona" className={styles.footerLink}>
                  Cómo funciona
                </a>
              </li>
              <li>
                <a href="#beneficios" className={styles.footerLink}>
                  Beneficios
                </a>
              </li>
              <li>
                <a href="#ver-demo" className={styles.footerLink}>
                  Demo interactiva
                </a>
              </li>
              <li>
                <a href="#faq" className={styles.footerLink}>
                  Preguntas frecuentes
                </a>
              </li>
            </ul>
          </div>

          <div className={styles.footerCol}>
            <span className={styles.footerColTitle}>Acceso</span>
            <ul className={styles.footerLinks}>
              <li>
                <a
                  href={buildWhatsAppUrl(CTA_MESSAGES.hero)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.footerLink}
                >
                  Crear mi catálogo
                </a>
              </li>
              <li>
                <Link href="/login" className={styles.footerLink}>
                  Iniciar sesión
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className={styles.footerBottom}>
          <p className={styles.footerCopy}>
            © {new Date().getFullYear()} Lumbral — Un producto de Adamind Labs
          </p>
          <div className={styles.footerLegal}>
            <Link href="/privacy" className={styles.footerCopyLink}>
              Privacidad
            </Link>
            <Link href="/terms" className={styles.footerCopyLink}>
              Términos
            </Link>
          </div>
        </div>
      </footer>

      {/* ── STICKY MOBILE WHATSAPP BAR ── */}
      <div className={styles.stickyMobileBar}>
        <a
          href={buildWhatsAppUrl(CTA_MESSAGES.hero)}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.stickyMobileBtn}
        >
          <MessageCircle size={18} />
          <span>Crear mi catálogo</span>
        </a>
      </div>
    </div>
  );
}
