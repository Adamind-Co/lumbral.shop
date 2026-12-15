"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  LayoutTemplate,
  BookOpen,
  Settings,
} from "lucide-react";
import type { PlanLimits } from "@/lib/types";
import styles from "@/app/(dashboard)/layout.module.css";

const navItems = [
  { href: "/dashboard/inicio", label: "Inicio", icon: LayoutDashboard, matchPrefix: "/dashboard/inicio" },
  { href: "/dashboard/tienda/diseno", label: "Diseño", icon: LayoutTemplate, matchPrefix: "/dashboard/tienda/diseno" },
  { href: "/dashboard/catalogo", label: "Catálogo", icon: BookOpen, matchPrefix: "/dashboard/catalogo" },
  { href: "/dashboard/tienda/configuraciones/general", label: "Ajustes", icon: Settings, matchPrefix: "/dashboard/tienda/configuraciones" },
];

export function MobileDashboardNav({
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  plan,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  limits,
}: {
  plan?: string;
  limits?: Partial<PlanLimits>;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [pendingPath, setPendingPath] = useState<string | null>(null);

  useEffect(() => {
    setPendingPath(null);
  }, [pathname]);

  useEffect(() => {
    if (!pendingPath) return;
    const timer = setTimeout(() => setPendingPath(null), 4000);
    return () => clearTimeout(timer);
  }, [pendingPath]);

  useEffect(() => {
    router.prefetch("/dashboard/inicio");
    router.prefetch("/dashboard/tienda/diseno");
    router.prefetch("/dashboard/catalogo");
    router.prefetch("/dashboard/tienda/configuraciones/general");
  }, [router]);

  return (
    <>
      {navItems.map(({ href, label, icon: Icon, matchPrefix }) => {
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
    </>
  );
}
