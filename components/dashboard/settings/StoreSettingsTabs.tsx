"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  SlidersHorizontal,
  Phone,
  Globe,
  Clock,
  Wallet,
} from "lucide-react";

const SETTINGS_TABS = [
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

export function StoreSettingsTabs() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Secciones de configuración de tienda"
      style={{
        display: "flex",
        gap: 8,
        overflowX: "auto",
        paddingBottom: 6,
        borderBottom: "1px solid #E2E8F0",
        WebkitOverflowScrolling: "touch",
      }}
    >
      {SETTINGS_TABS.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "9px 14px",
              borderRadius: 10,
              fontSize: "0.875rem",
              fontWeight: active ? 700 : 500,
              whiteSpace: "nowrap",
              textDecoration: "none",
              color: active ? "#4338CA" : "#475569",
              background: active ? "#EEF2FF" : "#F8FAFC",
              border: active ? "1px solid #C7D2FE" : "1px solid #E2E8F0",
              minHeight: 40,
            }}
          >
            <Icon size={15} strokeWidth={active ? 2.2 : 1.75} />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
