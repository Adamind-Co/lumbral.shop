"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { SlidersHorizontal, Phone, Globe, Clock, Wallet } from "lucide-react";
import styles from "./SettingsNav.module.css";

export const SETTINGS_TABS = [
  {
    href: "/dashboard/tienda/configuraciones/general",
    label: "General",
    icon: SlidersHorizontal,
  },
  {
    href: "/dashboard/tienda/configuraciones/contacto",
    label: "Contacto y ubicación",
    icon: Phone,
  },
  {
    href: "/dashboard/tienda/configuraciones/enlace",
    label: "Enlace y redes",
    icon: Globe,
  },
  {
    href: "/dashboard/tienda/configuraciones/horarios",
    label: "Horarios",
    icon: Clock,
  },
  {
    href: "/dashboard/tienda/configuraciones/pagos",
    label: "Medios de pago",
    icon: Wallet,
  },
];

export function SettingsNav() {
  const pathname = usePathname();

  return (
    <nav className={styles.navWrapper} aria-label="Configuraciones de la tienda">
      <div className={styles.navList}>
        {SETTINGS_TABS.map((tab) => {
          const isActive =
            pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          const IconComponent = tab.icon;

          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={isActive ? "page" : undefined}
              className={`${styles.tabLink} ${isActive ? styles.tabLinkActive : ""}`}
            >
              <IconComponent size={18} className={styles.icon} />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
