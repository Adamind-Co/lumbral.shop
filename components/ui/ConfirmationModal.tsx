"use client";

import React, { useEffect, useState } from "react";
import { Modal } from "./Modal";
import { Button } from "./Button";
import { AlertTriangle, AlertCircle, Info } from "lucide-react";
import styles from "./ConfirmationModal.module.css";

export interface ConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  message: React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  variant?: "danger" | "warning" | "primary";
  isLoading?: boolean;
  /** When set, user must type this exact text (case-insensitive) to unlock confirmation */
  requiredConfirmText?: string;
  confirmInputLabel?: React.ReactNode;
}

export function ConfirmationModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmText = "Confirmar",
  cancelText = "Cancelar",
  variant = "primary",
  isLoading = false,
  requiredConfirmText,
  confirmInputLabel,
}: ConfirmationModalProps) {
  const [typedText, setTypedText] = useState("");

  useEffect(() => {
    if (!isOpen) {
      setTypedText("");
    }
  }, [isOpen]);

  const requiresTyping = Boolean(requiredConfirmText && requiredConfirmText.trim().length > 0);
  const isTextMatched =
    !requiresTyping ||
    typedText.trim().toLowerCase() === requiredConfirmText!.trim().toLowerCase();

  const getIcon = () => {
    switch (variant) {
      case "danger":
        return <AlertTriangle size={22} />;
      case "warning":
        return <AlertCircle size={22} />;
      case "primary":
      default:
        return <Info size={22} />;
    }
  };

  const getButtonVariant = () => {
    switch (variant) {
      case "danger":
        return "danger";
      case "warning":
        return "orange";
      case "primary":
      default:
        return "primary";
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel={title}
      size="sm"
      showClose={!isLoading}
      isLoading={isLoading}
    >
      <div className={styles.content}>
        <div className={styles.bodyRow}>
          <div className={`${styles.iconCircle} ${styles[`iconCircle--${variant}`]}`}>
            {getIcon()}
          </div>
          <div className={styles.textGroup}>
            <h3 className={styles.title}>{title}</h3>
            <div className={styles.message}>{message}</div>
          </div>
        </div>

        {requiresTyping && (
          <div className={styles.confirmInputBox}>
            <label htmlFor="confirm-typed-input" className={styles.confirmInputLabel}>
              {confirmInputLabel || (
                <>
                  Escribe <code>{requiredConfirmText}</code> para confirmar
                </>
              )}
            </label>
            <input
              id="confirm-typed-input"
              type="text"
              autoComplete="off"
              spellCheck={false}
              className={styles.confirmInput}
              placeholder={requiredConfirmText}
              value={typedText}
              onChange={(e) => setTypedText(e.target.value)}
              disabled={isLoading}
            />
          </div>
        )}

        <div className={styles.footer}>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={isLoading}
          >
            {cancelText}
          </Button>

          <Button
            type="button"
            variant={getButtonVariant()}
            size="sm"
            onClick={onConfirm}
            loading={isLoading}
            disabled={isLoading || !isTextMatched}
          >
            {confirmText}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
