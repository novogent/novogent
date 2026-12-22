import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, test } from "node:test";

import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";

import { createSignIn, type AuthConfig, type SignIn } from "@novogent/auth";

// A server reached at localhost and at a local network address over plain http, as the installer's
// network access sets it up: the session cookie must stick at both.

const LAN = "192.168.1.20:5831";
const env: AuthConfig = {
  NODE_ENV: "production",
  BETTER_AUTH_URL: "http://localhost:5831",
  BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
  CORS_ORIGIN: "http://localhost:5831",
  TRUSTED_ORIGINS: `http://localhost:5831,http://${LAN}`,
};

let store: TestDatabase;
let signIn: SignIn;

beforeEach(() => {
  store = createTestDatabase();
  signIn = createSignIn(env, store.db);
});
afterEach(() => store.close());

async function signUp(host: string): Promise<string[]> {
  const response = await signIn.handler(
    new Request(`http://${host}/api/auth/sign-up/email`, {
      method: "POST",
      headers: { "content-type": "application/json", host, origin: `http://${host}` },
      body: JSON.stringify({
        name: "Owner",
        email: `owner-${randomBytes(4).toString("hex")}@example.test`,
        password: randomBytes(18).toString("base64url"),
      }),
    }),
    "192.168.1.30",
  );
  assert.equal(response.status, 200, await response.clone().text());
  return response.headers.getSetCookie();
}

const sessionCookie = (cookies: string[]) => {
  const cookie = cookies.find((line) => /session_token=/.test(line));
  assert.ok(cookie, cookies.join("\n"));
  return cookie;
};

test("a local network address over http signs in with cookies its browser keeps", async () => {
  const cookie = sessionCookie(await signUp(LAN));
  assert.doesNotMatch(cookie, /;\s*Secure/i);
  assert.doesNotMatch(cookie, /^__Secure-/);
  assert.match(cookie, /SameSite=Lax/i);

  const pair = cookie.split(";")[0] ?? "";
  const session = await signIn.getSession(new Headers({ host: LAN, cookie: pair }));
  assert.ok(session?.user, "the plain cookie opens the session at that address");
});

test("localhost keeps Secure cookies", async () => {
  const cookie = sessionCookie(await signUp("localhost:5831"));
  assert.match(cookie, /;\s*Secure/i);
  assert.match(cookie, /SameSite=None/i);
});
