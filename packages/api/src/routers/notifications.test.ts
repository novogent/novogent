import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, test } from "node:test";

import { createAuth } from "@novogent/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { call, ORPCError } from "@orpc/server";

import type { Context } from "../context";
import { startNotifications } from "../push/notifier";
import { testBrowser } from "../push/testing";
import { appRouter } from "./index";

// Every notifications procedure acts on the signed-in person's own records, so a caller without
// a session is refused before the notifications are reached (none are started for that test).

let store: TestDatabase;
beforeEach(() => {
  store = createTestDatabase();
});
afterEach(() => store.close());

const botId = `b~${"a".repeat(32)}`;

const signedOut: () => Context = () => ({
  session: null,
  db: store.db,
  trustedOrigins: [],
  hermes: () => Promise.reject(new Error("Hermes must not be reached by a refused call")),
});

const unauthorized = (error: unknown) =>
  error instanceof ORPCError && error.code === "UNAUTHORIZED";

test("every notifications procedure refuses a caller without a session", async () => {
  const { notifications } = appRouter;
  const context = signedOut();
  const subscription = {
    endpoint: "https://fcm.googleapis.com/fcm/send/x",
    keys: {
      p256dh: Buffer.alloc(65, 4).toString("base64url"),
      auth: Buffer.alloc(16).toString("base64url"),
    },
  };
  await assert.rejects(call(notifications.overview, {}, { context }), unauthorized);
  await assert.rejects(
    call(notifications.register, { subscription, language: "en", label: "x" }, { context }),
    unauthorized,
  );
  await assert.rejects(
    call(notifications.remove, { device: "device-1234" }, { context }),
    unauthorized,
  );
  await assert.rejects(
    call(notifications.setDevice, { device: "device-1234", enabled: false }, { context }),
    unauthorized,
  );
  await assert.rejects(
    call(notifications.update, { hideContent: true }, { context }),
    unauthorized,
  );
  await assert.rejects(
    call(notifications.setBot, { botId, level: "off" }, { context }),
    unauthorized,
  );
  await assert.rejects(
    call(notifications.setRoutine, { botId, routineId: "daily", muted: true }, { context }),
    unauthorized,
  );
  await assert.rejects(
    call(notifications.setBotDefault, { level: "off" }, { context }),
    unauthorized,
  );
  await assert.rejects(
    call(
      notifications.presence,
      { tab: "tab-12345", seq: 1, active: true, here: true },
      { context },
    ),
    unauthorized,
  );
});

test("a browser's notifications end with its sign-in: closing that device forgets it, and no other", async () => {
  const auth = createAuth(
    {
      NODE_ENV: "test",
      BETTER_AUTH_URL: "http://localhost:5731",
      BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
      CORS_ORIGIN: "http://localhost:5732",
    },
    store.db,
  );
  const notifier = startNotifications({
    db: store.db,
    hermes: () => Promise.reject(new Error("The watcher is a stand-in here")),
    compose: (fact) => ({ title: fact.botName, body: fact.kind }),
    subject: "https://novogent.test",
    deliver: async () => ({ status: 201, gone: false }),
    watch: async () => ({ stop() {} }),
  });
  try {
    const email = "owner@example.test";
    const password = randomBytes(18).toString("base64url");
    await auth.api.signUpEmail({ body: { name: "Owner", email, password } });
    /** One browser signing in through better-auth, with the session the server would hand the router. */
    const browser = async (label: string) => {
      const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
      const cookie = response.headers
        .getSetCookie()
        .map((header) => header.split(";")[0])
        .join("; ");
      const headers = new Headers({ cookie, origin: "http://localhost:5732" });
      const session = await auth.api.getSession({ headers });
      assert.ok(session, `${label} is signed in`);
      const context: Context = { ...signedOut(), session };
      await call(
        appRouter.notifications.register,
        {
          subscription: testBrowser().subscription(
            `https://fcm.googleapis.com/fcm/send/${randomBytes(8).toString("hex")}`,
          ),
          language: "en",
          label,
        },
        { context },
      );
      return { headers, session, context };
    };
    const laptop = await browser("Firefox · Linux");
    const phone = await browser("Chrome · Android");
    const unknown = (error: unknown) => error instanceof ORPCError && error.code === "NOT_FOUND";
    const { notifications } = appRouter;
    await assert.rejects(
      call(notifications.setBot, { botId, level: "off" }, { context: laptop.context }),
      unknown,
    );
    await assert.rejects(
      call(
        notifications.setRoutine,
        { botId, routineId: "daily", muted: true },
        { context: laptop.context },
      ),
      unknown,
    );
    const labels = async () =>
      (await call(appRouter.notifications.overview, {}, { context: laptop.context })).devices.map(
        (device) => device.label,
      );
    assert.deepEqual(await labels(), ["Firefox · Linux", "Chrome · Android"]);

    await auth.api.revokeSession({
      headers: laptop.headers,
      body: { token: phone.session.session.token },
    });
    assert.deepEqual(await labels(), ["Firefox · Linux"], "the closed phone hears nothing more");
  } finally {
    notifier.stop();
  }
});
