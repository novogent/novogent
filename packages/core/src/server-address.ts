/** Why an address the person typed cannot be used. */
export type AddressProblem = "empty" | "invalid" | "insecure";

export type ParsedAddress =
  | { ok: true; candidates: string[] }
  | { ok: false; problem: AddressProblem };

const SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;
const MAX_ADDRESS = 2048;

/** RFC 1918, loopback, link-local and the shared range private networks such as Tailscale use. */
function isPrivateIpv4(host: string): boolean {
  const parts = host.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255))
    return false;
  const [a = 0, b = 0] = parts;
  return (
    a === 127 ||
    a === 10 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254) ||
    (a === 100 && b >= 64 && b <= 127)
  );
}

function isPrivateIpv6(host: string): boolean {
  const bare = host.replace(/^\[|\]$/g, "").toLowerCase();
  return bare === "::1" || /^f[cd][0-9a-f]{2}:/.test(bare) || /^fe[89ab][0-9a-f]:/.test(bare);
}

const LOCAL_SUFFIXES = [".localhost", ".local", ".lan", ".home.arpa", ".internal", ".ts.net"];

/**
 * Whether a host is on the person's own network, where plain http is acceptable: loopback,
 * private addresses, single-label names and the suffixes local networks and Tailscale use.
 * Anywhere else a session cookie must not travel unencrypted.
 */
export function isLocalHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (host === "localhost" || LOCAL_SUFFIXES.some((suffix) => host.endsWith(suffix))) return true;
  if (host.startsWith("[")) return isPrivateIpv6(host);
  if (/^[\d.]+$/.test(host)) return isPrivateIpv4(host);
  return !host.includes(".");
}

/**
 * Whether an origin proves which Novogent answers there, which only a certificate does: another
 * machine can hold a private address, and another account of this computer a loopback port. A
 * `development` run also takes loopback, where its server has no certificate.
 */
export function isProvenOrigin(origin: string, development: boolean): boolean {
  if (!URL.canParse(origin)) return false;
  const { protocol, hostname } = new URL(origin);
  if (protocol === "https:") return true;
  return (
    development &&
    protocol === "http:" &&
    (hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      hostname === "[::1]" ||
      /^127(?:\.\d+){3}$/.test(hostname))
  );
}

/** An http(s) origin Novogent may open: https anywhere, http only on the person's own network. */
export function isAllowedOrigin(origin: string): boolean {
  if (!URL.canParse(origin)) return false;
  const url = new URL(origin);
  if (url.origin !== origin) return false;
  if (url.protocol === "https:") return true;
  return url.protocol === "http:" && isLocalHost(url.hostname);
}

function originFrom(text: string): string | null {
  if (!URL.canParse(text)) return null;
  const url = new URL(text);
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (!url.hostname || url.username || url.password) return null;
  return url.origin;
}

/**
 * The origins to try for what the person typed, in order. A pasted page address keeps only its
 * origin. Without a scheme, https comes first and http follows on the person's own network.
 */
export function parseServerAddress(input: string): ParsedAddress {
  const text = input.trim();
  if (!text) return { ok: false, problem: "empty" };
  if (text.length > MAX_ADDRESS || /\s/.test(text)) return { ok: false, problem: "invalid" };

  if (SCHEME.test(text)) {
    const origin = originFrom(text);
    if (!origin) return { ok: false, problem: "invalid" };
    return isAllowedOrigin(origin)
      ? { ok: true, candidates: [origin] }
      : { ok: false, problem: "insecure" };
  }

  const secure = originFrom(`https://${text}`);
  if (!secure) return { ok: false, problem: "invalid" };
  const host = new URL(secure).hostname;
  const plain = originFrom(`http://${text}`);
  return {
    ok: true,
    candidates: isLocalHost(host) && plain ? [secure, plain] : [secure],
  };
}

/** The host a person recognises, for messages: `novogent.company.com`, `192.168.1.5:5732`. */
export function hostOf(origin: string): string {
  return URL.canParse(origin) ? new URL(origin).host : origin;
}
