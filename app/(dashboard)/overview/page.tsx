import { redirect } from "next/navigation";
import Link from "next/link";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { tenantRepository } from "@/lib/repositories/tenant.repository";
import { landingRepository } from "@/lib/repositories/landing.repository";
import { getTemplateById } from "@/lib/templates/registry";
import {
  LayoutTemplate,
  Package,
  ArrowRight,
  CheckCircle2,
  Circle,
  Sparkles,
} from "lucide-react";
import { SharePageCard } from "@/components/dashboard/overview/SharePageCard";
import styles from "./page.module.css";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Inicio | Luma" };

export default async function OverviewPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const [tenant, landingState, productCount, prismaUser] = await Promise.all([
    tenantRepository.findById(session.tenantId),
    landingRepository.getEditorLanding(session.tenantId),
    prisma.product.count({
      where: { category: { catalog: { tenantId: session.tenantId } } },
    }),
    prisma.user.findUnique({
      where: { id: session.userId },
      select: { name: true },
    }),
  ]);

  if (!tenant) redirect("/login");

  const activeTemplate = getTemplateById(landingState.payload.templateId);
  const rawName = prismaUser?.name?.trim() || tenant.name;
  const clientFirstName = rawName.split(" ")[0];

  const hour = new Date().getHours();
  let greetingSalutation = "Buenos días";
  if (hour >= 12 && hour < 19) {
    greetingSalutation = "Buenas tardes";
  } else if (hour >= 19 || hour < 5) {
    greetingSalutation = "Buenas noches";
  }

  const checklist = [
    {
      id: "logo",
      label: "Sube el logo de tu negocio",
      done: Boolean(tenant.logoUrl),
      href: "/configuraciones",
    },
    {
      id: "whatsapp",
      label: "Configura tu WhatsApp para recibir pedidos",
      done: Boolean(tenant.whatsappNumber || tenant.phone),
      href: "/configuraciones",
    },
    {
      id: "catalog",
      label: "Agrega al menos un producto a tu catálogo",
      done: productCount > 0,
      href: "/catalogo",
    },
    {
      id: "hours",
      label: "Define tus horarios de atención",
      done: tenant.businessHours.length > 0,
      href: "/configuraciones/hours",
    },
  ];

  const completedCount = checklist.filter((item) => item.done).length;
  const allDone = completedCount === checklist.length;

  return (
    <div className={styles.page}>
      {/* ── Encabezado de bienvenida (1 CTA principal) ─────────── */}
      <section className={styles.heroBanner}>
        <div className={styles.heroContent}>
          <h1 className={styles.heroTitle}>
            {greetingSalutation}, {clientFirstName}
          </h1>
          <p className={styles.heroSubtitle}>
            Administra <strong>{tenant.name}</strong> de forma sencilla: actualiza tus productos, diseña tu portada y comparte tu enlace.
          </p>
        </div>
        <Link href="/landing" className={styles.heroBtn}>
          <span>Editar mi página</span>
          <ArrowRight size={16} />
        </Link>
      </section>

      {/* ── Resumen claro en 2 tarjetas útiles ───────────────── */}
      <section className={styles.summaryGrid} aria-label="Resumen de tu tienda">
        <div className={styles.summaryCard}>
          <div className={styles.summaryTop}>
            <div className={`${styles.summaryIcon} ${styles.summaryIconTeal}`}>
              <Package size={20} strokeWidth={1.8} />
            </div>
            <Link href="/catalogo" className={styles.cardActionLink}>
              Ir al catálogo <ArrowRight size={14} />
            </Link>
          </div>
          <div className={styles.summaryLabel}>Productos en tu catálogo</div>
          <div className={styles.summaryValue}>{productCount}</div>
          <div className={styles.summaryHint}>
            {productCount === 0
              ? "Agrega tu primer producto para empezar a vender"
              : productCount === 1
              ? "1 producto visible en tu tienda"
              : `${productCount} productos publicados en tu tienda`}
          </div>
        </div>

        <div className={styles.summaryCard}>
          <div className={styles.summaryTop}>
            <div className={`${styles.summaryIcon} ${styles.summaryIconIndigo}`}>
              <LayoutTemplate size={20} strokeWidth={1.8} />
            </div>
            <Link href="/landing" className={styles.cardActionLink}>
              {landingState.hasDraft ? "Revisar borrador" : "Personalizar"} <ArrowRight size={14} />
            </Link>
          </div>
          <div className={styles.summaryLabel}>Diseño de tu página</div>
          <div className={styles.summaryValue}>{activeTemplate.name}</div>
          <div className={styles.summaryStatusRow}>
            <span
              className={
                landingState.hasDraft ? styles.badgeWarning : styles.badgeSuccess
              }
            >
              {landingState.hasDraft
                ? "Tienes cambios sin publicar"
                : "Publicada y en línea"}
            </span>
          </div>
        </div>
      </section>

      {/* ── Dos columnas: Pendientes / Estado y Compartir ──────── */}
      <div className={styles.twoColumnLayout}>
        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>
              {allDone ? "Tu tienda está lista" : "Pasos recomendados"}
            </h2>
            <span className={styles.progressCount}>
              {completedCount} de {checklist.length}
            </span>
          </div>

          <div className={styles.checklistCard}>
            {allDone ? (
              <div className={styles.allDoneBox}>
                <div className={styles.allDoneIcon}>
                  <Sparkles size={20} />
                </div>
                <div>
                  <div className={styles.allDoneTitle}>
                    Todo configurado para vender
                  </div>
                  <p className={styles.allDoneDesc}>
                    Tu tienda tiene logo, WhatsApp, catálogo y horarios al día. Comparte tu enlace o código QR con tus clientes.
                  </p>
                </div>
              </div>
            ) : (
              <ul className={styles.checklist}>
                {checklist.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={item.href}
                      className={`${styles.checklistItem} ${
                        item.done ? styles.checklistItemDone : ""
                      }`}
                    >
                      {item.done ? (
                        <CheckCircle2 size={20} className={styles.checkIconDone} />
                      ) : (
                        <Circle size={20} className={styles.checkIconPending} />
                      )}
                      <span className={styles.checklistLabel}>{item.label}</span>
                      {!item.done && (
                        <ArrowRight size={15} className={styles.checklistArrow} />
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Comparte tu Página</h2>
          </div>
          <SharePageCard slug={tenant.slug} businessName={tenant.name} />
        </section>
      </div>
    </div>
  );
}
