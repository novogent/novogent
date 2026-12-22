import { wallClock } from "../reader-clock.ts";

/** Digits only, as a card number is stored and checked. */
export const cardDigits = (value: string) => value.replace(/\D+/g, "");

/** The Luhn check every payment card number passes; catches a mistyped digit before saving. */
export function isCardNumber(value: string): boolean {
  const digits = cardDigits(value);
  if (digits.length < 12 || digits.length > 19) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i += 1) {
    let digit = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

export type CardBrand = "visa" | "mastercard" | "amex" | "discover" | "troy" | "card";

/** The card's network from its first digits, for a default label. */
export function cardBrand(value: string): CardBrand {
  const digits = cardDigits(value);
  if (digits.startsWith("4")) return "visa";
  if (/^(5[1-5]|2(2[2-9]|[3-6]\d|7[01]|720))/.test(digits)) return "mastercard";
  if (/^3[47]/.test(digits)) return "amex";
  if (digits.startsWith("9792")) return "troy";
  if (/^(6011|65|64[4-9])/.test(digits)) return "discover";
  return "card";
}

const BRAND_NAMES: Record<Exclude<CardBrand, "card">, string> = {
  visa: "Visa",
  mastercard: "Mastercard",
  amex: "American Express",
  discover: "Discover",
  troy: "Troy",
};

/** "Visa •••• 4242": what a card is called when the person gives it no name of their own. */
export function cardLabel(value: string, fallback: string): string {
  const digits = cardDigits(value);
  const brand = cardBrand(digits);
  const name = brand === "card" ? fallback : BRAND_NAMES[brand];
  return digits.length >= 4 ? `${name} •••• ${digits.slice(-4)}` : name;
}

/** The site a login is filled on, as a person reads it: `github.com`. */
export function siteName(origin: string | null): string | null {
  if (!origin) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(origin) ? origin : `https://${origin}`);
    return url.port ? `${url.hostname}:${url.port}` : url.hostname;
  } catch {
    return origin;
  }
}

/** Whether a typed site can become an origin (`github.com`, `https://github.com/login`). */
export function isSite(value: string): boolean {
  const text = value.trim();
  if (!text || /\s/.test(text)) return false;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
    const web = url.protocol === "https:" || url.protocol === "http:";
    return web && (url.hostname.includes(".") || url.hostname === "localhost");
  } catch {
    return false;
  }
}

/** The years a card form offers: this one and the next fifteen. */
export function expiryYears(now: Date): string[] {
  const year = wallClock(now.getTime()).y;
  return Array.from({ length: 16 }, (_, i) => String(year + i));
}
