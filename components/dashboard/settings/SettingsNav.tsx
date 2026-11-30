"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Store, Clock, CreditCard } from "lucide-react";
import styles from "./SettingsNav.module.css";

export const SETTINGS_TABS = [
  {
    href: "/configuraciones",
    label: "Mi Negocio",
    icon: Store,
    exact: true,
  },
  {
    href: "/configuraciones/hours",
    label: "Horarios de Atención",
    icon: Clock,
    exact: false,
  },
  {
    href: "/configuraciones/plan",
    label: "Mi Plan",
    icon: CreditCard,
    exact: false,
  },
];

export function SettingsNav() {
  const pathname = usePathname();

  return (
    <nav className={styles.navWrapper} aria-label="Navegación de configuración">
      <div className={styles.navList}>
        {SETTINGS_TABS.map((tab) => {
          const isActive = tab.exact
            ? pathname === tab.href
            : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          const IconComponent = tab.icon;

          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={isActive ? "page" : undefined}
              className={`${styles.tabLink} ${isActive ? styles.tabLinkActive : ""}`}
            >
              <IconComponent size={19} className={styles.icon} />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
