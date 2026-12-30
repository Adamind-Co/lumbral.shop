"use client";

import React, { useState, useEffect, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  LayoutTemplate,
  Package,
  Warehouse,
  BookOpen,
  Settings,
  MoreHorizontal,
  CreditCard,
  LifeBuoy,
  Phone,
  Globe,
  Clock,
  Wallet,
  LogOut,
  X,
  CalendarDays,
  Users,
  HeartHandshake,
} from "lucide-react";
import { canAccessPath, type AccessContext } from "@/lib/access/policy";
import { logoutAction } from "@/app/actions/settings";
import type { PlanLimits } from "@/lib/types";
import styles from "@/app/(dashboard)/layout.module.css";

const navItems = [
  { href: "/dashboard/inicio", label: "Inicio", icon: LayoutDashboard, matchPrefix: "/dashboard/inicio" },
  { href: "/dashboard/productos", label: "Productos", icon: Package, matchPrefix: "/dashboard/productos" },
  { href: "/dashboard/catalogo", label: "Catálogo", icon: BookOpen, matchPrefix: "/dashboard/catalogo" },
  { href: "/dashboard/tienda/configuraciones/general", label: "Ajustes", icon: Settings, matchPrefix: "/dashboard/tienda/configuraciones" },
];

const moreMenuItems = [
  { href: "/dashboard/agenda", label: "Agenda", icon: CalendarDays },
  { href: "/dashboard/clientes", label: "Clientes", icon: Users },
  { href: "/dashboard/seguimiento", label: "Seguimiento", icon: HeartHandshake },
  { href: "/dashboard/inventario", label: "Inventario", icon: Warehouse },
  { href: "/dashboard/tienda/diseno", label: "Diseño de página", icon: LayoutTemplate },
  { href: "/dashboard/plan", label: "Mi plan", icon: CreditCard },
  { href: "/dashboard/soporte", label: "Soporte y ayuda", icon: LifeBuoy },
  { href: "/dashboard/tienda/configuraciones/contacto", label: "Contacto y ubicación", icon: Phone },
  { href: "/dashboard/tienda/configuraciones/enlace", label: "Enlace y redes", icon: Globe },
  { href: "/dashboard/tienda/configuraciones/horarios", label: "Horarios", icon: Clock },
  { href: "/dashboard/tienda/configuraciones/pagos", label: "Medios de pago", icon: Wallet },
];

export function MobileDashboardNav({
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  plan,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  limits,
  access = null,
}: {
  plan?: string;
  limits?: Partial<PlanLimits>;
  /** Member access snapshot; items the member cannot open are hidden. */
  access?: AccessContext | null;
}) {
  const allowed = (href: string) => !access || canAccessPath(access, href);
  const visibleNavItems = navItems.filter((item) => allowed(item.href));
  const visibleMoreItems = moreMenuItems.filter((item) => allowed(item.href));
  const pathname = usePathname();
  const router = useRouter();
  const [pendingPath, setPendingPath] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [isLoggingOut, startLogout] = useTransition();

  useEffect(() => {
    setPendingPath(null);
    setMoreOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!pendingPath) return;
    const timer = setTimeout(() => setPendingPath(null), 4000);
    return () => clearTimeout(timer);
  }, [pendingPath]);

  useEffect(() => {
    router.prefetch("/dashboard/inicio");
    router.prefetch("/dashboard/productos");
    router.prefetch("/dashboard/inventario");
    router.prefetch("/dashboard/tienda/diseno");
    router.prefetch("/dashboard/catalogo");
    router.prefetch("/dashboard/tienda/configuraciones/general");
    router.prefetch("/dashboard/plan");
    router.prefetch("/dashboard/soporte");
  }, [router]);

  const isMoreRouteActive =
    pathname.startsWith("/dashboard/agenda") ||
    pathname.startsWith("/dashboard/clientes") ||
    pathname.startsWith("/dashboard/seguimiento") ||
    pathname.startsWith("/dashboard/inventario") ||
    pathname.startsWith("/dashboard/tienda/diseno") ||
    pathname.startsWith("/dashboard/plan") ||
    pathname.startsWith("/dashboard/soporte");

  return (
    <>
      {visibleNavItems.map(({ href, label, icon: Icon, matchPrefix }) => {
        const isCurrentRoute =
          pathname === matchPrefix || pathname.startsWith(`${matchPrefix}/`);

        const isPending =
          pendingPath !== null &&
          (pendingPath === matchPrefix || pendingPath.startsWith(`${matchPrefix}/`));

        const isActive = isPending || (pendingPath === null && isCurrentRoute);

        return (
          <Link
            key={href}
            href={href}
            prefetch={true}
            aria-current={isActive ? "page" : undefined}
            onMouseEnter={() => router.prefetch(href)}
            onTouchStart={() => router.prefetch(href)}
            onFocus={() => router.prefetch(href)}
            onClick={() => {
              if (pathname !== href) {
                setPendingPath(href);
              }
            }}
            className={`${styles.mobileNavItem} ${isActive ? styles["mobileNavItem--active"] : ""}`}
            style={{ touchAction: "manipulation" }}
          >
            <span className={styles.mobileNavIcon}>
              <Icon size={22} strokeWidth={isActive ? 2.5 : 1.75} />
            </span>
            {label}
          </Link>
        );
      })}

      <button
        type="button"
        onClick={() => setMoreOpen((prev) => !prev)}
        aria-expanded={moreOpen}
        aria-label="Más opciones"
        className={`${styles.mobileNavItem} ${
          moreOpen || isMoreRouteActive ? styles["mobileNavItem--active"] : ""
        }`}
        style={{
          background: "transparent",
          border: "none",
          touchAction: "manipulation",
        }}
      >
        <span className={styles.mobileNavIcon}>
          <MoreHorizontal size={22} strokeWidth={moreOpen || isMoreRouteActive ? 2.5 : 1.75} />
        </span>
        Más
      </button>

      {moreOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Más opciones del panel"
          onClick={() => setMoreOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.45)",
            zIndex: 60,
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "center",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 480,
              background: "#FFFFFF",
              borderTopLeftRadius: 20,
              borderTopRightRadius: 20,
              padding: "16px 16px calc(24px + env(safe-area-inset-bottom, 0px))",
              boxShadow: "0 -12px 32px rgba(15, 23, 42, 0.18)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 12,
                paddingBottom: 10,
                borderBottom: "1px solid #E2E8F0",
              }}
            >
              <span style={{ fontWeight: 700, fontSize: "0.95rem", color: "#0F172A" }}>
                Más opciones
              </span>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Cerrar menú"
                style={{
                  background: "#F1F5F9",
                  border: "none",
                  borderRadius: 8,
                  width: 44,
                  height: 44,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#475569",
                  cursor: "pointer",
                }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              {visibleMoreItems.map(({ href, label, icon: Icon }) => {
                const active = pathname === href || pathname.startsWith(`${href}/`);
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setMoreOpen(false)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      padding: "11px 12px",
                      borderRadius: 10,
                      textDecoration: "none",
                      fontSize: "0.84rem",
                      fontWeight: active ? 700 : 500,
                      color: active ? "#4338CA" : "#1E293B",
                      background: active ? "#EEF2FF" : "#F8FAFC",
                      border: active ? "1px solid #C7D2FE" : "1px solid #E2E8F0",
                    }}
                  >
                    <Icon size={16} />
                    <span>{label}</span>
                  </Link>
                );
              })}
            </div>

            <button
              type="button"
              disabled={isLoggingOut}
              onClick={() => startLogout(() => logoutAction())}
              style={{
                marginTop: 12,
                width: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                padding: "11px 14px",
                borderRadius: 10,
                background: "#FEF2F2",
                color: "#B91C1C",
                border: "1px solid #FECACA",
                fontWeight: 600,
                fontSize: "0.875rem",
                cursor: isLoggingOut ? "wait" : "pointer",
              }}
            >
              <LogOut size={16} />
              <span>{isLoggingOut ? "Cerrando sesión..." : "Cerrar sesión"}</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
}
