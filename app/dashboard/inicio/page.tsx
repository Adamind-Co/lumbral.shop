import { redirect } from "next/navigation";
import Link from "next/link";
import { getSession } from "@/lib/session";
import { withTenant } from "@/lib/db/rls";
import { tenantRepository } from "@/lib/repositories/tenant.repository";
import { landingRepository } from "@/lib/repositories/landing.repository";
import { can, canAccessPath } from "@/lib/access/policy";
import { buildAttentionItems } from "@/lib/modules/overview/attention";
import { loadStockAttention, loadTodayAgenda } from "@/lib/modules/overview/home-data";
import { formatDateKeyLong, minutesOfDay, resolveTimeZone, toDateKey } from "@/lib/time/zoned";
import { getTemplateById } from "@/lib/templates/registry";
import { ArrowRight, CheckCircle2, Circle, Plus } from "lucide-react";
import { SharePageCard } from "@/components/dashboard/overview/SharePageCard";
import { AttentionPanel, TodayAppointmentsPanel } from "@/components/dashboard/overview/TodayPanels";
import { RefreshOnReturn } from "@/components/dashboard/overview/RefreshOnReturn";
import styles from "@/app/(dashboard)/overview/page.module.css";
import type { Metadata } from "next";
import { requirePagePermission } from "@/lib/access/server";

export const metadata: Metadata = { title: "Inicio | Lumbral" };

export default async function DashboardInicioPage() {
  const access = await requirePagePermission("dashboard.view");
  const session = await getSession();
  if (!session) redirect("/login");

  const [tenant, landingState, [productCount, publishedCount, prismaUser]] = await Promise.all([
    tenantRepository.findById(session.tenantId),
    landingRepository.getEditorLanding(session.tenantId),
    withTenant(session.tenantId, (tx) =>
      Promise.all([
        tx.product.count({
          where: { tenantId: session.tenantId, deletedAt: null, status: "ACTIVE" },
        }),
        tx.catalogItem.count({
          where: { tenantId: session.tenantId, isPublished: true },
        }),
        tx.user.findUnique({
          where: { id: session.userId },
          select: { name: true },
        }),
      ])
    ),
  ]);

  if (!tenant) redirect("/login");

  const now = new Date();
  const timeZone = resolveTimeZone(tenant.timezone);
  // Each member only sees (and the server only reads) what their role can open
  const showAgenda = can(access, "scheduling.view");
  const showStock = can(access, "inventory.view");
  const canDesign = can(access, "store.design");
  const canCatalog = can(access, "catalog.manage");
  const [agenda, stock] = await Promise.all([
    showAgenda ? loadTodayAgenda(session.tenantId, timeZone, now) : null,
    showStock ? loadStockAttention(session.tenantId) : null,
  ]);
  const attention = buildAttentionItems({
    agenda,
    stock,
    hasDesignDraft: canDesign && landingState.hasDraft,
    now,
    timeZone,
  });

  const activeTemplate = getTemplateById(landingState.payload.templateId);
  const rawName = prismaUser?.name?.trim() || tenant.name;
  const clientFirstName = rawName.split(" ")[0];

  // The server runs in UTC: greet with the store's local time
  const hour = Math.floor(minutesOfDay(now, timeZone) / 60);
  let greetingSalutation = "Buenos días";
  const unpublishedCount = Math.max(0, productCount - publishedCount);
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
      href: "/dashboard/tienda/configuraciones/general",
    },
    {
      id: "whatsapp",
      label: "Configura tu WhatsApp para recibir pedidos",
      done: Boolean(tenant.whatsappNumber || tenant.phone),
      href: "/dashboard/tienda/configuraciones/contacto",
    },
    {
      id: "catalog",
      label: "Agrega al menos un producto a tu catálogo",
      done: publishedCount > 0,
      href: "/dashboard/catalogo",
    },
    {
      id: "hours",
      label: "Define tus horarios de atención",
      done: tenant.businessHours.length > 0,
      href: "/dashboard/tienda/configuraciones/horarios",
    },
  ].filter((step) => canAccessPath(access, step.href));

  const completedCount = checklist.filter((item) => item.done).length;
  const setupPending = completedCount < checklist.length;
  const todayLabel = formatDateKeyLong(toDateKey(now, timeZone));

  const setupPanel = setupPending && (
    <section className={styles.panel} aria-labelledby="inicio-pasos">
      <div className={styles.panelHeader}>
        <h2 id="inicio-pasos" className={styles.sectionTitle}>Termina de preparar tu tienda</h2>
        <span className={styles.progressCount}>
          {completedCount} de {checklist.length}
        </span>
      </div>
      <ul className={styles.rows}>
        {checklist.map((item) => (
          <li key={item.id}>
            <Link href={item.href} className={styles.row}>
              {item.done ? (
                <CheckCircle2 size={20} className={styles.checkIconDone} role="img" aria-label="Listo:" />
              ) : (
                <Circle size={20} className={styles.checkIconPending} role="img" aria-label="Pendiente:" />
              )}
              <span className={`${styles.checklistLabel} ${item.done ? styles.checklistLabelDone : ""}`}>
                {item.label}
              </span>
              {!item.done && <ArrowRight size={16} className={styles.rowArrow} aria-hidden="true" />}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
  // A store with nothing to sell yet starts here; afterwards the day's work goes first
  const setupFirst = publishedCount === 0;

  return (
    <div className={styles.page}>
      <RefreshOnReturn />
      <header className={styles.header}>
        <div>
          <h1 className={styles.heroTitle}>
            {greetingSalutation}, {clientFirstName}
          </h1>
          <p className={styles.heroSubtitle}>{todayLabel}</p>
        </div>
        {can(access, "scheduling.manage") ? (
          <Link href="/dashboard/agenda?ver=nueva" className={styles.heroBtn}>
            <Plus size={16} aria-hidden="true" />
            Nueva cita
          </Link>
        ) : (
          canCatalog && (
            <Link href="/dashboard/catalogo/nuevo" className={styles.heroBtn}>
              <Plus size={16} aria-hidden="true" />
              Nuevo producto
            </Link>
          )
        )}
      </header>

      <div className={styles.columns}>
        <div className={styles.column}>
          {setupFirst && setupPanel}
          <AttentionPanel items={attention} incomplete={(showAgenda && !agenda) || (showStock && !stock)} />
          {showAgenda && <TodayAppointmentsPanel agenda={agenda} timeZone={timeZone} />}
          {!setupFirst && setupPanel}
        </div>

        <div className={styles.column}>
          <section className={styles.panel} aria-labelledby="inicio-tienda">
            <div className={styles.panelHeader}>
              <h2 id="inicio-tienda" className={styles.sectionTitle}>Tu tienda</h2>
            </div>
            <dl className={styles.facts}>
              <div className={styles.fact}>
                <dt>Productos publicados</dt>
                <dd>
                  {publishedCount}
                  {unpublishedCount > 0 && <span className={styles.factNote}>{unpublishedCount} sin publicar</span>}
                </dd>
                {canCatalog && (
                  <Link href="/dashboard/catalogo" className={styles.cardActionLink} aria-label="Ver catálogo">
                    Ver
                  </Link>
                )}
              </div>
              <div className={styles.fact}>
                <dt>Diseño</dt>
                <dd>{activeTemplate.name}</dd>
                {canDesign && (
                  <Link href="/dashboard/tienda/diseno" className={styles.cardActionLink} aria-label="Editar diseño de la tienda">
                    Editar
                  </Link>
                )}
              </div>
            </dl>
          </section>
          <SharePageCard slug={tenant.slug} businessName={tenant.name} />
        </div>
      </div>
    </div>
  );
}
