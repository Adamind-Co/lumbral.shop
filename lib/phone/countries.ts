/**
 * Countries offered when a customer types their WhatsApp number. The person picks
 * the country and types the local number; we store digits with the country code.
 * Each country needs its flag in public/images/countries_flags/<code>.svg.
 */
export interface PhoneCountryOption {
  code: string;
  name: string;
  dial: string;
  /** Valid lengths of the local number */
  digits: readonly number[];
  placeholder: string;
}

export const PHONE_COUNTRIES: readonly PhoneCountryOption[] = [
  { code: "CO", name: "Colombia", dial: "57", digits: [10], placeholder: "300 123 4567" },
  { code: "US", name: "Estados Unidos", dial: "1", digits: [10], placeholder: "202 555 0123" },
  { code: "MX", name: "México", dial: "52", digits: [10], placeholder: "55 1234 5678" },
  { code: "BR", name: "Brasil", dial: "55", digits: [10, 11], placeholder: "11 91234 5678" },
  { code: "PE", name: "Perú", dial: "51", digits: [9], placeholder: "912 345 678" },
];

export const DEFAULT_PHONE_COUNTRY = "CO";

export function phoneCountry(code: string): PhoneCountryOption {
  return PHONE_COUNTRIES.find((c) => c.code === code) ?? PHONE_COUNTRIES[0];
}

/** Splits stored digits ("573001234567") into country and local number; null when no country fits. */
export function splitPhone(digits: string): { country: string; national: string } | null {
  const clean = digits.replace(/\D/g, "");
  const match = PHONE_COUNTRIES.find((c) => clean.startsWith(c.dial) && c.digits.includes(clean.length - c.dial.length));
  return match ? { country: match.code, national: clean.slice(match.dial.length) } : null;
}

/**
 * Reads what was typed or pasted. An international number ("+52 55…", "0052…", or an
 * autofilled "57300…") switches the country instead of being appended to the prefix.
 */
export function readPhoneInput(raw: string, country: string): { country: string; national: string } {
  let digits = raw.replace(/\D/g, "");
  const international = /^\s*(\+|00)/.test(raw);
  if (international && digits.startsWith("00")) digits = digits.slice(2);
  const current = phoneCountry(country);
  if (international) {
    const split = splitPhone(digits);
    if (split) return split;
  } else if (digits.startsWith(current.dial) && current.digits.includes(digits.length - current.dial.length) && !current.digits.includes(digits.length)) {
    return { country: current.code, national: digits.slice(current.dial.length) };
  }
  return { country: current.code, national: digits.slice(0, 15) };
}

export function isCompletePhone(country: string, national: string): boolean {
  return phoneCountry(country).digits.includes(national.replace(/\D/g, "").length);
}

/** Digits with country code, ready for WhatsApp. */
export function fullPhone(country: string, national: string): string {
  return `${phoneCountry(country).dial}${national.replace(/\D/g, "")}`;
}

export function flagUrl(code: string): string {
  return `/images/countries_flags/${code.toLowerCase()}.svg`;
}
