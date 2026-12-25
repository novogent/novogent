import { createCipheriv, createDecipheriv, createHmac, hkdfSync } from "node:crypto";

import { z } from "zod";

const phoneSchema = z.strictObject({
  /** The phone's address at Apple, hex. */
  token: z.string().regex(/^[0-9a-f]{64,200}$/),
  /** Apple keeps the addresses of apps signed for development apart from those of its stores. */
  environment: z.enum(["development", "production"]),
  /** The public key of the one Novogent that may send to it, a raw P-256 point, base64url. */
  sender: z.string().regex(/^[A-Za-z0-9_-]{87}$/),
});
export type Phone = z.infer<typeof phoneSchema>;
export const parsePhone = (value: unknown): Phone | null =>
  phoneSchema.safeParse(value).data ?? null;

const NONCE = 12;
const TAG = 16;

/**
 * Push addresses that hold their phone themselves, sealed, so the relay stores nothing. The same
 * phone and sender always give the same address, because a server knows a device by it: the nonce
 * is therefore made from what is sealed and never at random.
 */
export class Addresses {
  private readonly sealKey: Buffer;
  private readonly nonceKey: Buffer;

  /** `secret` also names every address given out: another secret ends all of them. */
  constructor(secret: string | Buffer) {
    const derive = (info: string) => Buffer.from(hkdfSync("sha256", secret, "", info, 32));
    this.sealKey = derive("novogent relay address");
    this.nonceKey = derive("novogent relay nonce");
  }

  seal({ token, environment, sender }: Phone): string {
    const text = Buffer.from(JSON.stringify({ token, environment, sender }));
    const nonce = createHmac("sha256", this.nonceKey).update(text).digest().subarray(0, NONCE);
    const cipher = createCipheriv("aes-256-gcm", this.sealKey, nonce);
    const sealed = Buffer.concat([cipher.update(text), cipher.final()]);
    return Buffer.concat([nonce, sealed, cipher.getAuthTag()]).toString("base64url");
  }

  open(address: string): Phone | null {
    const bytes = Buffer.from(address, "base64url");
    if (bytes.length <= NONCE + TAG) return null;
    try {
      const decipher = createDecipheriv("aes-256-gcm", this.sealKey, bytes.subarray(0, NONCE));
      decipher.setAuthTag(bytes.subarray(-TAG));
      const text = Buffer.concat([
        decipher.update(bytes.subarray(NONCE, -TAG)),
        decipher.final(),
      ]).toString();
      return parsePhone(JSON.parse(text));
    } catch {
      return null;
    }
  }
}
