import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, test } from "node:test";

import { createAuth, type AuthConfig } from "@novogent/auth";
import { DESKTOP_CLIENT_ID } from "@novogent/auth/codes";
import { deviceCode, session } from "@novogent/db/schema/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import z from "zod";

// Desktop sign-in through better-auth's own HTTP handler: the desktop window asks for a code, the
// person's browser approves it, and the desktop's next poll signs it in with a session of its own.

const env: AuthConfig = {
  NODE_ENV: "test",
  BETTER_AUTH_URL: "http://localhost:5731",
  BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
  CORS_ORIGIN: "http://localhost:5732",
};
const DESKTOP_AGENT =
  "Mozilla/5.0 (X11; Linux x86_64) Novogent/0.0.0 Chrome/140.0.0.0 Electron/45.0.0";
const GRANT = "urn:ietf:params:oauth:grant-type:device_code";

let store: TestDatabase;
let auth: ReturnType<typeof createAuth>;

beforeEach(() => {
  store = createTestDatabase();
  auth = createAuth(env, store.db);
});
afterEach(() => store.close());

const answerSchema = z.record(z.string(), z.unknown());
const codeSchema = z.object({
  device_code: z.string(),
  user_code: z.string(),
  verification_uri_complete: z.string(),
  interval: z.number(),
});
const sessionSchema = z.object({
  session: z.object({ id: z.string(), userAgent: z.string().nullable() }),
  user: z.object({ email: z.string() }),
});

/** A window with its own cookies: the person's browser or the desktop app. */
class Window {
  private readonly cookies = new Map<string, string>();
  constructor(private readonly userAgent?: string) {}

  async call(path: string, body?: unknown) {
    const response = await auth.handler(
      new Request(`${env.BETTER_AUTH_URL}/api/auth${path}`, {
        method: body === undefined ? "GET" : "POST",
        headers: {
          origin: env.CORS_ORIGIN,
          ...(this.userAgent ? { "user-agent": this.userAgent } : {}),
          ...(body === undefined ? {} : { "content-type": "application/json" }),
          ...(this.cookies.size > 0
            ? { cookie: [...this.cookies].map(([name, value]) => `${name}=${value}`).join("; ") }
            : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
    const setCookies = response.headers.getSetCookie();
    for (const header of setCookies) {
      const [pair = ""] = header.split(";");
      const at = pair.indexOf("=");
      this.cookies.set(pair.slice(0, at), pair.slice(at + 1));
    }
    const text = await response.text();
    // better-auth answers `null` for a window without a session.
    const json = answerSchema.nullable().parse(text ? JSON.parse(text) : {}) ?? {};
    return { status: response.status, json, setCookies };
  }
}

async function ownerBrowser(): Promise<Window> {
  const browser = new Window();
  const signedUp = await browser.call("/sign-up/email", {
    name: "Owner",
    email: "owner@example.test",
    password: randomBytes(18).toString("base64url"),
  });
  assert.equal(signedUp.status, 200);
  return browser;
}

async function askForCode(desktop: Window) {
  const asked = await desktop.call("/device/code", { client_id: DESKTOP_CLIENT_ID });
  assert.equal(asked.status, 200);
  return codeSchema.parse(asked.json);
}

const poll = (desktop: Window, deviceCode: string) =>
  desktop.call("/device/token", {
    grant_type: GRANT,
    device_code: deviceCode,
    client_id: DESKTOP_CLIENT_ID,
  });

test("the browser approves the desktop's code, and the desktop signs in with a session of its own", async () => {
  const browser = await ownerBrowser();
  const desktop = new Window(DESKTOP_AGENT);
  const code = await askForCode(desktop);
  assert.equal(
    code.verification_uri_complete,
    `${env.CORS_ORIGIN}/device?user_code=${code.user_code}`,
    "the approval page is on the web address, not the server's",
  );

  const seen = await browser.call(`/device?user_code=${code.user_code}`);
  assert.equal(seen.json.status, "pending");
  assert.equal(seen.json.client_id, DESKTOP_CLIENT_ID);
  assert.equal((await browser.call("/device/approve", { userCode: code.user_code })).status, 200);

  const signedIn = await poll(desktop, code.device_code);
  assert.equal(signedIn.status, 200);
  assert.deepEqual(signedIn.json, { signedIn: true }, "no token in the body");
  assert.ok(
    signedIn.setCookies.some((header) => /session_token=/.test(header) && /HttpOnly/i.test(header)),
    "the session arrives as an httpOnly cookie",
  );

  const mine = sessionSchema.parse((await desktop.call("/get-session")).json);
  const theirs = sessionSchema.parse((await browser.call("/get-session")).json);
  assert.equal(mine.user.email, "owner@example.test");
  assert.notEqual(mine.session.id, theirs.session.id, "one more device, closable on its own");
  assert.equal(mine.session.userAgent, DESKTOP_AGENT);

  const again = await poll(desktop, code.device_code);
  assert.notEqual(again.status, 200, "a code signs in once");
});

test("a code the person denies, or one nobody approved yet, signs nothing in", async () => {
  const browser = await ownerBrowser();
  const desktop = new Window(DESKTOP_AGENT);

  const waiting = await askForCode(desktop);
  const pending = await poll(desktop, waiting.device_code);
  assert.equal(pending.status, 400);
  assert.equal(pending.json.error, "authorization_pending");
  assert.equal(pending.setCookies.length, 0);

  const denied = await askForCode(desktop);
  await browser.call(`/device?user_code=${denied.user_code}`);
  assert.equal((await browser.call("/device/deny", { userCode: denied.user_code })).status, 200);
  const refused = await poll(desktop, denied.device_code);
  assert.equal(refused.json.error, "access_denied");
  assert.equal((await desktop.call("/get-session")).json.session, undefined);
});

test("only the desktop app may ask, and only a signed-in person may approve", async () => {
  const stranger = await new Window().call("/device/code", { client_id: "some-other-app" });
  assert.equal(stranger.status, 400);
  assert.equal(stranger.json.error, "invalid_client");

  const desktop = new Window(DESKTOP_AGENT);
  const code = await askForCode(desktop);
  const anonymous = await new Window().call("/device/approve", { userCode: code.user_code });
  assert.equal(anonymous.status, 401);
});

test("a sign-in that is not recent approves no desktop, which would get a recent one", async () => {
  const browser = await ownerBrowser();
  const desktop = new Window(DESKTOP_AGENT);
  const code = await askForCode(desktop);
  await browser.call(`/device?user_code=${code.user_code}`);
  await store.db.update(session).set({ createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000) });
  const refused = await browser.call("/device/approve", { userCode: code.user_code });
  assert.equal(refused.status, 403);
  assert.equal(refused.json.code, "SESSION_NOT_FRESH");
  assert.equal((await poll(desktop, code.device_code)).json.error, "authorization_pending");
});

test("a code request stores nothing its caller wrote, and clears codes long expired", async () => {
  const desktop = new Window(DESKTOP_AGENT);
  await askForCode(desktop);
  await store.db.update(deviceCode).set({ expiresAt: new Date(Date.now() - 2 * 60 * 60 * 1000) });
  const padded = { client_id: DESKTOP_CLIENT_ID, scope: "x".repeat(1000) };
  assert.equal((await desktop.call("/device/code", padded)).status, 400);
  await askForCode(desktop);
  assert.equal((await store.db.select().from(deviceCode)).length, 1);
});
