import React from "react";
import { Toaster } from "sonner";

export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div style={{ backgroundColor: "#f1f5f9ff", minHeight: "100vh", color: "#0F172A", width: "100%" }}>
      {children}
      <Toaster position="top-center" richColors closeButton />
    </div>
  );
}
