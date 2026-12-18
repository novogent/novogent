import {
  createDecipheriv,
  createECDH,
  createPublicKey,
  createVerify,
  hkdfSync,
  randomBytes,
} from "node:crypto";
import { createServer, type IncomingHttpHeaders } from "node:http";

import type { WebPushSubscription } from "./web-push";

// Test stand-ins for the two ends of Web Push that are not Novogent's: a browser's keys (to read a
// push back) and a push service on this machine (to receive one). Nothing here reaches a real
// browser vendor's push service.

/** A browser's side of a subscription: its key pair and auth secret, and a way to read its pushes. */
export function testBrowser() {
  const keys = createECDH("prime256v1");
  keys.generateKeys();
  const auth = randomBytes(16);
  return {
    subscription(endpoint: string): WebPushSubscription {
      return {
        endpoint,
        keys: { p256dh: keys.getPublicKey("base64url"), auth: auth.toString("base64url") },
      };
    },
    /** Decrypts an aes128gcm body the way the browser does (RFC 8291), returning the payload. */
    read(body: Buffer): string {
      const salt = body.subarray(0, 16);
      const senderKey = body.subarray(21, 21 + body.readUInt8(20));
      const sealed = body.subarray(21 + senderKey.length);
      const shared = keys.computeSecret(senderKey);
      const info = Buffer.concat([Buffer.from("WebPush: info\0"), keys.getPublicKey(), senderKey]);
      const ikm = Buffer.from(hkdfSync("sha256", shared, auth, info, 32));
      const key = Buffer.from(hkdfSync("sha256", ikm, salt, "Content-Encoding: aes128gcm\0", 16));
      const nonce = Buffer.from(hkdfSync("sha256", ikm, salt, "Content-Encoding: nonce\0", 12));
      const decipher = createDecipheriv("aes-128-gcm", key, nonce);
      decipher.setAuthTag(sealed.subarray(-16));
      const plain = Buffer.concat([decipher.update(sealed.subarray(0, -16)), decipher.final()]);
      if (plain.at(-1) !== 2) throw new Error("The push is not one final record");
      return plain.subarray(0, -1).toString("utf8");
    },
  };
}

/** Checks a VAPID `Authorization` header and returns its claims and public key. */
export function readVapid(header: string): { claims: Record<string, unknown>; publicKey: string } {
  const match = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(\S+)$/.exec(header);
  if (!match) throw new Error(`Not a VAPID header: ${header}`);
  const [, head = "", body = "", signature = "", publicKey = ""] = match;
  const point = Buffer.from(publicKey, "base64url");
  const key = createPublicKey({
    format: "jwk",
    key: {
      kty: "EC",
      crv: "P-256",
      x: point.subarray(1, 33).toString("base64url"),
      y: point.subarray(33, 65).toString("base64url"),
    },
  });
  const valid = createVerify("SHA256")
    .update(`${head}.${body}`)
    .verify({ key, dsaEncoding: "ieee-p1363" }, Buffer.from(signature, "base64url"));
  if (!valid) throw new Error("The VAPID signature does not verify");
  const claims: unknown = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  if (typeof claims !== "object" || claims === null) throw new Error("No VAPID claims");
  return { claims: { ...claims }, publicKey };
}

export interface ReceivedPush {
  path: string;
  headers: IncomingHttpHeaders;
  body: Buffer;
}

/** A push service on 127.0.0.1 that records each push and answers `status` (201 by default). */
export async function startPushService() {
  const received: ReceivedPush[] = [];
  let status = 201;
  const server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      received.push({
        path: request.url ?? "",
        headers: request.headers,
        body: Buffer.concat(chunks),
      });
      response.writeHead(status).end();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("The push service has no port");
  return {
    url: `http://127.0.0.1:${address.port}`,
    received,
    answer(next: number) {
      status = next;
    },
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
