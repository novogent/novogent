/** An Expires date has a comma of its own, so only a comma before `name=` parts two cookies. */
const NEXT = /,(?=\s*[^;,=\s]+=)/;

/**
 * The server names a cookie with this at its https addresses and without it on the local network.
 * Both carry the same sign-in, so a client that moves between them keeps the bare name.
 */
const SECURE = "__Secure-";

const nameOf = (pair: string) => {
  const name = pair.slice(0, pair.indexOf("=")).trim();
  return name.startsWith(SECURE) ? name.slice(SECURE.length) : name;
};

/**
 * What a client without a browser keeps after an answer: the `kept` cookies with the answer's
 * `Set-Cookie` header laid over them. The server deletes a cookie by an age of zero.
 */
export function cookieAfter(kept: string, setCookie: string | null): string {
  const cookies = new Map<string, string>();
  const put = (pair: string) => {
    const at = pair.indexOf("=");
    if (at > 0) cookies.set(nameOf(pair), pair.slice(at + 1).trim());
  };
  for (const pair of kept.split(";")) put(pair);
  for (const header of setCookie?.split(NEXT) ?? []) {
    const [pair = "", ...rules] = header.split(";");
    if (rules.some((rule) => /^\s*max-age=0\s*$/i.test(rule))) cookies.delete(nameOf(pair));
    else put(pair);
  }
  return [...cookies].map(([name, value]) => `${name}=${value}`).join("; ");
}

/** The Cookie header for `kept` at any address of the server, under both names it may read. */
export const cookieHeader = (kept: string): string =>
  kept
    .split("; ")
    .filter(Boolean)
    .flatMap((pair) => [pair, SECURE + pair])
    .join("; ");

/** The token of the sign-in in `kept`, without the signature the server put on it. */
export function sessionTokenOf(kept: string): string | null {
  const value = /(?:^|;\s*)better-auth\.session_token=([^;]+)/.exec(kept)?.[1];
  if (!value) return null;
  const signed = decodeURIComponent(value);
  const at = signed.lastIndexOf(".");
  return at > 0 ? signed.slice(0, at) : null;
}
