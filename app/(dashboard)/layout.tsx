import Link from "next/link";
import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { isSuperAdmin } from "@/lib/admin-auth";
import { tenantRepository } from "@/lib/repositories/tenant.repository";
import { planRepository } from "@/lib/repositories/plan.repository";
import { isTenantSubscriptionLockedOut } from "@/lib/storefront/storefront-data";
import { getFallbackPlanLimits, getPlanLimits, type PlanKey, type PlanRecord } from "@/lib/types";
import { Sidebar } from "@/components/layout/Sidebar";
import { MobileDashboardNav } from "@/components/layout/MobileDashboardNav";
import { SubscriptionGraceBanner } from "@/components/dashboard/SubscriptionGraceBanner";
import { Toaster } from "sonner";
import styles from "./layout.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const session = await getSession();
  if (!session?.tenantId) return {};
  const tenant = await tenantRepository.findById(session.tenantId);
  const logoUrl = tenant?.logoUrl?.trim();
  if (!logoUrl) return {};
  return {
    icons: {
      icon: [{ url: logoUrl }],
      shortcut: [logoUrl],
      apple: [{ url: logoUrl }],
    },
  };
}

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  const [tenant, planInfo] = await Promise.all([
    tenantRepository.findById(session.tenantId),
    planRepository.getPlanForTenant(session.tenantId),
  ]);
  if (!tenant) redirect("/login");

  const planKey = (planInfo?.plan?.key ?? tenant.subscription?.plan?.key ?? session.plan ?? "EMPRENDEDOR") as PlanKey;
  const limits = planInfo?.limits ?? (tenant.subscription?.plan ? getPlanLimits(tenant.subscription.plan as unknown as PlanRecord) : getFallbackPlanLimits(planKey));
  const isLockedOut =
    !isSuperAdmin(session) &&
    (!tenant.isActive || isTenantSubscriptionLockedOut(tenant));

  return (
    <div className={styles.shell}>
      {/* ── Desktop Sidebar (hidden on mobile via CSS) ──────── */}
      <div className={styles.sidebarSlot}>
        <Sidebar
          restaurantName={tenant.name}
          restaurantSlug={tenant.slug}
          logoUrl={tenant.logoUrl ?? null}
        />
      </div>

      {/* ── Main content ────────────────────────────────────── */}
      <main className={styles.main}>
        {/* Mobile top header */}
        <div className={styles.mobileHeader}>
          <div className={styles.mobileHeaderLogo}>
            <svg width="28" height="28" viewBox="0 0 40 40" fill="none" aria-hidden="true">
              <defs>
                <linearGradient id="lumaMobileLogoGrad" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#4F46E5" />
                  <stop offset="1" stopColor="#7C3AED" />
                </linearGradient>
              </defs>
              <rect width="40" height="40" rx="10" fill="url(#lumaMobileLogoGrad)" />
              <path d="M13 12V27H27" stroke="white" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <div style={{ display: "flex", flexDirection: "column", lineHeight: 1.1 }}>
              <span className={styles.mobileHeaderTitle}>Lumbral</span>
              <span style={{ fontSize: "0.75rem", color: "#64748B", fontWeight: 500, maxWidth: 150, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {tenant.name}
              </span>
            </div>
          </div>
          <Link
            href={`/${tenant.slug}`}
            target="_blank"
            className={styles.mobileViewPageBtn}
          >
            <ExternalLink size={14} strokeWidth={2} />
            <span>Ver página</span>
          </Link>
        </div>

        <div className={styles.content}>
          <SubscriptionGraceBanner
            subscription={tenant.subscription}
            isLockedOut={isLockedOut}
          />
          {children}
        </div>
      </main>

      {/* ── Mobile bottom navigation (hidden on desktop via CSS) */}
      <div className={styles.mobileNav}>
        <MobileDashboardNav plan={planKey} limits={limits} />
      </div>

      {/* Sonner toast notifications */}
      <Toaster
        position="bottom-right"
        toastOptions={{
          style: {
            fontFamily: "var(--font-display)",
            fontSize: "0.875rem",
            border: "1.5px solid #DBEAFE",
            borderRadius: "12px",
            boxShadow: "0 4px 20px rgba(30,58,138,0.14)",
          },
        }}
        richColors
        closeButton
      />
    </div>
  );
}
