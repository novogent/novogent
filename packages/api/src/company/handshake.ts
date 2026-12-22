import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";

import { installIdSchema } from "@novogent/hermes";
import { replacementProofSchema } from "@novogent/installer/companion-config";
import { z } from "zod";

import { machineLabel } from "../schemas/enrollment";
import { NOVOGENT_VERSION } from "../version";
import type { PeerSession } from "./peer";

// The first frames of a machine's link. The machine greets with a nonce, the company answers with
// its own and proves their shared key over both, and only then does the machine prove it back and
// serve calls. The key never crosses, and a recorded answer fits no other pair of nonces. It is the
// digest of the credential from pairing on, and comes from the owner's one-time code before. Every
// later frame is sealed with keys made from it for this connection.

const secret = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const digest = z.string().regex(/^[a-f0-9]{64}$/);

export const greetingSchema = z.strictObject({
  version: z.literal(NOVOGENT_VERSION),
  installation: installIdSchema,
  nonce: secret,
  /** Names the pairing code without telling it. */
  pairing: digest.optional(),
});
export type Greeting = z.infer<typeof greetingSchema>;
const welcomeSchema = z.strictObject({ connection: z.uuid(), nonce: secret, proof: secret });
const entrySchema = z.strictObject({ claims: z.string(), proof: secret });
const claimsSchema = z.strictObject({
  hermes: z.string().min(1).max(64),
  address: machineLabel,
  /** The key the machine keeps from this pairing on, sealed under the pairing code's. */
  key: z.string().optional(),
  replacement: replacementProofSchema.optional(),
});

/** What a machine that proved its key says of itself; `key` is the one it is known by from now on. */
export type MachineEntry = Pick<z.infer<typeof claimsSchema>, "address" | "replacement"> & {
  key: string;
  pairing?: string;
};

/** The key a stored credential proves; the company keeps only this. */
export const enrolledKey = (credential: string) =>
  createHash("sha256").update(credential).digest("hex");

const derive = (key: string, ...parts: string[]) =>
  createHmac("sha256", key).update(JSON.stringify(parts));

/** A pairing code's public name and the key it proves. */
export const pairingKeys = (grant: string) => ({
  id: derive(grant, "pairing id").digest("hex"),
  key: derive(grant, "pairing key").digest("hex"),
});

const freshNonce = () => randomBytes(32).toString("base64url");

function proves(proof: string, expected: string) {
  const [given, wanted] = [Buffer.from(proof), Buffer.from(expected)];
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}

/** Everything both ends must agree on, so a proof counts for this one connection alone. */
const transcript = (
  company: string,
  { version, installation, nonce, pairing }: Greeting,
  welcome: Pick<z.infer<typeof welcomeSchema>, "connection" | "nonce">,
) =>
  JSON.stringify([
    version,
    company,
    installation,
    pairing ?? null,
    welcome.connection,
    nonce,
    welcome.nonce,
  ]);

const prove = (key: string, side: "company" | "machine", about: string, claims = "") =>
  derive(key, side, about, claims).digest("base64url");

const CIPHER = "aes-256-gcm";
const TAG = { authTagLength: 16 };

/**
 * Seals one value after another. The key is made for one purpose over both fresh nonces, so a plain
 * count is a safe IV, and a value that was dropped, repeated or moved does not open.
 */
function sealer(key: string, purpose: string, about: string) {
  const own = derive(key, purpose, about).digest();
  let count = 0n;
  const nextIv = () => {
    const iv = Buffer.alloc(12);
    iv.writeBigUInt64BE(count++, 4);
    return iv;
  };
  return {
    seal(...parts: Uint8Array[]) {
      const cipher = createCipheriv(CIPHER, own, nextIv(), TAG);
      const sealed = parts.map((part) => cipher.update(part));
      return Buffer.concat([...sealed, cipher.final(), cipher.getAuthTag()]);
    },
    open(sealed: Uint8Array) {
      const decipher = createDecipheriv(CIPHER, own, nextIv(), TAG);
      try {
        decipher.setAuthTag(sealed.subarray(-TAG.authTagLength));
        const value = decipher.update(sealed.subarray(0, -TAG.authTagLength));
        return Buffer.concat([value, decipher.final()]);
      } catch {
        return null;
      }
    },
  };
}

/** Every frame of a link after its handshake, as one end sends and reads them. */
export interface LinkFrames {
  seal(frame: string | Uint8Array): Uint8Array;
  /** Null for a frame the other end did not send, or not at this place in the order. */
  open(sealed: Uint8Array): string | Uint8Array | null;
}

const BINARY = Buffer.of(0);
const TEXT = Buffer.of(1);

/**
 * Whoever stands between the two ends can pass a handshake on, but holds no key: it can neither
 * read, change, repeat nor add a frame, only end the link.
 */
function linkFrames(key: string, side: "company" | "machine", about: string): LinkFrames {
  const out = sealer(key, `frames of the ${side}`, about);
  const into = sealer(key, `frames of the ${side === "company" ? "machine" : "company"}`, about);
  return {
    seal: (frame) =>
      typeof frame === "string" ? out.seal(TEXT, Buffer.from(frame)) : out.seal(BINARY, frame),
    open(sealed) {
      const frame = into.open(sealed);
      if (!frame?.length) return null;
      const body = frame.subarray(1);
      return frame[0] === TEXT[0] ? body.toString("utf8") : body;
    },
  };
}

function claimsOf(text: string) {
  try {
    return claimsSchema.safeParse(JSON.parse(text)).data;
  } catch {
    return undefined;
  }
}

/** The company's side: its proof for a greeting, and the check of what the machine answers. */
export function welcomeMachine(company: string, greeting: Greeting, key: string) {
  const { version, installation, pairing } = greeting;
  const fresh = { connection: randomUUID(), nonce: freshNonce() };
  const about = transcript(company, greeting, fresh);
  return {
    welcome: { ...fresh, proof: prove(key, "company", about) },
    /** Null unless the machine proved the same key over these nonces and its own claims. */
    admit(
      frame: unknown,
    ): { session: PeerSession; entry: MachineEntry; frames: LinkFrames } | null {
      const parsed = entrySchema.safeParse(frame);
      if (!parsed.success) return null;
      const { claims: text, proof } = parsed.data;
      if (!proves(proof, prove(key, "machine", about, text))) return null;
      const claims = claimsOf(text);
      if (!claims || (claims.key === undefined) !== (pairing === undefined)) return null;
      const sealed = claims.key && Buffer.from(claims.key, "base64url");
      const opened = sealed && sealer(key, "new key", about).open(sealed)?.toString("utf8");
      const kept = claims.key === undefined ? key : digest.safeParse(opened).data;
      if (!kept) return null;
      const { hermes, address, replacement } = claims;
      return {
        session: { company, connection: fresh.connection, installation, version, hermes },
        entry: { address, replacement, key: kept, pairing },
        frames: linkFrames(key, "company", about),
      };
    },
  };
}

/** The machine's side: its greeting, and its proof once the company proved itself. */
export function greetCompany(
  company: string,
  installation: string,
  credential: string,
  grant?: string,
) {
  const kept = enrolledKey(credential);
  const pairing = grant === undefined ? undefined : pairingKeys(grant);
  const key = pairing?.key ?? kept;
  const greeting: Greeting = {
    version: NOVOGENT_VERSION,
    installation,
    nonce: freshNonce(),
    pairing: pairing?.id,
  };
  return {
    greeting,
    /** Null when whoever answered did not prove this company's key over the greeting's nonce. */
    enter(
      frame: unknown,
      said: Pick<z.infer<typeof claimsSchema>, "hermes" | "address" | "replacement">,
    ) {
      const parsed = welcomeSchema.safeParse(frame);
      if (!parsed.success) return null;
      const { connection, proof } = parsed.data;
      const about = transcript(company, greeting, parsed.data);
      if (!proves(proof, prove(key, "company", about))) return null;
      const sealed = pairing && sealer(key, "new key", about).seal(Buffer.from(kept));
      const claims = JSON.stringify({ ...said, key: sealed?.toString("base64url") });
      const { hermes } = said;
      const session: PeerSession = {
        company,
        connection,
        installation,
        version: NOVOGENT_VERSION,
        hermes,
      };
      return {
        session,
        entry: { claims, proof: prove(key, "machine", about, claims) },
        frames: linkFrames(key, "machine", about),
      };
    },
  };
}
