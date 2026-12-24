import { isAllowedOrigin } from "../server-address.ts";

/** What a pairing code carries: where this Novogent answers, best first, and the one-time code. */
export interface Pairing {
  readonly addresses: readonly string[];
  readonly code: string;
}

const START = "novogent://pair?";
const MAX_ADDRESSES = 8;
const CODE = /^[A-Za-z0-9_-]{43}$/;

/** The link in the QR code, which the phone's own camera opens in the app too. */
export function pairingLink({ addresses, code }: Pairing): string {
  const told = addresses
    .slice(0, MAX_ADDRESSES)
    .map((address): [string, string] => ["at", address]);
  return START + new URLSearchParams([...told, ["code", code]]).toString();
}

/**
 * Reads a pairing link, or null for anything else. A code comes from a camera or another app, so
 * an address that would carry a sign-in unencrypted over the internet is left out.
 */
export function readPairingLink(link: string): Pairing | null {
  if (!link.startsWith(START) || link.length > 4096) return null;
  const told = new URLSearchParams(link.slice(START.length));
  const code = told.get("code") ?? "";
  const addresses = [...new Set(told.getAll("at"))].filter(isAllowedOrigin).slice(0, MAX_ADDRESSES);
  return CODE.test(code) && addresses.length > 0 ? { addresses, code } : null;
}
