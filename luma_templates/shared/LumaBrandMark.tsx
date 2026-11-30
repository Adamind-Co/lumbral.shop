import React from "react";
import Link from "next/link";
import styles from "./LumaBrandMark.module.css";

interface LumaBrandMarkProps {
  name: string;
  logoUrl: string | null;
  primaryColor?: string;
  size?: "sm" | "md";
  align?: "left" | "center";
  variant?: "default" | "editorial";
  href?: string;
  hideNameIfLogo?: boolean;
}

/**
 * Identidad de marca proporcionada para encabezados de tiendas Luma.
 * Garantiza que el logo se vea nítido y decente sin saturar la pantalla ni recortarse.
 */
export function LumaBrandMark({
  name,
  logoUrl,
  primaryColor = "#0F3D24",
  size = "md",
  align = "left",
  variant = "default",
  href,
  hideNameIfLogo = false,
}: LumaBrandMarkProps) {
  const initial = (name || "L").trim().charAt(0).toUpperCase();

  const content = (
    <>
      {logoUrl ? (
        <span
          className={`${styles.logoBox} ${size === "sm" ? styles.logoBoxSm : styles.logoBoxMd}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logoUrl} alt={name} className={styles.logoImg} />
        </span>
      ) : (
        <span
          className={`${styles.monogram} ${
            size === "sm" ? styles.monogramSm : styles.monogramMd
          }`}
          style={{ background: primaryColor }}
          aria-hidden="true"
        >
          {initial}
        </span>
      )}
      {!(hideNameIfLogo && logoUrl) && (
        <span
          className={`${styles.name} ${size === "sm" ? styles.nameSm : styles.nameMd} ${
            variant === "editorial" ? styles.nameEditorial : ""
          }`}
        >
          {name}
        </span>
      )}
    </>
  );

  const rootClass = `${styles.brandLink} ${align === "center" ? styles.brandCenter : ""}`;

  if (href) {
    return (
      <Link href={href} className={rootClass}>
        {content}
      </Link>
    );
  }

  return <div className={rootClass}>{content}</div>;
}
