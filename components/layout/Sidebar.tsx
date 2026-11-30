"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  LayoutTemplate,
  BookOpen,
  Settings,
  ChevronLeft,
  ExternalLink,
  LifeBuoy,
} from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/shadcn/tooltip";
import styles from "./Sidebar.module.css";

interface NavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
}

const navItems: NavItem[] = [
  { href: "/overview",        label: "Inicio",        icon: <LayoutDashboard size={19} strokeWidth={1.8} /> },
  { href: "/landing",         label: "Mi Página",     icon: <LayoutTemplate  size={19} strokeWidth={1.8} /> },
  { href: "/catalogo",        label: "Catálogo",      icon: <BookOpen        size={19} strokeWidth={1.8} /> },
  { href: "/configuraciones", label: "Configuración", icon: <Settings        size={19} strokeWidth={1.8} /> },
];

interface SidebarProps {
  restaurantName?: string;
  restaurantSlug?: string;
  logoUrl?: string | null;
}

export function Sidebar({
  restaurantName = "Mi Negocio",
  restaurantSlug = "mi-negocio",
  logoUrl = null,
}: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [pendingPath, setPendingPath] = useState<string | null>(null);

  useEffect(() => {
    setPendingPath(null);
  }, [pathname]);

  // Evita spinners de navegación eternos si una transición falla o se demora
  useEffect(() => {
    if (!pendingPath) return;
    const timer = setTimeout(() => setPendingPath(null), 4000);
    return () => clearTimeout(timer);
  }, [pendingPath]);

  useEffect(() => {
    router.prefetch("/overview");
    router.prefetch("/landing");
    router.prefetch("/catalogo");
  }, [router]);

  return (
    <TooltipProvider delayDuration={100}>
      <aside className={`${styles.sidebar} ${collapsed ? styles["sidebar--collapsed"] : ""}`}>

        {/* ── Logo ─────────────────────────────────────────── */}
        <div className={styles.logo}>
          <div className={styles.logoIcon}>
            <svg width="28" height="28" viewBox="0 0 40 40" fill="none" aria-hidden="true">
              <defs>
                <linearGradient id="lumaLogoGrad" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#4F46E5" />
                  <stop offset="1" stopColor="#7C3AED" />
                </linearGradient>
              </defs>
              <rect width="40" height="40" rx="10" fill="url(#lumaLogoGrad)" />
              <path d="M13 12V27H27" stroke="white" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          {!collapsed && <span className={styles.logoText}>Luma</span>}
        </div>

        {/* ── Business chip ────────────────────────────────── */}
        {!collapsed && (
          <div className={styles.restaurant}>
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={restaurantName}
                className={styles.restaurantAvatarImg}
              />
            ) : (
              <div className={styles.restaurantAvatar}>
                {restaurantName.charAt(0).toUpperCase()}
              </div>
            )}
            <div className={styles.restaurantInfo}>
              <div className={styles.restaurantName}>{restaurantName}</div>
              <span className={styles.statusPill}>
                <span className={styles.statusDot} aria-hidden="true" />
                Tienda en línea
              </span>
            </div>
          </div>
        )}

        {/* ── Divider ─────────────────────────────────────── */}
        <div className={styles.divider} />

        {/* ── Navigation ──────────────────────────────────── */}
        <nav className={styles.nav} aria-label="Menú principal">
          {navItems.map((item) => {
            const isCurrentRoute =
              pathname === item.href ||
              (item.href !== "/overview" && pathname.startsWith(item.href));

            const isPending =
              pendingPath !== null &&
              (pendingPath === item.href ||
                (item.href !== "/overview" && pendingPath.startsWith(item.href)));

            const isActive = isPending || (pendingPath === null && isCurrentRoute);

            const link = (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                aria-current={isActive ? "page" : undefined}
                onMouseEnter={() => router.prefetch(item.href)}
                onTouchStart={() => router.prefetch(item.href)}
                onFocus={() => router.prefetch(item.href)}
                onClick={() => {
                  if (pathname !== item.href) {
                    setPendingPath(item.href);
                  }
                }}
                className={`${styles.navItem} ${
                  isPending
                    ? styles["navItem--pending"]
                    : isActive
                    ? styles["navItem--active"]
                    : ""
                }`}
              >
                <span className={styles.navIcon}>{item.icon}</span>
                {!collapsed && (
                  <>
                    <span className={styles.navLabel}>{item.label}</span>
                    {isPending && <span className={styles.pendingSpinner} />}
                  </>
                )}
                {isActive && !isPending && !collapsed && (
                  <span className={styles.activeIndicator} />
                )}
              </Link>
            );

            if (collapsed) {
              return (
                <Tooltip key={item.href}>
                  <TooltipTrigger asChild>{link}</TooltipTrigger>
                  <TooltipContent side="right" sideOffset={12}>
                    {item.label}
                  </TooltipContent>
                </Tooltip>
              );
            }

            return link;
          })}
        </nav>

        {/* ── Footer ──────────────────────────────────────── */}
        <div className={styles.footer}>
          {!collapsed ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "6px", width: "100%" }}>
              <Link
                href="/configuraciones/support"
                className={`${styles.viewMenu} ${
                  pathname.startsWith("/configuraciones/support") ? styles["viewMenu--active"] : ""
                }`}
              >
                <LifeBuoy size={16} strokeWidth={1.8} />
                Soporte y Ayuda
              </Link>
              <Link
                href={`/${restaurantSlug}`}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.viewMenuPrimary}
              >
                <ExternalLink size={16} strokeWidth={1.8} />
                Ver mi página
              </Link>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Link
                    href="/configuraciones/support"
                    aria-label="Soporte y Ayuda"
                    className={styles.viewMenu}
                    style={{ justifyContent: "center" }}
                  >
                    <LifeBuoy size={16} strokeWidth={1.8} />
                  </Link>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={12}>
                  Soporte y Ayuda
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Link
                    href={`/${restaurantSlug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Ver mi página"
                    className={styles.viewMenuPrimary}
                    style={{ justifyContent: "center" }}
                  >
                    <ExternalLink size={16} strokeWidth={1.8} />
                  </Link>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={12}>
                  Ver mi página
                </TooltipContent>
              </Tooltip>
            </div>
          )}

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                className={styles.collapseBtn}
                onClick={() => setCollapsed(!collapsed)}
                aria-label={collapsed ? "Expandir menú lateral" : "Contraer menú lateral"}
              >
                <span className={collapsed ? styles.rotated : ""}>
                  <ChevronLeft size={16} strokeWidth={2} />
                </span>
              </button>
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={12}>
              {collapsed ? "Expandir menú" : "Contraer menú"}
            </TooltipContent>
          </Tooltip>
        </div>
      </aside>
    </TooltipProvider>
  );
}
