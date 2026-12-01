"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Clock,
  Coffee,
  Flame,
  ImagePlus,
  Layers,
  Menu,
  MessageCircle,
  Pencil,
  Plus,
  Share2,
  ShoppingBag,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import styles from "./page.module.css";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger, useGSAP);
}

const WHATSAPP_NUMBER = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "573000000000";
const CATALOG_BASE_DOMAIN = (
  process.env.NEXT_PUBLIC_CATALOG_BASE_URL ||
  process.env.NEXT_PUBLIC_APP_URL ||
  "luma.adamind.cloud"
)
  .replace(/^https?:\/\//, "")
  .replace(/\/+$/, "");
const CATALOG_PATH_PREFIX = (
  process.env.NEXT_PUBLIC_CATALOG_PATH_PREFIX ?? ""
).replace(/\/+$/, "");

function buildCatalogPreviewUrl(slug: string) {
  return `${CATALOG_BASE_DOMAIN}${CATALOG_PATH_PREFIX}/${slug}`;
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
  hero: "Hola Luma! Quiero crear mi catálogo en un solo enlace para recibir pedidos por WhatsApp.",
  productChip: "Hola Luma! Vi la demo de Luma y quiero un catálogo así para mis productos.",
  showcase: "Hola Luma! Quiero ahorrar tiempo enviando catálogos largos y tener un catálogo flexible.",
  final: "Hola Luma! Quiero activar mi catálogo online por WhatsApp.",
};

type DemoCategory = "Todos" | "Más vendidos" | "Nuevos" | "Ofertas";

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
    name: "Taza Naranja Artesanal",
    category: "Más vendidos",
    price: "$38.000",
    tag: "Top ventas",
    available: true,
    accent: "#F25C19",
  },
  {
    id: "p2",
    name: "Bolso Minimalista Lino",
    category: "Nuevos",
    price: "$125.000",
    tag: "Nueva colección",
    available: true,
    accent: "#0F3D24",
  },
  {
    id: "p3",
    name: "Termo Térmico 750ml",
    category: "Ofertas",
    price: "$54.000",
    tag: "-20% hoy",
    available: true,
    accent: "#D97706",
  },
  {
    id: "p4",
    name: "Vela Cerámica Vainilla",
    category: "Más vendidos",
    price: "$42.000",
    tag: "Edición limitada",
    available: false,
    accent: "#111512",
  },
];

const faqs = [
  {
    q: "¿Cuánto cuesta usar Luma o cobran comisión por cada venta?",
    a: "No cobramos comisiones por tus ventas. Cada negocio es distinto, por eso manejamos planes flexibles que se ajustan a tu etapa y tamaño, empezando desde $19.900/mes.",
  },
  {
    q: "¿Sirve si apenas estoy empezando mi emprendimiento?",
    a: "Sí. Luma está pensado justamente para ayudar a emprendimientos y negocios pequeños a digitalizarse con una imagen profesional, sin pagar costos de agencia ni desarrollos a la medida.",
  },
  {
    q: "¿Cómo me ayuda Luma a ahorrar tiempo frente a los catálogos en PDF?",
    a: "En lugar de enviar decenas de fotos sueltas o PDFs pesados a cada cliente, compartes un único enlace ligero. Tu cliente explora por categorías, ve precios actualizados y arma su pedido en segundos.",
  },
  {
    q: "¿Qué tan flexible es el catálogo si cambian mis precios o inventario?",
    a: "Totalmente flexible. Puedes cambiar precios, pausar productos agotados, crear colecciones por temporada o agregar nuevos artículos desde tu celular. El mismo enlace que ya compartiste se actualiza al instante.",
  },
  {
    q: "¿Mis clientes necesitan descargar alguna aplicación?",
    a: "No. Luma funciona 100% en el navegador de cualquier celular, diseñado mobile-first para cargar rápido incluso con datos móviles.",
  },
  {
    q: "¿Cómo recibo los pedidos de mis clientes?",
    a: "Tu cliente selecciona los productos que quiere y Luma envía el resumen ordenado directamente a tu chat de WhatsApp, listo para confirmar y despachar.",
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
      <rect width="36" height="36" rx="9" fill="#111512" />
      <path
        d="M11 10.5C11 9.67157 11.6716 9 12.5 9H15.5C16.3284 9 17 9.67157 17 10.5V21H24.5C25.3284 21 26 21.6716 26 22.5V25.5C26 26.3284 25.3284 27 24.5 27H12.5C11.6716 27 11 26.3284 11 25.5V10.5Z"
        fill="#FAF6F0"
      />
      <circle cx="23.5" cy="12.5" r="4" fill="#F25C19" />
    </svg>
  );
}

export default function LandingClient() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [heroImgMissing, setHeroImgMissing] = useState(false);
  const [heroAdded, setHeroAdded] = useState(false);
  const [businessName, setBusinessName] = useState("");
  const [activeCategory, setActiveCategory] = useState<DemoCategory>("Todos");
  const [quickEditMode, setQuickEditMode] = useState(false);
  const [demoProducts, setDemoProducts] = useState<DemoProduct[]>(INITIAL_DEMO_PRODUCTS);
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
        return <Coffee size={20} />;
      case "p2":
        return <ShoppingBag size={20} />;
      case "p3":
        return <Sparkles size={20} />;
      default:
        return <Flame size={20} />;
    }
  };

  const businessSlug = slugifyBusinessName(businessName);
  const previewSlug = businessSlug || "tu-negocio";
  const previewCatalogUrl = buildCatalogPreviewUrl(previewSlug);
  const heroWhatsAppMessage = businessName.trim()
    ? `Hola Luma! Quiero crear el catálogo online para "${businessName.trim()}" con el enlace ${previewCatalogUrl}`
    : CTA_MESSAGES.hero;

  const handleHeroBuilderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    window.open(buildWhatsAppUrl(heroWhatsAppMessage), "_blank", "noopener,noreferrer");
  };

  const visibleDemoProducts =
    activeCategory === "Todos"
      ? demoProducts
      : demoProducts.filter((p) => p.category === activeCategory);

  useGSAP(
    () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        return;
      }

      gsap.fromTo(
        ".hero-stagger",
        { y: 24, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.65, stagger: 0.07, ease: "power3.out" }
      );

      ScrollTrigger.create({
        start: "top -50",
        end: 99999,
        toggleClass: { className: styles.navScrolled, targets: `.${styles.nav}` },
      });

      const revealElements = gsap.utils.toArray<HTMLElement>(".reveal-up");
      revealElements.forEach((el) => {
        gsap.fromTo(
          el,
          { y: 32, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.65,
            ease: "power3.out",
            scrollTrigger: {
              trigger: el,
              start: "top 88%",
              once: true,
            },
          }
        );
      });
    },
    { scope: containerRef }
  );

  return (
    <div className={styles.page} ref={containerRef}>
      {/* ── NAVBAR ── */}
      <nav className={styles.nav}>
        <div className={styles.navInner}>
          <Link href="/" className={styles.navLogo} aria-label="Luma Inicio">
            <LumaLogoMark size={32} />
            <span className={styles.navLogoText}>Luma</span>
          </Link>

          <ul className={styles.navLinks}>
            <li>
              <a href="#como-funciona" className={styles.navLink}>
                Cómo funciona
              </a>
            </li>
            <li>
              <a href="#ver-demo" className={styles.navLink}>
                Ver demo
              </a>
            </li>
          </ul>

          <div className={styles.navActions}>
            <Link href="/login" className={styles.navLoginLink}>
              <span>Iniciar sesión</span>
              <ArrowUpRight size={16} />
            </Link>
          </div>

          <button
            type="button"
            className={styles.mobileMenuBtn}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? "Cerrar menú" : "Abrir menú"}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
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
              href="#ver-demo"
              className={styles.mobileNavLink}
              onClick={() => setMobileMenuOpen(false)}
            >
              Ver demo
            </a>
            <a
              href="#beneficios"
              className={styles.mobileNavLink}
              onClick={() => setMobileMenuOpen(false)}
            >
              Beneficios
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
              className={styles.btnForestFull}
              onClick={() => setMobileMenuOpen(false)}
            >
              <MessageCircle size={18} />
              <span>Crear mi catálogo</span>
            </a>
          </div>
        )}
      </nav>

      {/* ── HERO (REFERENCE LAYOUT) ── */}
      <header className={styles.hero}>
        <div className={styles.heroInner}>
          <div className={styles.heroTextCol}>
            <p className={`${styles.heroEyebrow} hero-stagger`}>
              Pensado para emprendimientos · Desde $19.900/mes
            </p>

            <h1 className={`${styles.heroTitle} hero-stagger`}>
              Tu catálogo en{" "}
              <span className={styles.heroTitleAccent}>
                un solo enlace.
              </span>
            </h1>

            <p className={`${styles.heroSub} hero-stagger`}>
              Digitaliza tu negocio con calidad profesional sin pagar costos de
              agencia. Comparte tus productos, actualiza precios desde el celular
              y recibe pedidos por WhatsApp sin comisiones por venta.
            </p>

            {/* Interactive Link Preview + WhatsApp Trigger */}
            <form
              onSubmit={handleHeroBuilderSubmit}
              className={`${styles.heroBuilderForm} hero-stagger`}
            >
              <label htmlFor="hero-business-name" className={styles.heroBuilderLabel}>
                ¿Cómo se llama tu negocio? Mira cómo quedaría tu enlace:
              </label>
              <div className={styles.heroBuilderRow}>
                <input
                  id="hero-business-name"
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="Ej: Cerámica Sol"
                  className={styles.heroBuilderInput}
                  maxLength={48}
                />
                <button type="submit" className={styles.btnForestLg}>
                  <MessageCircle size={19} />
                  <span>Crear mi catálogo</span>
                </button>
              </div>
              <div className={styles.heroLinkPreview}>
                <span className={styles.heroLinkDot} aria-hidden="true" />
                <span>Tu catálogo:</span>
                <strong className={styles.heroLinkSlug}>
                  {previewCatalogUrl}
                </strong>
              </div>
            </form>

            <div className={`${styles.heroSecondaryRow} hero-stagger`}>
              <a href="#ver-demo" className={styles.heroDemoLink}>
                <span>Ver catálogo demo</span>
                <ArrowUpRight size={16} />
              </a>
              <span className={styles.heroHelperNote}>
                · Sin comisiones por venta · Planes ajustados a tu negocio
              </span>
            </div>
          </div>

          {/* Right Column: Manual Photo Slot + Floating Product & WhatsApp Chips */}
          <div className={`${styles.heroMediaCol} hero-stagger`}>
            <div className={styles.heroPhotoCard}>
              {/*
                Para colocar tu foto manualmente:
                Guarda la imagen en public/images/luma/hero-product.jpg
                (o cambia la ruta src abajo).
              */}
              {!heroImgMissing ? (
                <img
                  src="/images/luma/hero-product.jpg"
                  alt="Producto destacado en catálogo Luma"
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

              {/* Floating Product Price Chip (Bottom Left) */}
              <div className={styles.floatingProductCard}>
                <div className={styles.floatingProductMeta}>
                  <div className={styles.floatingProductTitleRow}>
                    <span className={styles.floatingProductDot} aria-hidden="true" />
                    <span className={styles.floatingProductName}>Taza Naranja</span>
                  </div>
                  <span className={styles.floatingProductPrice}>$38.000</span>
                </div>
                <button
                  type="button"
                  onClick={() => setHeroAdded((prev) => !prev)}
                  className={`${styles.floatingAddBtn} ${
                    heroAdded ? styles.floatingAddBtnAdded : ""
                  }`}
                  aria-label={
                    heroAdded
                      ? "Quitar Taza Naranja del pedido de muestra"
                      : "Probar agregar Taza Naranja al pedido"
                  }
                  aria-pressed={heroAdded}
                >
                  {heroAdded ? (
                    <Check size={17} strokeWidth={2.75} />
                  ) : (
                    <Plus size={18} strokeWidth={2.5} />
                  )}
                </button>
              </div>

              {/* Floating WhatsApp Speech Bubble (Bottom Right) */}
              <a
                href={buildWhatsAppUrl(CTA_MESSAGES.productChip)}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.floatingWaBubble}
              >
                <MessageCircle size={17} />
                <div className={styles.floatingWaTextWrap}>
                  <span>
                    {heroAdded
                      ? "¡Hola! Quiero 1x Taza Naranja"
                      : "¡Quiero esta taza!"}
                  </span>
                  <span className={styles.floatingWaTime}>
                    {heroAdded ? "Listo para enviar · 11:04 ✓✓" : "Toca para pedir · 11:04 ✓✓"}
                  </span>
                </div>
              </a>
            </div>
          </div>
        </div>
      </header>

      {/* ── AUDIENCE STRIP ── */}
      <section className={styles.audienceBar}>
        <div className={styles.audienceInner}>
          <p className={styles.audienceLabel}>
            Creado para emprendimientos y negocios que venden por chat
          </p>
          <div className={styles.audiencePills}>
            {[
              "Emprendimientos Locales",
              "Moda & Calzado",
              "Belleza & Cosmética",
              "Alimentos & Repostería",
              "Cerámica & Hogar",
              "Tiendas & Accesorios",
            ].map((item) => (
              <span key={item} className={styles.audiencePill}>
                {item}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ── PROBLEM VS SOLUTION (AHORRA TIEMPO) ── */}
      <section className={styles.comparisonSection} id="beneficios">
        <div className={`${styles.sectionHeader} reveal-up`}>
          <span className={styles.sectionLabel}>Ahorra tiempo cada día</span>
          <h2 className={styles.sectionTitle}>
            Deja atrás los catálogos largos en PDF
          </h2>
          <p className={styles.sectionSub}>
            Tus clientes deciden rápido desde el celular. Evita reenviar
            archivos cada semana cuando cambian tus precios o inventario.
          </p>
        </div>

        <div className={`${styles.comparisonGrid} reveal-up`}>
          <article className={styles.cardBefore}>
            <div className={styles.cardHeaderRow}>
              <span className={styles.badgeBefore}>Sin Luma</span>
              <h3>Lo que pasa hoy por chat</h3>
            </div>
            <ul className={styles.compareList}>
              <li>
                <span className={styles.crossMark} aria-hidden="true">–</span>
                <span>
                  Enviar 25 fotos sueltas o un PDF pesado que se pierde en la
                  conversación.
                </span>
              </li>
              <li>
                <span className={styles.crossMark} aria-hidden="true">–</span>
                <span>
                  Rehacer y reenviar el archivo cada semana cuando cambia un
                  precio o se agota algo.
                </span>
              </li>
              <li>
                <span className={styles.crossMark} aria-hidden="true">–</span>
                <span>
                  Responder uno por uno{" "}
                  <em>&ldquo;¿qué precio tiene?&rdquo;</em> y{" "}
                  <em>&ldquo;¿aún lo tienes?&rdquo;</em>.
                </span>
              </li>
            </ul>
          </article>

          <article className={styles.cardAfter}>
            <div className={styles.cardHeaderRow}>
              <span className={styles.badgeAfter}>Con Luma</span>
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
              <span className={styles.compareWaLabel}>Así llega a tu WhatsApp</span>
              <p className={styles.compareWaText}>
                &ldquo;¡Hola! Quiero pedir: 1x Taza Naranja ($38.000) · Total:
                $38.000&rdquo;
              </p>
            </div>
          </article>
        </div>
      </section>

      {/* ── INTERACTIVE FLEXIBILITY DEMO ── */}
      <section className={styles.demoSection} id="ver-demo">
        <div className={`${styles.demoInner} reveal-up`}>
          <div className={styles.demoTextCol}>
            <span className={styles.sectionLabel}>Flexibilidad en vivo</span>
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
                <SlidersHorizontal size={18} className={styles.demoFeatureIcon} />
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
              className={styles.btnForestLg}
            >
              <MessageCircle size={19} />
              <span>Quiero mi catálogo así</span>
            </a>
          </div>

          <div className={styles.demoPhoneCol}>
            <div className={styles.phoneFrame}>
              <div className={styles.phoneNotch} aria-hidden="true" />
              <div className={styles.phoneHeader}>
                <div>
                  <span className={styles.phoneBrandTag}>
                    {buildCatalogPreviewUrl("tu-negocio")}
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
                {(["Todos", "Más vendidos", "Nuevos", "Ofertas"] as DemoCategory[]).map(
                  (cat) => (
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
                  )
                )}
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
                        if (quickEditMode && (e.key === "Enter" || e.key === " ")) {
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
                          backgroundColor: `${product.accent}18`,
                          color: product.accent,
                        }}
                      >
                        {renderDemoIcon(product.id)}
                      </div>
                      <div className={styles.phoneProductInfo}>
                        <div className={styles.phoneProductTop}>
                          <span className={styles.phoneProductTag}>{product.tag}</span>
                          {!product.available && (
                            <span className={styles.phoneOutOfStock}>Pausado</span>
                          )}
                        </div>
                        <p className={styles.phoneProductName}>{product.name}</p>
                        <p className={styles.phoneProductPrice}>{product.price}</p>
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
                            inCart && product.available ? styles.phoneAddChipActive : ""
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

      {/* ── HOW IT WORKS ── */}
      <section className={styles.stepsSection} id="como-funciona">
        <div className={`${styles.sectionHeader} reveal-up`}>
          <span className={styles.sectionLabel}>Cómo funciona</span>
          <h2 className={styles.sectionTitle}>Tu catálogo listo en 3 pasos</h2>
        </div>

        <div className={`${styles.stepsGrid} reveal-up`}>
          <div className={styles.stepCard}>
            <span className={styles.stepNumber}>01</span>
            <div className={styles.stepIconWrap}>
              <MessageCircle size={20} />
            </div>
            <h3>Cuéntanos de tu negocio</h3>
            <p>
              Escríbenos por WhatsApp y activamos tu catálogo con un plan acorde
              al tamaño de tu emprendimiento, desde $19.900/mes.
            </p>
          </div>

          <div className={styles.stepCard}>
            <span className={styles.stepNumber}>02</span>
            <div className={styles.stepIconWrap}>
              <Layers size={20} />
            </div>
            <h3>Carga y organiza a tu ritmo</h3>
            <p>
              Sube tus productos, crea categorías y cambia precios o stock cada
              vez que lo necesites.
            </p>
          </div>

          <div className={styles.stepCard}>
            <span className={styles.stepNumber}>03</span>
            <div className={styles.stepIconWrap}>
              <Share2 size={20} />
            </div>
            <h3>Comparte tu enlace y vende</h3>
            <p>
              Ponlo en tu bio de Instagram, estados y chats. Recibe pedidos
              claros directo en tu WhatsApp.
            </p>
          </div>
        </div>

        <div className={`${styles.stepsCtaWrap} reveal-up`}>
          <a
            href={buildWhatsAppUrl(CTA_MESSAGES.hero)}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnForestLg}
          >
            <TrendingUp size={18} />
            <span>Crear mi catálogo por WhatsApp</span>
            <ArrowRight size={18} />
          </a>
        </div>
      </section>

      {/* ── FAQ ── */}
      <section className={styles.faqSection} id="faq">
        <div className={`${styles.sectionHeader} reveal-up`}>
          <span className={styles.sectionLabel}>Dudas frecuentes</span>
          <h2 className={styles.sectionTitle}>Todo lo que necesitas saber</h2>
        </div>

        <div className={`${styles.faqList} reveal-up`}>
          {faqs.map((faq, i) => (
            <details key={i} className={styles.faqItem}>
              <summary className={styles.faqQuestion}>
                <span>{faq.q}</span>
                <span className={styles.faqPlus} aria-hidden="true">
                  <Plus size={18} strokeWidth={2.25} />
                </span>
              </summary>
              <p className={styles.faqAnswer}>{faq.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* ── FINAL CTA ── */}
      <section className={styles.ctaSection}>
        <div className={`${styles.ctaCard} reveal-up`}>
          <p className={styles.ctaEyebrow}>
            Digitaliza tu negocio desde $19.900/mes · Sin comisiones por venta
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
              <MessageCircle size={20} />
              <span>Hablar por WhatsApp ahora</span>
              <ArrowRight size={18} />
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
              <span className={styles.footerLogoText}>Luma</span>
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
                <a href="#ver-demo" className={styles.footerLink}>
                  Ver demo
                </a>
              </li>
              <li>
                <a href="#beneficios" className={styles.footerLink}>
                  Beneficios
                </a>
              </li>
              <li>
                <a href="#faq" className={styles.footerLink}>
                  FAQ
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
            © {new Date().getFullYear()} Luma · Un producto de Adamind Labs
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
          <MessageCircle size={19} />
          <span>Crear mi catálogo</span>
        </a>
      </div>
    </div>
  );
}
