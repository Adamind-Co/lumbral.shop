"use client";

import React, { useState, useEffect } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { FloatingInput, FloatingSelect } from "@/components/ui/FloatingField";
import { createAccountForTenantAction } from "@/app/actions/platform-admin-accounts";
import { toast } from "sonner";
import styles from "./AccountModals.module.css";
import { UserPlus, RefreshCw } from "lucide-react";
import type { StaffRole } from "@/lib/types";

interface TenantOption {
  id: string;
  name: string;
  slug: string;
}

interface Props {
  tenants: TenantOption[];
  defaultTenantId?: string;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function CreateAccountModal({
  tenants,
  defaultTenantId,
  isOpen,
  onClose,
  onSuccess,
}: Props) {
  const [tenantId, setTenantId] = useState(defaultTenantId || tenants[0]?.id || "");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<StaffRole>("OWNER");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTenantId(defaultTenantId || tenants[0]?.id || "");
    }
  }, [isOpen, defaultTenantId, tenants]);

  const generateRandomPassword = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
    let pwd = "";
    for (let i = 0; i < 10; i++) {
      pwd += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setPassword(pwd);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((role !== "SUPERADMIN" && !tenantId) || !email || !password || !name) {
      toast.error("Completa todos los campos");
      return;
    }

    setIsSubmitting(true);
    const res = await createAccountForTenantAction({
      tenantId: role === "SUPERADMIN" ? tenantId || null : tenantId,
      email: email.trim(),
      password,
      name: name.trim(),
      role,
    });
    setIsSubmitting(false);

    if (res.success) {
      toast.success(res.message);
      setName("");
      setEmail("");
      setPassword("");
      setRole("OWNER");
      onSuccess();
      onClose();
    } else {
      toast.error(res.message);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Nuevo usuario"
      size="md"
      isLoading={isSubmitting}
    >
      <form onSubmit={handleSubmit} className={styles.form} style={{ gap: 16 }}>
        <FloatingSelect
          label="Rol"
          value={role}
          onChange={(e) => {
            const nextRole = e.target.value as StaffRole;
            setRole(nextRole);
            if (nextRole === "SUPERADMIN") {
              setTenantId("");
            } else if (!tenantId) {
              setTenantId(defaultTenantId || tenants[0]?.id || "");
            }
          }}
        >
          <option value="OWNER">Propietario</option>
          <option value="SUPERADMIN">Super Admin (solo panel)</option>
        </FloatingSelect>

        <FloatingSelect
          label={role === "SUPERADMIN" ? "Tienda asignada (opcional)" : "Tienda asignada"}
          value={tenantId}
          onChange={(e) => setTenantId(e.target.value)}
          required={role !== "SUPERADMIN"}
        >
          {role === "SUPERADMIN" && (
            <option value="">Sin tienda (acceso exclusivo al panel admin)</option>
          )}
          {tenants.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name} (/{t.slug})
            </option>
          ))}
        </FloatingSelect>

        <FloatingInput
          label="Nombre completo *"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />

        <FloatingInput
          label="Correo electrónico *"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <FloatingInput
          label="Contraseña inicial *"
          type="text"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint="Mínimo 8 caracteres"
          required
          rightSlot={
            <button
              type="button"
              className={styles.generateInlineBtn}
              onClick={generateRandomPassword}
            >
              <RefreshCw size={13} /> Generar
            </button>
          }
        />

        <div className={styles.footerActions}>
          <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={isSubmitting}
            icon={<UserPlus size={15} />}
          >
            Crear cuenta
          </Button>
        </div>
      </form>
    </Modal>
  );
}
