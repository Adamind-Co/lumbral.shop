import React from "react";
import { getSession } from "@/lib/session";
import { redirect, notFound } from "next/navigation";
import { isSuperAdmin } from "@/lib/admin-auth";
import { Toaster } from "sonner";
import styles from "./layout.module.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Luma Admin",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export default async function ObfuscatedAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();

  if (!session) {
    redirect("/login?redirect=/a/g/s");
  }

  if (!isSuperAdmin(session)) {
    notFound();
  }

  return (
    <div className={styles.shell} data-clarity-mask="true">
      {children}

      <Toaster
        position="bottom-right"
        toastOptions={{
          style: {
            fontFamily: "var(--font-inter), Inter, sans-serif",
            fontSize: "0.875rem",
            border: "1px solid #E4E7EC",
            borderRadius: "10px",
            boxShadow: "0 10px 28px rgba(15, 23, 42, 0.1)",
          },
        }}
        richColors
        closeButton
      />
    </div>
  );
}
