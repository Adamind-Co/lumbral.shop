"use client";

import React, { useState, useEffect, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  CalendarDays,
  Users,
  HeartHandshake,
  LayoutTemplate,
  Package,
  Warehouse,
  BookOpen,
  Store,
  ChevronLeft,
  ChevronDown,
  ExternalLink,
  LifeBuoy,
  CreditCard,
  SlidersHorizontal,
  Phone,
  Globe,
  Clock,
  Wallet,
  LogOut,
} from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/shadcn/tooltip";
import { logoutAction } from "@/app/actions/settings";
import { canAccessPath, type AccessContext } from "@/lib/access/policy";
import styles from "./Sidebar.module.css";

interface NavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
}

const primaryNavItems: NavItem[] = [
  { href: "/dashboard/inicio", label: "Inicio", icon: <LayoutDashboard size={19} strokeWidth={1.8} /> },
  { href: "/dashboard/agenda", label: "Agenda", icon: <CalendarDays size={19} strokeWidth={1.8} /> },
  { href: "/dashboard/clientes", label: "Clientes", icon: <Users size={19} strokeWidth={1.8} /> },
  { href: "/dashboard/seguimiento", label: "Seguimiento", icon: <HeartHandshake size={19} strokeWidth={1.8} /> },
  { href: "/dashboard/productos", label: "Productos", icon: <Package size={19} strokeWidth={1.8} /> },
  { href: "/dashboard/inventario", label: "Inventario", icon: <Warehouse size={19} strokeWidth={1.8} /> },
  { href: "/dashboard/catalogo", label: "Catálogo", icon: <BookOpen size={19} strokeWidth={1.8} /> },
];

const storeDesignItem: NavItem = {
  href: "/dashboard/tienda/diseno",
  label: "Diseño de página",
  icon: <LayoutTemplate size={15} strokeWidth={1.8} />,
};

const storeConfigItems: NavItem[] = [
  { href: "/dashboard/tienda/configuraciones/general", label: "General", icon: <SlidersHorizontal size={15} strokeWidth={1.8} /> },
  { href: "/dashboard/tienda/configuraciones/contacto", label: "Contacto y ubicación", icon: <Phone size={15} strokeWidth={1.8} /> },
  { href: "/dashboard/tienda/configuraciones/enlace", label: "Enlace y redes", icon: <Globe size={15} strokeWidth={1.8} /> },
  { href: "/dashboard/tienda/configuraciones/horarios", label: "Horarios", icon: <Clock size={15} strokeWidth={1.8} /> },
  { href: "/dashboard/tienda/configuraciones/pagos", label: "Medios de pago", icon: <Wallet size={15} strokeWidth={1.8} /> },
];

interface SidebarProps {
  restaurantName?: string;
  restaurantSlug?: string;
  logoUrl?: string | null;
  isStoreActive?: boolean;
  /** Member access snapshot; items the member cannot open are hidden. */
  access?: AccessContext | null;
}

const COLLAPSED_KEY = "lumbral-sidebar-collapsed";
const collapsedListeners = new Set<() => void>();
let collapsedMemory = false; // Private mode: keep the choice for this visit

function subscribeCollapsed(listener: () => void) {
  collapsedListeners.add(listener);
  return () => {
    collapsedListeners.delete(listener);
  };
}

function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(COLLAPSED_KEY) === "1";
  } catch {
    return collapsedMemory;
  }
}

function writeCollapsed(next: boolean) {
  collapsedMemory = next;
  try {
    window.localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0");
  } catch {
    // collapsedMemory already has it
  }
  collapsedListeners.forEach((listener) => listener());
}

function getBusinessInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "N";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] ?? ""}${words[1][0] ?? ""}`.toUpperCase();
}

export function Sidebar({
  restaurantName = "Mi Negocio",
  restaurantSlug = "mi-negocio",
  logoUrl = null,
  isStoreActive = true,
  access = null,
}: SidebarProps) {
  const allowed = (href: string) => !access || canAccessPath(access, href);
  const visibleNavItems = primaryNavItems.filter((item) => allowed(item.href));
  const visibleConfigItems = storeConfigItems.filter((item) => allowed(item.href));
  const showDesign = allowed(storeDesignItem.href);
  const showStoreGroup = showDesign || visibleConfigItems.length > 0;
  const storeEntryHref = showDesign ? storeDesignItem.href : visibleConfigItems[0]?.href ?? storeDesignItem.href;
  const showPlan = allowed("/dashboard/plan");
  const showSupport = allowed("/dashboard/soporte");
  const pathname = usePathname();
  const router = useRouter();
  const collapsed = useSyncExternalStore(subscribeCollapsed, readCollapsed, () => false);
  const [pendingPath, setPendingPath] = useState<string | null>(null);
  const [isLoggingOut, startLogout] = useTransition();

  const isInsideStore = pathname.startsWith("/dashboard/tienda");
  const [storeOpen, setStoreOpen] = useState(isInsideStore);

  useEffect(() => {
    setPendingPath(null);
    if (pathname.startsWith("/dashboard/tienda")) {
      setStoreOpen(true);
    }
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
    router.prefetch("/dashboard/catalogo");
    router.prefetch("/dashboard/tienda/diseno");
    router.prefetch("/dashboard/tienda/configuraciones/general");
  }, [router]);

  const checkRouteActive = (href: string, exact = false) => {
    const isCurrent = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
    const isPend =
      pendingPath !== null &&
      (exact ? pendingPath === href : pendingPath === href || pendingPath.startsWith(`${href}/`));
    return {
      isPending: isPend,
      isActive: isPend || (pendingPath === null && isCurrent),
    };
  };

  return (
    <TooltipProvider delayDuration={100}>
      <aside className={`${styles.sidebar} ${collapsed ? styles["sidebar--collapsed"] : ""}`}>
        {/* Business identity (Shopify Admin style) */}
        {collapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Link
                href="/dashboard/tienda/configuraciones/general"
                className={styles.storeCardCollapsed}
                aria-label={restaurantName}
              >
                {logoUrl ? (
                  <img src={logoUrl} alt={restaurantName} className={styles.storeAvatarImg} />
                ) : (
                  <div className={styles.storeAvatar} aria-hidden="true">
                    {getBusinessInitials(restaurantName)}
                  </div>
                )}
              </Link>
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={12}>
              <div style={{ display: "flex", flexDirection: "column", gap: "1px" }}>
                <span style={{ fontWeight: 600 }}>{restaurantName}</span>
                <span style={{ fontSize: "11px", opacity: 0.8 }}>/{restaurantSlug}</span>
              </div>
            </TooltipContent>
          </Tooltip>
        ) : (
          <Link
            href="/dashboard/tienda/configuraciones/general"
            className={styles.storeCard}
            title={`${restaurantName} (/${restaurantSlug})`}
          >
            {logoUrl ? (
              <img src={logoUrl} alt={restaurantName} className={styles.storeAvatarImg} />
            ) : (
              <div className={styles.storeAvatar} aria-hidden="true">
                {getBusinessInitials(restaurantName)}
              </div>
            )}
            <div className={styles.storeInfo}>
              <div className={styles.storeName}>{restaurantName}</div>
              <div className={styles.storeMeta}>
                <span
                  className={`${styles.statusDot} ${!isStoreActive ? styles["statusDot--inactive"] : ""}`}
                  aria-hidden="true"
                />
                <span className={styles.storeHandle}>/{restaurantSlug}</span>
              </div>
            </div>
          </Link>
        )}

        <div className={styles.divider} />

        {/* Navigation */}
        <nav className={styles.nav} aria-label="Menú principal">
          {visibleNavItems.map((item) => {
            const { isPending, isActive } = checkRouteActive(item.href);

            const link = (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                aria-current={isActive ? "page" : undefined}
                onMouseEnter={() => router.prefetch(item.href)}
                onClick={() => {
                  if (pathname !== item.href) setPendingPath(item.href);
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

          {/* Collapsible "Mi tienda" group (Shopify Admin style) */}
          {!showStoreGroup ? null : collapsed ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Link
                  href={storeEntryHref}
                  className={`${styles.navItem} ${isInsideStore ? styles["navItem--active"] : ""}`}
                  aria-label="Mi tienda"
                >
                  <span className={styles.navIcon}>
                    <Store size={19} strokeWidth={1.8} />
                  </span>
                </Link>
              </TooltipTrigger>
              <TooltipContent side="right" sideOffset={12}>
                Mi tienda
              </TooltipContent>
            </Tooltip>
          ) : (
            <div>
              <button
                type="button"
                aria-expanded={storeOpen}
                onClick={() => setStoreOpen((prev) => !prev)}
                className={`${styles.navItem} ${styles.groupTrigger} ${
                  isInsideStore && !storeOpen ? styles["navItem--active"] : ""
                }`}
              >
                <span className={styles.navIcon}>
                  <Store size={19} strokeWidth={1.8} />
                </span>
                <span className={styles.navLabel}>Mi tienda</span>
                <span className={`${styles.groupChevron} ${storeOpen ? styles["groupChevron--open"] : ""}`}>
                  <ChevronDown size={15} strokeWidth={2} />
                </span>
              </button>

              {storeOpen && (
                <div className={styles.subNavList}>
                  {showDesign && (() => {
                    const { isActive } = checkRouteActive(storeDesignItem.href);
                    return (
                      <Link
                        href={storeDesignItem.href}
                        prefetch={true}
                        aria-current={isActive ? "page" : undefined}
                        onClick={() => {
                          if (pathname !== storeDesignItem.href) setPendingPath(storeDesignItem.href);
                        }}
                        className={`${styles.subNavItem} ${isActive ? styles["subNavItem--active"] : ""}`}
                      >
                        <span className={styles.subNavIcon}>{storeDesignItem.icon}</span>
                        <span className={styles.subNavLabel}>{storeDesignItem.label}</span>
                      </Link>
                    );
                  })()}

                  {visibleConfigItems.length > 0 && <div className={styles.subGroupLabel}>Configuraciones</div>}

                  {visibleConfigItems.map((sub) => {
                    const { isActive } = checkRouteActive(sub.href, true);
                    return (
                      <Link
                        key={sub.href}
                        href={sub.href}
                        prefetch={true}
                        aria-current={isActive ? "page" : undefined}
                        onClick={() => {
                          if (pathname !== sub.href) setPendingPath(sub.href);
                        }}
                        className={`${styles.subNavItem} ${isActive ? styles["subNavItem--active"] : ""}`}
                      >
                        <span className={styles.subNavIcon}>{sub.icon}</span>
                        <span className={styles.subNavLabel}>{sub.label}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </nav>

        {/* Footer */}
        <div className={styles.footer}>
          {!collapsed ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "6px", width: "100%" }}>
              {showPlan && (
              <Link
                href="/dashboard/plan"
                className={`${styles.viewMenu} ${
                  pathname.startsWith("/dashboard/plan") ? styles["viewMenu--active"] : ""
                }`}
              >
                <CreditCard size={16} strokeWidth={1.8} />
                Mi plan
              </Link>
              )}
              {showSupport && (
              <Link
                href="/dashboard/soporte"
                className={`${styles.viewMenu} ${
                  pathname.startsWith("/dashboard/soporte") ? styles["viewMenu--active"] : ""
                }`}
              >
                <LifeBuoy size={16} strokeWidth={1.8} />
                Soporte y ayuda
              </Link>
              )}
              <Link
                href={`/${restaurantSlug}`}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.viewMenuPrimary}
              >
                <ExternalLink size={16} strokeWidth={1.8} />
                Ver mi tienda
              </Link>
              <button
                type="button"
                disabled={isLoggingOut}
                onClick={() => startLogout(() => logoutAction())}
                className={styles.logoutBtn}
              >
                <LogOut size={15} strokeWidth={1.8} />
                <span>{isLoggingOut ? "Cerrando sesión..." : "Cerrar sesión"}</span>
              </button>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              {showPlan && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Link
                    href="/dashboard/plan"
                    aria-label="Mi plan"
                    className={styles.viewMenu}
                    style={{ justifyContent: "center" }}
                  >
                    <CreditCard size={16} strokeWidth={1.8} />
                  </Link>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={12}>
                  Mi plan
                </TooltipContent>
              </Tooltip>
              )}

              {showSupport && (

              <Tooltip>
                <TooltipTrigger asChild>
                  <Link
                    href="/dashboard/soporte"
                    aria-label="Soporte y ayuda"
                    className={styles.viewMenu}
                    style={{ justifyContent: "center" }}
                  >
                    <LifeBuoy size={16} strokeWidth={1.8} />
                  </Link>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={12}>
                  Soporte y ayuda
                </TooltipContent>
              </Tooltip>

              )}

              <Tooltip>
                <TooltipTrigger asChild>
                  <Link
                    href={`/${restaurantSlug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Ver mi tienda"
                    className={styles.viewMenuPrimary}
                    style={{ justifyContent: "center" }}
                  >
                    <ExternalLink size={16} strokeWidth={1.8} />
                  </Link>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={12}>
                  Ver mi tienda
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    disabled={isLoggingOut}
                    onClick={() => startLogout(() => logoutAction())}
                    aria-label="Cerrar sesión"
                    className={styles.logoutBtn}
                    style={{ justifyContent: "center" }}
                  >
                    <LogOut size={15} strokeWidth={1.8} />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={12}>
                  Cerrar sesión
                </TooltipContent>
              </Tooltip>
            </div>
          )}

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                className={styles.collapseBtn}
                onClick={() => writeCollapsed(!collapsed)}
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
