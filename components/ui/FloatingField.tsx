"use client";

import React from "react";
import { ChevronDown } from "lucide-react";
import styles from "./FloatingField.module.css";

interface FloatingInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  rightSlot?: React.ReactNode;
}

/**
 * Google Material-style outlined input with smooth floating label.
 */
export function FloatingInput({
  label,
  hint,
  rightSlot,
  id,
  value,
  className = "",
  ...props
}: FloatingInputProps) {
  const inputId = id ?? `ff-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  const isFilled = value !== undefined && value !== null && String(value).length > 0;

  return (
    <div>
      <div className={styles.field} data-filled={isFilled ? "true" : "false"}>
        <input
          id={inputId}
          value={value}
          placeholder=" "
          className={`${styles.control} ${rightSlot ? styles.controlWithRight : ""} ${className}`}
          {...props}
        />
        <label htmlFor={inputId} className={styles.label}>
          {label}
        </label>
        {rightSlot && <div className={styles.rightSlot}>{rightSlot}</div>}
      </div>
      {hint && <p className={styles.hint}>{hint}</p>}
    </div>
  );
}

interface FloatingSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  hint?: string;
  children: React.ReactNode;
}

/**
 * Google Material-style outlined select with floating label.
 */
export function FloatingSelect({
  label,
  hint,
  id,
  value,
  children,
  className = "",
  ...props
}: FloatingSelectProps) {
  const selectId = id ?? `fs-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  const isFilled = value !== undefined && value !== null && String(value).length > 0;

  return (
    <div>
      <div className={styles.field} data-filled={isFilled ? "true" : "false"}>
        <select
          id={selectId}
          value={value}
          className={`${styles.control} ${className}`}
          style={{ paddingRight: 38 }}
          {...props}
        >
          {children}
        </select>
        <label htmlFor={selectId} className={styles.label}>
          {label}
        </label>
        <ChevronDown size={16} className={styles.selectChevron} aria-hidden="true" />
      </div>
      {hint && <p className={styles.hint}>{hint}</p>}
    </div>
  );
}

interface FloatingTextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  hint?: string;
}

/**
 * Google Material-style outlined textarea with smooth floating label.
 */
export function FloatingTextarea({
  label,
  hint,
  id,
  value,
  className = "",
  ...props
}: FloatingTextareaProps) {
  const textareaId = id ?? `ft-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  const isFilled = value !== undefined && value !== null && String(value).length > 0;

  return (
    <div>
      <div className={styles.field} data-filled={isFilled ? "true" : "false"}>
        <textarea
          id={textareaId}
          value={value}
          placeholder=" "
          className={`${styles.control} ${styles.textarea} ${className}`}
          {...props}
        />
        <label htmlFor={textareaId} className={styles.label}>
          {label}
        </label>
      </div>
      {hint && <p className={styles.hint}>{hint}</p>}
    </div>
  );
}
