import { createPublicKey, verify } from "node:crypto";

import { z } from "zod";

const claimsSchema = z.object({ aud: z.string(), exp: z.number() });
/** RFC 8292: a token may be valid for at most a day; a minute is left for clocks that differ. */
const LONGEST_SECONDS = 24 * 60 * 60 + 60;

const HEADER = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), ?k=([\w-]+)$/;

/** Whether `header` (RFC 8292) is signed for `audience` with the private half of `sender`. */
export function signedBy(
  header: string | undefined,
  sender: string,
  audience: string,
  now = Date.now(),
): boolean {
  const [, head, body, signature, key] = HEADER.exec(header ?? "") ?? [];
  if (!head || !body || !signature || key !== sender) return false;
  try {
    const point = Buffer.from(sender, "base64url");
    const publicKey = createPublicKey({
      format: "jwk",
      key: {
        kty: "EC",
        crv: "P-256",
        x: point.subarray(1, 33).toString("base64url"),
        y: point.subarray(33, 65).toString("base64url"),
      },
    });
    const claims = claimsSchema.parse(JSON.parse(Buffer.from(body, "base64url").toString()));
    const left = claims.exp - now / 1000;
    return (
      claims.aud === audience &&
      left > 0 &&
      left <= LONGEST_SECONDS &&
      verify(
        "SHA256",
        Buffer.from(`${head}.${body}`),
        { key: publicKey, dsaEncoding: "ieee-p1363" },
        Buffer.from(signature, "base64url"),
      )
    );
  } catch {
    return false;
  }
}
