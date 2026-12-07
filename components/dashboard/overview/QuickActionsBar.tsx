import React from "react";
import Link from "next/link";
import { LayoutTemplate, Palette, BookOpen, Settings } from "lucide-react";
import styles from "./QuickActionsBar.module.css";

const actions = [
  { href: "/dashboard/tienda/diseno", label: "Diseñar Tienda", icon: <LayoutTemplate size={18} strokeWidth={1.75} />, color: "#4F46E5" },
  { href: "/dashboard/tienda/diseno?tab=theme", label: "Cambiar Tema", icon: <Palette size={18} strokeWidth={1.75} />, color: "#7C3AED" },
  { href: "/dashboard/catalogo", label: "Catálogo", icon: <BookOpen size={18} strokeWidth={1.75} />, color: "#0D9488" },
  { href: "/dashboard/tienda/configuraciones/general", label: "Configuración", icon: <Settings size={18} strokeWidth={1.75} />, color: "#475569" },
];

export function QuickActionsBar() {
  return (
    <div className={styles.container}>
      {actions.map((action, i) => (
        <Link href={action.href} key={i} className={styles.actionCard}>
          <div className={styles.iconBox} style={{ color: action.color, background: `${action.color}14` }}>
            {action.icon}
          </div>
          <span className={styles.label}>{action.label}</span>
        </Link>
      ))}
    </div>
  );
}
