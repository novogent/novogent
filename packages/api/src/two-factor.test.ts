import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, test } from "node:test";

import { type Auth, createAuth } from "@novogent/auth";
import { session } from "@novogent/db/schema/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import z from "zod";

import { AuthWindow, env, sessionSchema } from "./auth-window.fixtures";

// An authenticator app's code after the password, through better-auth's own HTTP handler.

const EMAIL = "owner@example.test";
const password = randomBytes(18).toString("base64url");
const startedSchema = z.object({ totpURI: z.string(), backupCodes: z.array(z.string()) });

let store: TestDatabase;
let auth: Auth;
let browser: AuthWindow;

beforeEach(async () => {
  store = createTestDatabase();
  auth = createAuth(env, store.db);
  browser = new AuthWindow(auth);
  const signedUp = await browser.call("/sign-up/email", { name: "Owner", email: EMAIL, password });
  assert.equal(signedUp.status, 200);
});
afterEach(() => store.close());

/** What the app shows now for the secret in the address it scanned, which is base32. */
async function codeOf(uri: string): Promise<string> {
  const letters = new URL(uri).searchParams.get("secret") ?? "";
  const bits = [...letters]
    .map((each) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(each).toString(2).padStart(5, "0"))
    .join("");
  const secret = (bits.match(/.{8}/g) ?? [])
    .map((byte) => String.fromCharCode(Number.parseInt(byte, 2)))
    .join("");
  return (await auth.api.generateTOTP({ body: { secret } })).code;
}

const otherCode = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, "0");

async function turnOn() {
  const started = await browser.call("/two-factor/enable", { password });
  assert.equal(started.status, 200);
  const setup = startedSchema.parse(started.json);
  const code = await codeOf(setup.totpURI);
  assert.equal((await browser.call("/two-factor/verify-totp", { code })).status, 200);
  return setup;
}

const signIn = (window: AuthWindow) => window.call("/sign-in/email", { email: EMAIL, password });
const signedIn = async (window: AuthWindow) =>
  sessionSchema.safeParse((await window.call("/get-session")).json).success;

test("once on, the password alone signs nobody in, and the app's code does", async () => {
  const { totpURI } = await turnOn();
  assert.equal(await signedIn(browser), true, "the browser that turned it on stays signed in");

  const other = new AuthWindow(auth);
  const asked = await signIn(other);
  assert.equal(asked.json.twoFactorRedirect, true);
  assert.equal(await signedIn(other), false);

  const code = await codeOf(totpURI);
  const wrong = await other.call("/two-factor/verify-totp", { code: otherCode(code) });
  assert.deepEqual([wrong.status, wrong.json.code], [401, "INVALID_CODE"]);
  const right = await other.call("/two-factor/verify-totp", { code, trustDevice: true });
  assert.equal(right.status, 200);
  assert.equal(await signedIn(other), true);

  await other.call("/sign-out", {});
  assert.equal((await signIn(other)).json.twoFactorRedirect, undefined, "it remembers this one");
});

test("a setup that was not finished asks for nothing at sign-in", async () => {
  await browser.call("/two-factor/enable", { password });
  const other = new AuthWindow(auth);
  await signIn(other);
  assert.equal(await signedIn(other), true);
});

test("a backup code signs in once", async () => {
  const { backupCodes } = await turnOn();
  const [code] = backupCodes;
  const first = new AuthWindow(auth);
  await signIn(first);
  assert.equal((await first.call("/two-factor/verify-backup-code", { code })).status, 200);
  assert.equal(await signedIn(first), true);

  const second = new AuthWindow(auth);
  await signIn(second);
  const used = await second.call("/two-factor/verify-backup-code", { code });
  assert.equal(used.json.code, "INVALID_BACKUP_CODE");
  assert.equal(await signedIn(second), false);
});

test("turning it off takes the password and a recent sign-in", async () => {
  await turnOn();
  const wrong = await browser.call("/two-factor/disable", { password: "not-the-password" });
  assert.equal(wrong.json.code, "INVALID_PASSWORD");

  await store.db.update(session).set({ createdAt: new Date(Date.now() - 2 * 86_400_000) });
  for (const path of ["disable", "generate-backup-codes", "enable"]) {
    const old = await browser.call(`/two-factor/${path}`, { password });
    assert.deepEqual([old.status, old.json.code], [403, "SESSION_NOT_FRESH"], path);
  }

  await store.db.update(session).set({ createdAt: new Date() });
  assert.equal((await browser.call("/two-factor/disable", { password })).status, 200);
  const other = new AuthWindow(auth);
  await signIn(other);
  assert.equal(await signedIn(other), true);
});

test("codes by email or SMS and the secret of a finished setup are not served", async () => {
  for (const path of ["send-otp", "verify-otp", "get-totp-uri"])
    assert.equal(
      (
        await auth.handler(
          new Request(`${env.BETTER_AUTH_URL}/api/auth/two-factor/${path}`, { method: "POST" }),
        )
      ).status,
      404,
    );
});
