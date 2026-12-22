import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, test } from "node:test";

import { createAuth, type Session } from "@novogent/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { call, ORPCError } from "@orpc/server";

import type { Context } from "../context";
import { DEFAULT_APPEARANCE } from "../schemas/appearance";
import { LOOSE_PLACE } from "../schemas/section-id";
import { appRouter } from "./index";
import { NOVOGENT_VERSION } from "../version";

// What is kept per person: "What's new" (a first read has no version, a marked version holds on
// every device) and the appearance; a caller without a session or a malformed value is refused.

const env = {
  NODE_ENV: "test",
  BETTER_AUTH_URL: "http://localhost:5731",
  BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
  CORS_ORIGIN: "http://localhost:5732",
} as const;

let store: TestDatabase;

beforeEach(() => {
  store = createTestDatabase();
});
afterEach(() => store.close());

function context(session: Session | null): Context {
  return {
    session,
    db: store.db,
    trustedOrigins: [],
    hermes: () => Promise.reject(new Error("Hermes must not be reached by a refused call")),
  };
}

/** The installation's first account, signed up through better-auth's handler, with its cookie. */
async function signUp() {
  const auth = createAuth(env, store.db);
  const response = await auth.handler(
    new Request(`${env.BETTER_AUTH_URL}/api/auth/sign-up/email`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: env.CORS_ORIGIN },
      body: JSON.stringify({
        name: "Test owner",
        email: `owner-${randomBytes(6).toString("hex")}@example.test`,
        password: randomBytes(18).toString("base64url"),
      }),
    }),
  );
  assert.equal(response.status, 200);
  const cookie = response.headers
    .getSetCookie()
    .map((header) => header.split(";")[0])
    .join("; ");
  const session = await auth.api.getSession({ headers: new Headers({ cookie }) });
  assert.ok(session);
  return { auth, cookie, session };
}

async function owner(): Promise<Session> {
  return (await signUp()).session;
}

const refused = (code: string) => (error: unknown) =>
  error instanceof ORPCError && error.code === code;

test("a person's read release notes are kept per person, and bad callers are refused", async () => {
  const signedIn = { context: context(await owner()) };
  assert.deepEqual(await call(appRouter.settings.whatsNew, undefined, signedIn), {
    current: NOVOGENT_VERSION,
    seen: null,
  });
  await call(appRouter.settings.markWhatsNew, { version: "0.0.0" }, signedIn);
  const marked = await call(
    appRouter.settings.markWhatsNew,
    { version: NOVOGENT_VERSION },
    signedIn,
  );
  assert.deepEqual(marked, { current: NOVOGENT_VERSION, seen: NOVOGENT_VERSION });

  await assert.rejects(
    call(appRouter.settings.markWhatsNew, { version: "latest" }, signedIn),
    refused("BAD_REQUEST"),
  );
  await assert.rejects(
    call(appRouter.settings.whatsNew, undefined, { context: context(null) }),
    refused("UNAUTHORIZED"),
  );
});

test("a person's appearance keeps each change beside the others, and bad callers are refused", async () => {
  const signedIn = { context: context(await owner()) };
  assert.deepEqual(
    await call(appRouter.settings.appearance, undefined, signedIn),
    DEFAULT_APPEARANCE,
  );
  await call(
    appRouter.settings.setAppearance,
    {
      theme: "dark",
      listWidth: 320,
      panelWidth: 900,
      speechLanguage: "de",
      timeZone: "Asia/Tokyo",
    },
    signedIn,
  );
  const after = await call(
    appRouter.settings.setAppearance,
    { sectionOrder: ["sec-b", LOOSE_PLACE, "sec-a"], foldedSections: [LOOSE_PLACE] },
    signedIn,
  );
  assert.deepEqual(after, {
    ...DEFAULT_APPEARANCE,
    theme: "dark",
    listWidth: 320,
    panelWidth: 900,
    speechLanguage: "de",
    timeZone: "Asia/Tokyo",
    sectionOrder: ["sec-b", LOOSE_PLACE, "sec-a"],
    foldedSections: [LOOSE_PLACE],
  });
  assert.deepEqual(await call(appRouter.settings.appearance, undefined, signedIn), after);

  await assert.rejects(
    call(appRouter.settings.setAppearance, { listWidth: 4000 }, signedIn),
    refused("BAD_REQUEST"),
  );
  await assert.rejects(
    call(appRouter.settings.setAppearance, { timeZone: "Mars/Olympus_Mons" }, signedIn),
    refused("BAD_REQUEST"),
  );
  await assert.rejects(
    call(appRouter.settings.setAppearance, { panelWidth: 100 }, signedIn),
    refused("BAD_REQUEST"),
  );
  await assert.rejects(
    call(appRouter.settings.setAppearance, { speechLanguage: "German" }, signedIn),
    refused("BAD_REQUEST"),
  );
  await assert.rejects(
    call(appRouter.settings.setAppearance, { theme: "dark" }, { context: context(null) }),
    refused("UNAUTHORIZED"),
  );
});

test("a person's picture changes through settings, checked, and never through the sign-in routes", async () => {
  const { auth, cookie, session } = await signUp();
  const signedIn = { context: context(session) };
  const picture =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
  const image = async () =>
    (await auth.api.getSession({ headers: new Headers({ cookie }) }))?.user.image ?? null;
  assert.deepEqual(await call(appRouter.settings.setPicture, { picture }, signedIn), { picture });
  assert.equal(await image(), picture);

  await assert.rejects(
    call(appRouter.settings.setPicture, { picture: "https://example.test/face.png" }, signedIn),
    refused("BAD_REQUEST"),
  );
  const response = await auth.handler(
    new Request(`${env.BETTER_AUTH_URL}/api/auth/update-user`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: env.CORS_ORIGIN, cookie },
      body: JSON.stringify({ image: "https://example.test/face.png" }),
    }),
  );
  assert.equal(response.status, 403);
  assert.equal(await image(), picture);
});
