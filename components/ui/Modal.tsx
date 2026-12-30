"use client";

import React, { useEffect, useId, useRef } from "react";
import { LinearProgress } from "./LinearProgress";
import styles from "./Modal.module.css";

/** Open modals, oldest first: Escape and scroll lock only concern the last/first one. */
const openModals: string[] = [];

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  /** Accessible name when there is no visible title bar */
  ariaLabel?: string;
  children: React.ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  showClose?: boolean;
  isLoading?: boolean;
  closeOnBackdropClick?: boolean;
}

export function Modal({
  isOpen,
  onClose,
  title,
  ariaLabel,
  children,
  size = "md",
  showClose = true,
  isLoading = false,
  closeOnBackdropClick = false,
}: ModalProps) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!isOpen) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    openModals.push(id);
    document.body.style.overflow = "hidden";
    // Keep an autoFocus field if the content has one
    if (!overlayRef.current?.contains(document.activeElement)) overlayRef.current?.focus();
    return () => {
      openModals.splice(openModals.indexOf(id), 1);
      if (openModals.length === 0) document.body.style.overflow = "";
      previouslyFocused?.focus?.();
    };
  }, [isOpen, id]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen && !isLoading && openModals.at(-1) === id) onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, isLoading, onClose, id]);

  if (!isOpen) return null;

  return (
    <div
      ref={overlayRef}
      className={styles.overlay}
      onClick={(e) => {
        if (closeOnBackdropClick && e.target === overlayRef.current && !isLoading) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title ?? ariaLabel}
      tabIndex={-1}
      style={{ outline: "none" }}
    >
      <div className={`${styles.modal} ${styles[`modal--${size}`]}`}>
        {isLoading && <LinearProgress size="sm" className={styles.topProgress} />}
        {(title || showClose) && (
          <div className={styles.header}>
            {title && <h2 className={styles.title}>{title}</h2>}
            {showClose && (
              <button
                type="button"
                onClick={onClose}
                className={styles.closeBtn}
                style={{ marginLeft: "auto" }}
                aria-label="Cerrar"
                disabled={isLoading}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            )}
          </div>
        )}
        <div className={styles.body}>{children}</div>
      </div>
    </div>
  );
}
