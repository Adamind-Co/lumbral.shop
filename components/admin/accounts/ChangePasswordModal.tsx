"use client";

import React, { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { FloatingInput } from "@/components/ui/FloatingField";
import {
  changeUserPasswordAction,
  sendPasswordResetEmailAction,
} from "@/app/actions/platform-admin-accounts";
import { toast } from "sonner";
import styles from "./AccountModals.module.css";
import { KeyRound, Sparkles, Copy, Check, Mail } from "lucide-react";
import type { UserAccountSummary } from "@/lib/repositories/platform-admin.repository";

interface Props {
  user: UserAccountSummary | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

type ResetMode = "email" | "manual";

function ChangePasswordModalContent({
  user,
  onClose,
  onSuccess,
  isSubmitting,
  setIsSubmitting,
}: {
  user: UserAccountSummary;
  onClose: () => void;
  onSuccess: () => void;
  isSubmitting: boolean;
  setIsSubmitting: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  const [mode, setMode] = useState<ResetMode>("email");
  const [newPassword, setNewPassword] = useState("");
  const [copied, setCopied] = useState(false);

  const generateRandomPassword = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%";
    let pwd = "";
    for (let i = 0; i < 12; i++) {
      pwd += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setNewPassword(pwd);
  };

  const handleCopy = () => {
    if (!newPassword) return;
    navigator.clipboard.writeText(newPassword);
    setCopied(true);
    toast.success("Contraseña copiada al portapapeles");
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSendResetEmail = async () => {
    setIsSubmitting(true);
    const res = await sendPasswordResetEmailAction({ userId: user.id });
    setIsSubmitting(false);

    if (res.success) {
      toast.success(res.message);
      onSuccess();
      onClose();
    } else {
      toast.error(res.message);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword || newPassword.length < 6) {
      toast.error("La contraseña debe tener al menos 6 caracteres");
      return;
    }

    setIsSubmitting(true);
    const res = await changeUserPasswordAction({
      userId: user.id,
      newPassword,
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
    <div className={styles.form}>
      <div className={styles.userBanner}>
        <div className={styles.userAvatar}>{user.name.charAt(0).toUpperCase()}</div>
        <div className={styles.userInfo}>
          <span className={styles.userName}>{user.name}</span>
          <span className={styles.userSub}>{user.email}</span>
        </div>
      </div>

      <div className={styles.modeTabs} role="tablist" aria-label="Método de restablecimiento">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "email"}
          className={`${styles.modeTab} ${mode === "email" ? styles["modeTab--active"] : ""}`}
          onClick={() => setMode("email")}
          disabled={isSubmitting}
        >
          <Mail size={14} />
          <span>Enviar enlace por correo</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "manual"}
          className={`${styles.modeTab} ${mode === "manual" ? styles["modeTab--active"] : ""}`}
          onClick={() => setMode("manual")}
          disabled={isSubmitting}
        >
          <KeyRound size={14} />
          <span>Asignar manualmente</span>
        </button>
      </div>

      {mode === "email" ? (
        <>
          <div className={styles.infoBox}>
            Se enviará un enlace seguro de un solo uso (válido por <strong>60 minutos</strong>) a{" "}
            <strong>{user.email}</strong> mediante Resend para que el usuario elija su nueva
            contraseña sin compartirla por chat.
          </div>

          <div className={styles.footerActions}>
            <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button
              type="button"
              variant="primary"
              loading={isSubmitting}
              icon={<Mail size={16} />}
              onClick={handleSendResetEmail}
            >
              Enviar enlace por correo
            </Button>
          </div>
        </>
      ) : (
        <form onSubmit={handleManualSubmit} className={styles.form}>
          <div className={styles.passwordFieldGroup}>
            <FloatingInput
              label="Nueva Contraseña *"
              type="text"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              hint="Mínimo 6 caracteres. El usuario podrá iniciar sesión inmediatamente con esta clave."
            />

            <div className={styles.passwordHelperButtons}>
              <button
                type="button"
                className={styles.generateBtn}
                onClick={generateRandomPassword}
              >
                <Sparkles size={14} /> Generar contraseña segura
              </button>

              {newPassword && (
                <button type="button" className={styles.copyBtn} onClick={handleCopy}>
                  {copied ? <Check size={14} color="#16A34A" /> : <Copy size={14} />}
                  {copied ? "¡Copiada!" : "Copiar"}
                </button>
              )}
            </div>
          </div>

          <div className={styles.footerActions}>
            <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={isSubmitting}
              icon={<KeyRound size={16} />}
            >
              Actualizar Contraseña
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

export function ChangePasswordModal({ user, isOpen, onClose, onSuccess }: Props) {
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!user) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Restablecer Contraseña de Cuenta"
      size="md"
      isLoading={isSubmitting}
    >
      <ChangePasswordModalContent
        key={`${user.id}-${isOpen ? "open" : "closed"}`}
        user={user}
        onClose={onClose}
        onSuccess={onSuccess}
        isSubmitting={isSubmitting}
        setIsSubmitting={setIsSubmitting}
      />
    </Modal>
  );
}
