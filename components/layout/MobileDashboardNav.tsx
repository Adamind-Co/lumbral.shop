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
  { href: "/overview",        label: "Inicio",    icon: LayoutDashboard },
  { href: "/landing",         label: "Mi Página", icon: LayoutTemplate },
  { href: "/catalogo",        label: "Catálogo",  icon: BookOpen },
  { href: "/configuraciones", label: "Ajustes",   icon: Settings },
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
    router.prefetch("/overview");
    router.prefetch("/landing");
    router.prefetch("/catalogo");
  }, [router]);

  return (
    <>
      {navItems.map(({ href, label, icon: Icon }) => {
        const isCurrentRoute =
          pathname === href ||
          (href !== "/overview" && pathname.startsWith(href));

        const isPending =
          pendingPath !== null &&
          (pendingPath === href ||
            (href !== "/overview" && pendingPath.startsWith(href)));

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
              <Icon
                size={22}
                strokeWidth={isActive ? 2.5 : 1.75}
              />
            </span>
            {label}
          </Link>
        );
      })}
    </>
  );
}
