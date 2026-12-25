import { createDecipheriv, createECDH, hkdfSync, randomBytes } from "node:crypto";
import { createServer, type IncomingHttpHeaders } from "node:http";

import { expect, type Page } from "@playwright/test";

import { rpc, type StateCookie } from "./account.ts";
import type { StackUrls } from "./stack/stack.ts";

// Web Push without a vendor push service. Chromium under test has none, so a page's PushManager
// hands out a subscription whose address is a push service a spec runs on 127.0.0.1 (the server
// takes loopback push addresses in development only). The server's real Web Push sender encrypts
// and signs each note for it, and the spec decrypts it with the subscription's private key.

interface Received {
  headers: IncomingHttpHeaders;
  body: Buffer;
}

/** A push service on this machine that records what reaches it. */
export async function pushService() {
  const received: Received[] = [];
  const server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      received.push({ headers: request.headers, body: Buffer.concat(chunks) });
      response.writeHead(201).end();
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("no port");
  return {
    endpoint: `http://127.0.0.1:${address.port}/push/${randomBytes(6).toString("hex")}`,
    received,
    close: () => new Promise<void>((done) => server.close(() => done())),
  };
}

/** The browser's half of a subscription, and how it reads an aes128gcm push (RFC 8291). */
export function browserKeys() {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  const auth = randomBytes(16);
  const own = ecdh.getPublicKey();
  return {
    keys: { p256dh: own.toString("base64url"), auth: auth.toString("base64url") },
    open(body: Buffer): unknown {
      const idLength = body.readUInt8(20);
      const salt = body.subarray(0, 16);
      const sender = body.subarray(21, 21 + idLength);
      const derive = (ikm: Buffer, withSalt: Buffer, info: string | Buffer, size: number) =>
        Buffer.from(hkdfSync("sha256", ikm, withSalt, info, size));
      const prk = derive(
        ecdh.computeSecret(sender),
        auth,
        Buffer.concat([Buffer.from("WebPush: info\0"), own, sender]),
        32,
      );
      const decipher = createDecipheriv(
        "aes-128-gcm",
        derive(prk, salt, "Content-Encoding: aes128gcm\0", 16),
        derive(prk, salt, "Content-Encoding: nonce\0", 12),
      );
      const sealed = body.subarray(21 + idLength);
      decipher.setAuthTag(sealed.subarray(sealed.length - 16));
      const plain = Buffer.concat([
        decipher.update(sealed.subarray(0, sealed.length - 16)),
        decipher.final(),
      ]);
      return JSON.parse(plain.subarray(0, plain.length - 1).toString("utf8"));
    },
  };
}

export type Keys = ReturnType<typeof browserKeys>["keys"];

/**
 * Stands in for the browser's push service: subscribe and getSubscription answer locally. A
 * capture's browser blocks service workers, so there `worker` also stands in for the registration.
 */
export async function fakePushManager(
  page: Page,
  endpoint: string,
  keys: Keys,
  worker = false,
): Promise<void> {
  await page.addInitScript(
    ({ endpoint, keys, worker }) => {
      if (worker) {
        Object.defineProperty(ServiceWorkerContainer.prototype, "ready", {
          configurable: true,
          get: () => Promise.resolve({ pushManager: Object.create(PushManager.prototype) }),
        });
      }
      const slot = "e2e-push-key";
      const made = (key: ArrayBufferLike) => ({
        endpoint,
        expirationTime: null,
        options: { applicationServerKey: key, userVisibleOnly: true },
        toJSON: () => ({ endpoint, expirationTime: null, keys }),
        getKey: () => null,
        unsubscribe: async () => {
          localStorage.removeItem(slot);
          return true;
        },
      });
      // Defined, not assigned: the stand-in returns a plain object in a PushSubscription's shape.
      Object.defineProperty(PushManager.prototype, "subscribe", {
        configurable: true,
        value: async (options: PushSubscriptionOptionsInit) => {
          const raw = options.applicationServerKey;
          const key =
            raw instanceof ArrayBuffer
              ? new Uint8Array(raw)
              : ArrayBuffer.isView(raw)
                ? new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength)
                : new Uint8Array();
          localStorage.setItem(slot, btoa(String.fromCharCode(...key)));
          return made(key.slice().buffer);
        },
      });
      Object.defineProperty(PushManager.prototype, "getSubscription", {
        configurable: true,
        value: async () => {
          const saved = localStorage.getItem(slot);
          if (!saved) return null;
          return made(Uint8Array.from(atob(saved), (char) => char.charCodeAt(0)).buffer);
        },
      });
    },
    { endpoint, keys, worker },
  );
}

/**
 * Signs every device of this person out of notifications. The run's owner is shared by all specs,
 * so a device a spec leaves behind is listed, and sent every later note, in the specs after it.
 */
export async function forgetDevices(
  stack: StackUrls,
  cookies: readonly StateCookie[],
): Promise<void> {
  const overview = (await rpc(stack, "notifications/overview", {}, cookies).catch(() => null)) as {
    devices?: { id: string }[];
  } | null;
  for (const { id } of overview?.devices ?? [])
    await rpc(stack, "notifications/remove", { device: id }, cookies).catch(() => undefined);
}

/**
 * Turns notifications on in Settings for this browser and waits until the server has its device.
 * The switch shows the new state while the sign-up is still on its way (`aria-busy`), and a note
 * sent before the sign-up lands has no device to reach.
 */
export async function turnOnNotes(page: Page): Promise<void> {
  await page.goto("/settings/notifications");
  const device = page.locator('#notifications-device [role="switch"]');
  await expect(device).toBeVisible({ timeout: 60_000 });
  if ((await device.getAttribute("aria-checked")) !== "true") await device.click();
  await expect(device).toHaveAttribute("aria-checked", "true", { timeout: 30_000 });
  await expect(device).not.toHaveAttribute("aria-busy", "true", { timeout: 60_000 });
}
