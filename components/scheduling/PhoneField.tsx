"use client";

import React, { useId, useState } from "react";
import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { PHONE_COUNTRIES, flagUrl, phoneCountry, readPhoneInput } from "@/lib/phone/countries";
import ui from "./scheduling.module.css";
import styles from "./phone-field.module.css";

export interface PhoneValue {
  country: string;
  national: string;
}

interface Props {
  label: string;
  value: PhoneValue;
  onChange: (value: PhoneValue) => void;
  hint?: string;
  disabled?: boolean;
  autoComplete?: string;
}

/**
 * WhatsApp number with a country picker. With a mouse, a custom list with flags; on touch
 * screens, the phone's native list. CSS shows one or the other, so there is no layout jump.
 */
export function PhoneField({ label, value, onChange, hint, disabled, autoComplete = "tel" }: Props) {
  const id = useId();
  const country = phoneCountry(value.country);
  /** The list opens inside the themed root so it inherits its colors */
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const pickCountry = (code: string) => onChange({ ...value, country: code });
  const current = (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={flagUrl(country.code)} alt="" className={styles.flag} width={22} height={15} />
      <span aria-hidden="true">+{country.dial}</span>
      <ChevronDown size={14} aria-hidden="true" className={styles.chevron} />
    </>
  );
  return (
    <div className={ui.field}>
      <label className={ui.label} htmlFor={id}>
        {label}
      </label>
      <div className={styles.group} ref={(el) => setRoot(el?.closest<HTMLElement>("[data-theme]") ?? null)}>
        <Select.Root value={country.code} onValueChange={pickCountry} disabled={disabled}>
          <Select.Trigger className={`${styles.country} ${styles.custom}`} aria-label={`País: ${country.name}`}>
            {current}
          </Select.Trigger>
          <Select.Portal container={root}>
            <Select.Content className={styles.menu} position="popper" align="start" sideOffset={6}>
              <Select.Viewport>
                {PHONE_COUNTRIES.map((c) => (
                  <Select.Item key={c.code} value={c.code} className={styles.option}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={flagUrl(c.code)} alt="" className={styles.flag} width={22} height={15} />
                    <Select.ItemText>{c.name}</Select.ItemText>
                    <span className={styles.dial}>+{c.dial}</span>
                    <span className={styles.check}>
                      <Select.ItemIndicator>
                        <Check size={16} aria-hidden="true" />
                      </Select.ItemIndicator>
                    </span>
                  </Select.Item>
                ))}
              </Select.Viewport>
            </Select.Content>
          </Select.Portal>
        </Select.Root>
        <span className={`${styles.country} ${styles.native}`}>
          {current}
          <select
            aria-label="País"
            value={country.code}
            disabled={disabled}
            onChange={(e) => pickCountry(e.target.value)}
          >
            {PHONE_COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name} (+{c.dial})
              </option>
            ))}
          </select>
        </span>
        <input
          id={id}
          className={styles.number}
          value={value.national}
          onChange={(e) => onChange(readPhoneInput(e.target.value, country.code))}
          disabled={disabled}
          required
          type="tel"
          inputMode="tel"
          autoComplete={autoComplete}
          placeholder={country.placeholder}
          aria-describedby={hint ? `${id}-hint` : undefined}
        />
      </div>
      {hint && (
        <span id={`${id}-hint`} className={ui.hint}>
          {hint}
        </span>
      )}
    </div>
  );
}
