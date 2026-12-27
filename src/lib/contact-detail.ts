/**
 * The one way to answer someone: an email address or a phone number. Both are
 * kept in the message's `email` column, so everything that replies asks here
 * which of the two it holds.
 */
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/;

/** ٠-٩ and ۰-۹ as typed on an Arabic or Persian keyboard, to 0-9. */
const latinDigits = (s: string) =>
  s.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 0xf));

export type ContactDetail = { kind: "email" | "phone"; value: string };

/** null when the text is neither. */
export function parseContactDetail(input: string): ContactDetail | null {
  const text = latinDigits(input).trim();
  if (text.length <= 254 && EMAIL.test(text)) return { kind: "email", value: text.toLowerCase() };
  if (!/^\+?[\d\s().-]+$/.test(text)) return null;
  const digits = text.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) return null;
  return { kind: "phone", value: (text.startsWith("+") ? "+" : "") + digits };
}

/** Digits wa.me accepts, or null for a number written without a country code. */
export function internationalDigits(phone: string): string | null {
  if (phone.startsWith("+")) return phone.slice(1);
  if (phone.startsWith("00")) return phone.slice(2);
  return null;
}
