import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, test } from "node:test";

import { type Auth, createAuth, createSignIn } from "@novogent/auth";
import { addressProofText, endProofText, PHONE_CLIENT_ID } from "@novogent/auth/codes";
import { session, verification } from "@novogent/db/schema/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import z from "zod";

import { AuthWindow, env, ownerBrowser, sessionSchema } from "./auth-window.fixtures";

// A phone's two ways in through better-auth's own HTTP handler: the code a signed-in device shows,
// and the approval in the phone's browser that the desktop app uses too.

let store: TestDatabase;
let auth: Auth;

beforeEach(() => {
  store = createTestDatabase();
  auth = createAuth(env, store.db);
});
afterEach(() => store.close());

async function pairingCode(browser: AuthWindow): Promise<string> {
  const made = await browser.call("/phone/pairing-code", {});
  assert.equal(made.status, 200);
  return z.object({ code: z.string() }).parse(made.json).code;
}

const refuses = async (code: string) => {
  const phone = new AuthWindow(auth);
  const refused = await phone.call("/phone/pair", { code });
  assert.equal(refused.status, 400);
  assert.equal(refused.json.code, "PAIRING_CODE_INVALID");
  assert.equal(refused.setCookies.length, 0);
};

test("a scanned code signs the phone in once, with a session of its own", async () => {
  const browser = await ownerBrowser(auth);
  const code = await pairingCode(browser);
  const stored = JSON.stringify(await store.db.select().from(verification));
  assert.ok(!stored.includes(code), "the database holds no usable code");

  const phone = new AuthWindow(auth, "Novogent/0.0.0 (iPhone)");
  const paired = await phone.call("/phone/pair", { code });
  assert.equal(paired.status, 200);
  assert.deepEqual(paired.json, { signedIn: true }, "no token in the body");

  const mine = sessionSchema.parse((await phone.call("/get-session")).json);
  const theirs = sessionSchema.parse((await browser.call("/get-session")).json);
  assert.equal(mine.user.email, theirs.user.email);
  assert.notEqual(mine.session.id, theirs.session.id, "one more device, closable on its own");
  assert.equal(mine.session.userAgent, "Novogent/0.0.0 (iPhone)");
  await refuses(code);
});

test("a code that expired, or whose maker signed out since, signs nothing in", async () => {
  const browser = await ownerBrowser(auth);
  const expired = await pairingCode(browser);
  await store.db.update(verification).set({ expiresAt: new Date(Date.now() - 1000) });
  await refuses(expired);

  const orphan = await pairingCode(browser);
  assert.equal((await browser.call("/sign-out", {})).status, 200);
  await refuses(orphan);
  await refuses("A".repeat(43));
});

test("an installation no phone can reach makes no code", async () => {
  const local = createAuth(
    { ...env, NODE_ENV: "production", BETTER_AUTH_URL: env.CORS_ORIGIN },
    store.db,
  );
  const browser = await ownerBrowser(auth);
  const made = await browser.at(local).call("/phone/pairing-code", {});
  assert.deepEqual(made.json, { addresses: [], code: null, expiresAt: null });
});

test("only a recent sign-in makes a code", async () => {
  const stranger = await new AuthWindow(auth).call("/phone/pairing-code", {});
  assert.equal(stranger.status, 401);

  const browser = await ownerBrowser(auth);
  await store.db.update(session).set({ createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000) });
  const refused = await browser.call("/phone/pairing-code", {});
  assert.equal(refused.status, 403);
  assert.equal(refused.json.code, "SESSION_NOT_FRESH");
});

test("the phone may ask for a code to approve in its browser", async () => {
  const asked = await new AuthWindow(auth).call("/device/code", { client_id: PHONE_CLIENT_ID });
  assert.equal(asked.status, 200);
});

test("codes cannot be tried without limit", async () => {
  const live = createAuth({ ...env, NODE_ENV: "production" }, store.db);
  const phone = new AuthWindow(live);
  const answers: number[] = [];
  for (let attempt = 0; attempt < 11; attempt++)
    answers.push((await phone.call("/phone/pair", { code: "A".repeat(43) })).status);
  assert.deepEqual(
    answers.slice(0, 10),
    Array.from({ length: 10 }, () => 400),
  );
  assert.equal(answers[10], 429);
});

test("a home address proves itself only to a phone that asks it directly", async () => {
  const home = "http://192.168.1.5:5731";
  const live = createSignIn(
    { ...env, TRUSTED_ORIGINS: `${home},https://novogent.example.test` },
    store.db,
  );
  const owner = await ownerBrowser(auth);
  const [signedIn] = await store.db.select().from(session);
  assert.ok(signedIn);
  const nonce = "a-nonce-of-the-phone";
  const ask = (from: string, headers: Record<string, string> = {}) =>
    live.handler(
      new Request(`${home}/api/auth/phone/prove`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          host: "192.168.1.5:5731",
          "expo-origin": "novogent://",
          ...headers,
        },
        body: JSON.stringify({ session: signedIn.id, nonce, origin: home }),
      }),
      from,
    );
  const proven = await ask("192.168.1.40");
  assert.equal(proven.status, 200);
  assert.deepEqual(await proven.json(), {
    proof: createHmac("sha256", signedIn.token).update(addressProofText(home, nonce)).digest("hex"),
  });
  assert.equal((await ask("203.0.113.9")).status, 403, "passed on through an open port");
  assert.equal((await ask("192.168.1.40", { "cf-connecting-ip": "203.0.113.9" })).status, 403);

  // An outside address is proven to anybody, and only as this server's own.
  const outside = (origin: string) =>
    live.handler(
      new Request(`${origin}/api/auth/phone/prove`, {
        method: "POST",
        headers: { "content-type": "application/json", "expo-origin": "novogent://" },
        body: JSON.stringify({ session: signedIn.id, nonce, origin }),
      }),
      "203.0.113.9",
    );
  assert.deepEqual(await (await outside("https://novogent.example.test")).json(), {
    proof: createHmac("sha256", signedIn.token)
      .update(addressProofText("https://novogent.example.test", nonce))
      .digest("hex"),
  });
  assert.equal((await outside("https://elsewhere.example.test")).status, 403);

  // The phone keeps the key while it is signed in, and believes the end by it later.
  const { end } = z.object({ end: z.string() }).parse((await owner.call("/phone/addresses")).json);
  await store.db.delete(session);
  assert.deepEqual(await (await ask("192.168.1.40")).json(), {
    ended: createHmac("sha256", end).update(endProofText(home, nonce)).digest("hex"),
  });
  assert.equal((await ask("203.0.113.9")).status, 403);
});
