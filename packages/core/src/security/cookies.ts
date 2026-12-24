/** An Expires date has a comma of its own, so only a comma before `name=` parts two cookies. */
const NEXT = /,(?=\s*[^;,=\s]+=)/;

/**
 * What a client without a browser sends back after an answer: the `kept` Cookie header with the
 * answer's `Set-Cookie` header laid over it. The server deletes a cookie by an age of zero.
 */
export function cookieAfter(kept: string, setCookie: string | null): string {
  const cookies = new Map<string, string>();
  const put = (pair: string) => {
    const at = pair.indexOf("=");
    if (at > 0) cookies.set(pair.slice(0, at).trim(), pair.slice(at + 1).trim());
  };
  for (const pair of kept.split(";")) put(pair);
  for (const header of setCookie?.split(NEXT) ?? []) {
    const [pair = "", ...rules] = header.split(";");
    if (rules.some((rule) => /^\s*max-age=0\s*$/i.test(rule)))
      cookies.delete(pair.slice(0, pair.indexOf("=")).trim());
    else put(pair);
  }
  return [...cookies].map(([name, value]) => `${name}=${value}`).join("; ");
}
