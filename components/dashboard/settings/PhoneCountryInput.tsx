"use client";

import React, { useState, useRef, useEffect } from "react";
import { ChevronDown, Check } from "lucide-react";
import styles from "./PhoneCountryInput.module.css";

export interface PhoneCountry {
  code: "CO" | "US";
  name: string;
  flagUrl: string;
  dialCode: string; // digits only: "57" | "1"
  prefix: string;   // "+57" | "+1"
  placeholder: string;
}

export const PHONE_COUNTRIES: PhoneCountry[] = [
  {
    code: "CO",
    name: "Colombia",
    flagUrl: "/images/countries_flags/co.svg",
    dialCode: "57",
    prefix: "+57",
    placeholder: "300 123 4567",
  },
  {
    code: "US",
    name: "Estados Unidos",
    flagUrl: "/images/countries_flags/us.svg",
    dialCode: "1",
    prefix: "+1",
    placeholder: "202 555 0123",
  },
];

function parseStoredPhone(raw: string): { country: PhoneCountry; localDigits: string } {
  const digits = raw.replace(/\D/g, "");
  if (!digits) {
    return { country: PHONE_COUNTRIES[0], localDigits: "" };
  }
  if (digits.startsWith("57") && digits.length > 10) {
    return { country: PHONE_COUNTRIES[0], localDigits: digits.slice(2, 12) };
  }
  if (digits.startsWith("1") && digits.length === 11) {
    return { country: PHONE_COUNTRIES[1], localDigits: digits.slice(1, 11) };
  }
  return { country: PHONE_COUNTRIES[0], localDigits: digits.slice(0, 10) };
}

interface PhoneCountryInputProps {
  id: string;
  value: string;
  onChange: (fullNumber: string) => void;
  ariaLabel?: string;
}

export function PhoneCountryInput({
  id,
  value,
  onChange,
  ariaLabel = "Número de teléfono",
}: PhoneCountryInputProps) {
  const initialParsed = parseStoredPhone(value);
  const [selectedCode, setSelectedCode] = useState<"CO" | "US">(initialParsed.country.code);
  const [localDigits, setLocalDigits] = useState(initialParsed.localDigits);
  const [isOpen, setIsOpen] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  // Tracks the last value emitted by this component so typing never triggers re-parsing
  const lastEmittedRef = useRef<string>(value);

  useEffect(() => {
    if (value === lastEmittedRef.current) return;
    lastEmittedRef.current = value;
    const next = parseStoredPhone(value);
    setSelectedCode(next.country.code);
    setLocalDigits(next.localDigits);
  }, [value]);

  const activeCountry =
    PHONE_COUNTRIES.find((c) => c.code === selectedCode) ?? PHONE_COUNTRIES[0];

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  function emitChange(country: PhoneCountry, digitsOnly: string) {
    const full = digitsOnly ? `${country.dialCode}${digitsOnly}` : "";
    lastEmittedRef.current = full;
    onChange(full);
  }

  function handleDigitsChange(e: React.ChangeEvent<HTMLInputElement>) {
    const clean = e.target.value.replace(/\D/g, "").slice(0, 10);
    setLocalDigits(clean);
    emitChange(activeCountry, clean);
  }

  function handleSelectCountry(country: PhoneCountry) {
    setSelectedCode(country.code);
    setIsOpen(false);
    emitChange(country, localDigits);
  }

  return (
    <div className={styles.wrapper} ref={containerRef}>
      <div className={styles.control}>
        <button
          type="button"
          className={styles.countryBtn}
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          aria-label={`País seleccionado: ${activeCountry.name} (${activeCountry.prefix})`}
        >
          <img
            src={activeCountry.flagUrl}
            alt={activeCountry.name}
            className={styles.flagImg}
          />
          <span className={styles.prefix}>{activeCountry.prefix}</span>
          <ChevronDown
            size={15}
            className={`${styles.chevron} ${isOpen ? styles.chevronOpen : ""}`}
          />
        </button>

        <input
          id={id}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          value={localDigits}
          onChange={handleDigitsChange}
          placeholder={activeCountry.placeholder}
          aria-label={ariaLabel}
          className={styles.input}
        />
      </div>

      {isOpen && (
        <div className={styles.dropdown} role="listbox" aria-label="Seleccionar país">
          {PHONE_COUNTRIES.map((country) => {
            const isSelected = country.code === activeCountry.code;
            return (
              <button
                key={country.code}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => handleSelectCountry(country)}
                className={`${styles.option} ${isSelected ? styles.optionActive : ""}`}
              >
                <img
                  src={country.flagUrl}
                  alt={country.name}
                  className={styles.flagImg}
                />
                <span className={styles.optionName}>{country.name}</span>
                <span className={styles.optionDial}>{country.prefix}</span>
                {isSelected && <Check size={15} className={styles.optionCheck} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
