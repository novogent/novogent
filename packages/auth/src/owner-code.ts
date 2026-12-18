import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

// Crockford's base32: no I, L, O or U, so a code read aloud or retyped from a screen survives.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/**
 * A new owner code: 80 random bits as four groups of four characters (`7KQ2-M9XD-4TRB-H8WN`).
 * The installer keeps it beside the installation and puts it in the first account's link.
 */
export function newOwnerCode(): string {
  const bytes = randomBytes(16);
  const characters = [...bytes].map((byte) => ALPHABET[byte % 32]).join("");
  return [0, 4, 8, 12].map((at) => characters.slice(at, at + 4)).join("-");
}

/** The characters that count: case, dashes and spaces dropped, look-alike letters read as digits. */
function normalize(code: string): string {
  return code
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1");
}

/** Whether `given` is the installation's owner code, compared in constant time. */
export function ownerCodeMatches(expected: string, given: string | undefined): boolean {
  if (!given) return false;
  const digest = (code: string) => createHash("sha256").update(normalize(code)).digest();
  return timingSafeEqual(digest(expected), digest(given));
}
