"use client";

import React, { useState, useEffect } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { FloatingInput, FloatingSelect } from "@/components/ui/FloatingField";
import { updateUserDetailsAction } from "@/app/actions/platform-admin-accounts";
import { toast } from "sonner";
import styles from "./AccountModals.module.css";
import { UserCheck } from "lucide-react";
import type { UserAccountSummary } from "@/lib/repositories/platform-admin.repository";
import type { StaffRole } from "@/lib/types";

interface Props {
  user: UserAccountSummary | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function EditUserModal({ user, isOpen, onClose, onSuccess }: Props) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<StaffRole>("OWNER");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setEmail(user.email);
      setRole(user.role);
    }
  }, [user, isOpen]);

  if (!user) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) {
      toast.error("Nombre y correo son requeridos");
      return;
    }

    setIsSubmitting(true);
    const res = await updateUserDetailsAction({
      userId: user.id,
      name: name.trim(),
      email: email.trim(),
      role,
    });
    setIsSubmitting(false);

    if (res.success) {
      toast.success(res.message);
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
      title="Editar usuario"
      size="md"
      isLoading={isSubmitting}
    >
      <form onSubmit={handleSubmit} className={styles.form} style={{ gap: 16 }}>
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

        <FloatingSelect
          label="Rol"
          value={role}
          onChange={(e) => setRole(e.target.value as StaffRole)}
        >
          <option value="OWNER">Propietario</option>
          <option value="SUPERADMIN">Super Admin</option>
        </FloatingSelect>

        <div className={styles.footerActions}>
          <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={isSubmitting}
            icon={<UserCheck size={15} />}
          >
            Guardar cambios
          </Button>
        </div>
      </form>
    </Modal>
  );
}
