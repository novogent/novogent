import {
  createCipheriv,
  createECDH,
  createPrivateKey,
  createSign,
  ECDH,
  hkdfSync,
  randomBytes,
  type KeyObject,
} from "node:crypto";

// Web Push on Node's own crypto. A browser that signs up hands the server a push address at its
// maker's push service and two keys of its own; every payload is encrypted for that browser alone
// (RFC 8291, aes128gcm) and every request is signed with the installation's key pair (VAPID, RFC
// 8292), so the push service learns who sends and only ever carries ciphertext.

/** A browser's push subscription: its push address and its keys, base64url. */
export interface WebPushSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** The installation's VAPID key pair, base64url: the raw public point and the private scalar. */
export interface VapidKeys {
  publicKey: string;
  privateKey: string;
}

export interface PushOptions {
  /** Seconds the push service keeps trying a device that is away. */
  ttl: number;
  /** `high` wakes a sleeping phone at once; `normal` may wait for a better moment. */
  urgency: "high" | "normal";
}

/** What the push service answered: its status, and whether the subscription is gone for good. */
export interface PushResult {
  status: number;
  gone: boolean;
}

/** One record holds the whole payload; push services take bodies up to 4096 bytes. */
const RECORD_SIZE = 4096;
const TOKEN_SECONDS = 12 * 60 * 60;
const SEND_TIMEOUT_MS = 15_000;

const encode = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url");
const decode = (text: string) => Buffer.from(text, "base64url");

export function generateVapidKeys(): VapidKeys {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  return { publicKey: encode(ecdh.getPublicKey()), privateKey: encode(ecdh.getPrivateKey()) };
}

/** True when the two keys are one P-256 pair (a truncated or edited row is not). */
export function isVapidPair(keys: VapidKeys): boolean {
  try {
    const ecdh = createECDH("prime256v1");
    ecdh.setPrivateKey(decode(keys.privateKey));
    return ecdh.getPublicKey().equals(decode(keys.publicKey));
  } catch {
    return false;
  }
}

/** True when a browser's push key is a point on P-256; random bytes of the right length are not. */
export function isPushKey(key: string): boolean {
  try {
    ECDH.convertKey(decode(key), "prime256v1");
    return true;
  } catch {
    return false;
  }
}

const IPV4 = /^\d{1,3}(?:\.\d{1,3}){3}$/;

/** A host name on the public internet: not an IP address, a bare name or a private or reserved suffix. */
export function isPublicHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (IPV4.test(host) || host.startsWith("[") || !host.includes(".")) return false;
  return !/\.(local|localhost|internal|lan|home|arpa|test|example|invalid)$/.test(host);
}

/**
 * The sender's contact for every push (RFC 8292 `sub`): the first of `origins` that is https on a
 * public host, or null when none is. Apple's push service answers 403 BadJwtToken to a localhost,
 * http or reserved-name subject and so refuses every note to Safari and the iPhone.
 */
export function pushSubject(origins: readonly string[]): string | null {
  for (const origin of origins) {
    if (!URL.canParse(origin)) continue;
    const url = new URL(origin);
    if (url.protocol === "https:" && isPublicHost(url.hostname)) return url.origin;
  }
  return null;
}

const signers = new Map<string, KeyObject>();

function signerOf(keys: VapidKeys): KeyObject {
  let signer = signers.get(keys.privateKey);
  if (!signer) {
    const point = decode(keys.publicKey);
    signer = createPrivateKey({
      format: "jwk",
      key: {
        kty: "EC",
        crv: "P-256",
        d: keys.privateKey,
        x: encode(point.subarray(1, 33)),
        y: encode(point.subarray(33, 65)),
      },
    });
    signers.set(keys.privateKey, signer);
  }
  return signer;
}

/**
 * The `Authorization` header for one push service (RFC 8292): an ES256 token for the service's
 * origin, valid 12 hours, naming `subject` as the sender's contact.
 */
export function vapidHeader(
  endpoint: string,
  keys: VapidKeys,
  subject: string,
  now = Date.now(),
): string {
  const part = (value: object) => encode(Buffer.from(JSON.stringify(value)));
  const claims = {
    aud: new URL(endpoint).origin,
    exp: Math.floor(now / 1000) + TOKEN_SECONDS,
    sub: subject,
  };
  const unsigned = `${part({ typ: "JWT", alg: "ES256" })}.${part(claims)}`;
  // A JWT carries the ECDSA signature as r and s side by side, not as DER.
  const signature = createSign("SHA256")
    .update(unsigned)
    .sign({ key: signerOf(keys), dsaEncoding: "ieee-p1363" });
  return `vapid t=${unsigned}.${encode(signature)}, k=${keys.publicKey}`;
}

/**
 * `payload` encrypted for one browser (RFC 8291 with RFC 8188's aes128gcm framing). The salt and
 * the one-time sender key are fresh for every push; a test passes fixed ones to compare with the
 * RFC's worked example.
 */
export function encryptPayload(
  subscription: WebPushSubscription,
  payload: Uint8Array,
  fixed?: { salt: Buffer; senderPrivateKey: Buffer },
): Buffer {
  const receiverKey = decode(subscription.keys.p256dh);
  const authSecret = decode(subscription.keys.auth);
  const salt = fixed?.salt ?? randomBytes(16);
  const sender = createECDH("prime256v1");
  if (fixed) sender.setPrivateKey(fixed.senderPrivateKey);
  else sender.generateKeys();
  const senderKey = sender.getPublicKey();
  const shared = sender.computeSecret(receiverKey);

  const derive = (key: Buffer, withSalt: Buffer, info: Buffer, length: number) =>
    Buffer.from(hkdfSync("sha256", key, withSalt, info, length));
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), receiverKey, senderKey]);
  const inputKey = derive(shared, authSecret, keyInfo, 32);
  const contentKey = derive(inputKey, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16);
  const nonce = derive(inputKey, salt, Buffer.from("Content-Encoding: nonce\0"), 12);

  // The one record ends with the delimiter 0x02, which marks it as the last.
  const cipher = createCipheriv("aes-128-gcm", contentKey, nonce);
  const sealed = Buffer.concat([
    cipher.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
  const header = Buffer.alloc(21);
  salt.copy(header, 0);
  header.writeUInt32BE(RECORD_SIZE, 16);
  header.writeUInt8(senderKey.length, 20);
  return Buffer.concat([header, senderKey, sealed]);
}

/**
 * Sends one push. It never throws: an unreachable push service is a result with status 0, and
 * 404 or 410 means the browser unsubscribed or the subscription expired.
 */
export async function sendWebPush(
  subscription: WebPushSubscription,
  payload: string,
  keys: VapidKeys,
  subject: string,
  options: PushOptions,
): Promise<PushResult> {
  try {
    const response = await fetch(subscription.endpoint, {
      method: "POST",
      headers: {
        authorization: vapidHeader(subscription.endpoint, keys, subject),
        "content-encoding": "aes128gcm",
        "content-type": "application/octet-stream",
        ttl: String(options.ttl),
        urgency: options.urgency,
      },
      body: new Uint8Array(encryptPayload(subscription, Buffer.from(payload))),
      redirect: "error",
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    await response.body?.cancel().catch(() => undefined);
    return { status: response.status, gone: response.status === 404 || response.status === 410 };
  } catch {
    return { status: 0, gone: false };
  }
}
