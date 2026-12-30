import Link from "next/link";
import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { isSuperAdmin } from "@/lib/admin-auth";
import { getCachedDashboardTenant } from "@/lib/tenant-guard";
import { isTenantSubscriptionLockedOut } from "@/lib/storefront/storefront-data";
import { getFallbackPlanLimits, getPlanLimits, type PlanKey, type PlanRecord } from "@/lib/types";
import { getAccessContext } from "@/lib/access/server";
import { Sidebar } from "@/components/layout/Sidebar";
import { MobileDashboardNav } from "@/components/layout/MobileDashboardNav";
import { DashboardCreditsFooter } from "@/components/layout/DashboardCreditsFooter";
import { SubscriptionGraceBanner } from "@/components/dashboard/SubscriptionGraceBanner";
import { Toaster } from "sonner";
import styles from "@/app/(dashboard)/layout.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const session = await getSession();
  if (!session?.tenantId) return {};
  const tenant = await getCachedDashboardTenant(session.tenantId);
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
  if (!session.tenantId) {
    if (isSuperAdmin(session)) redirect("/a/g/s");
    redirect("/login");
  }

  const tenant = await getCachedDashboardTenant(session.tenantId);
  if (!tenant) redirect("/login");

  const planKey = (tenant.subscription?.plan?.key ?? session.plan ?? "EMPRENDEDOR") as PlanKey;
  const limits = tenant.subscription?.plan
    ? getPlanLimits(tenant.subscription.plan as unknown as PlanRecord)
    : getFallbackPlanLimits(planKey);
  const isLockedOut =
    !isSuperAdmin(session) &&
    (!tenant.isActive || isTenantSubscriptionLockedOut(tenant));
  const isStoreActive = !isLockedOut && tenant.isActive;
  const access = await getAccessContext(session);

  return (
    <div className={styles.shell} data-clarity-mask="true">
      {/* Desktop Sidebar (hidden on mobile via CSS) */}
      <div className={styles.sidebarSlot}>
        <Sidebar
          restaurantName={tenant.name}
          restaurantSlug={tenant.slug}
          logoUrl={tenant.logoUrl ?? null}
          isStoreActive={isStoreActive}
          access={access}
        />
      </div>

      {/* Main content */}
      <main className={styles.main}>
        {/* Mobile top header */}
        <div className={styles.mobileHeader}>
          <div className={styles.mobileHeaderLogo}>
            {tenant.logoUrl ? (
              <img src={tenant.logoUrl} alt={tenant.name} className={styles.mobileStoreAvatarImg} />
            ) : (
              <div className={styles.mobileStoreAvatar} aria-hidden="true">
                {tenant.name.trim().charAt(0).toUpperCase() || "N"}
              </div>
            )}
            <div className={styles.mobileStoreMeta}>
              <span className={styles.mobileHeaderTitle}>{tenant.name}</span>
              <span className={styles.mobileStoreSlug}>
                <span
                  className={`${styles.mobileStatusDot} ${!isStoreActive ? styles["mobileStatusDot--inactive"] : ""}`}
                  aria-hidden="true"
                />
                /{tenant.slug}
              </span>
            </div>
          </div>
          <Link
            href={`/${tenant.slug}`}
            target="_blank"
            className={styles.mobileViewPageBtn}
          >
            <ExternalLink size={14} strokeWidth={2} />
            <span>Ver tienda</span>
          </Link>
        </div>

        <div className={styles.content}>
          <SubscriptionGraceBanner
            subscription={tenant.subscription}
            isLockedOut={isLockedOut}
          />
          {children}
        </div>

        <DashboardCreditsFooter />
      </main>

      {/* Mobile bottom navigation (hidden on desktop via CSS) */}
      <div className={styles.mobileNav}>
        <MobileDashboardNav plan={planKey} limits={limits} access={access} />
      </div>

      {/* Sonner toast notifications */}
      <Toaster
        position="bottom-right"
        toastOptions={{
          style: {
            fontFamily: "var(--font-display)",
            fontSize: "0.875rem",
            border: "1.5px solid #E0E7FF",
            borderRadius: "12px",
            boxShadow: "0 4px 20px rgba(79, 70, 229,0.14)",
          },
        }}
        richColors
        closeButton
      />
    </div>
  );
}
