import type { CustomerDetails, CustomerErrors } from "./types";

export const LIMITS = { nameMin: 2, nameMax: 80, addressMin: 10, addressMax: 250, landmarkMax: 100 } as const;

const collapse = (s: string) => s.replace(/\s+/g, " ").trim();

// Unicode letters + combining marks so Devanagari and other scripts pass, plus common name punctuation.
const NAME_PATTERN = /^[\p{L}\p{M}][\p{L}\p{M} .'’-]*$/u;

/** Returns the 10-digit Indian mobile number, or null when the input can't be one. */
export function normalizeMobile(raw: string): string | null {
  if (/[^\d\s+()-]/.test(raw)) return null;
  let digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

export function validateField(field: keyof CustomerDetails, value: string): string | null {
  const v = collapse(value);
  switch (field) {
    case "fullName":
      if (!v) return "Enter your full name.";
      if (v.length < LIMITS.nameMin) return "Your name needs at least 2 characters.";
      if (v.length > LIMITS.nameMax) return `Keep your name under ${LIMITS.nameMax} characters.`;
      if (!NAME_PATTERN.test(v)) return "Use letters only. Numbers and symbols aren't allowed in names.";
      return null;
    case "mobile":
      if (!value.trim()) return "Enter your mobile number.";
      if (/[^\d\s+()-]/.test(value)) return "Use digits only.";
      return normalizeMobile(value) ? null : "Enter a valid 10-digit mobile number starting with 6, 7, 8 or 9.";
    case "address":
      if (!v) return "Enter your delivery address.";
      if (v.length < LIMITS.addressMin) return "Add your house or flat number, street and area.";
      if (v.length > LIMITS.addressMax) return `Keep the address under ${LIMITS.addressMax} characters.`;
      return null;
    case "landmark":
      return v.length > LIMITS.landmarkMax ? `Keep the landmark under ${LIMITS.landmarkMax} characters.` : null;
  }
}

export const FIELD_ORDER: (keyof CustomerDetails)[] = ["fullName", "mobile", "address", "landmark"];

export function validateCustomer(details: CustomerDetails): CustomerErrors {
  const errors: CustomerErrors = {};
  for (const field of FIELD_ORDER) {
    const message = validateField(field, details[field]);
    if (message) errors[field] = message;
  }
  return errors;
}

/** Cleaned values safe to put in a message or send to an API. Call only after validation passes. */
export function normalizeCustomer(details: CustomerDetails): CustomerDetails {
  return {
    fullName: collapse(details.fullName),
    mobile: normalizeMobile(details.mobile) ?? details.mobile.trim(),
    address: collapse(details.address),
    landmark: collapse(details.landmark),
  };
}
