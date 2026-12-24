import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, test } from "node:test";

import { createAuth, type Session } from "@novogent/auth";
import { claimAsOwner, NO_RIGHTS, readAccess } from "@novogent/auth/bot-access";
import { NO_PERMISSIONS, type Permission } from "@novogent/auth/people";
import { session as sessions, user } from "@novogent/db/schema/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";

import { testGrant, testPerson } from "../access/access.fixtures";
import { containedPlace } from "../company/command-place";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import type { Context } from "../context";
import { appRouter } from "./index";

let store: TestDatabase;
let hub: HermesHub;
let ada: string;
let bora: string;
let owner: Session;
let mert: Session;

beforeEach(async () => {
  store = createTestDatabase();
  hub = new HermesHub({ install: { home: "/unused", agentDir: "unused", bin: "unused" } });
  hub.api.request = async () => {
    throw new Error("no Hermes in this test");
  };
  await bindTestProfiles(store.db, hub, ["default", "ada", "bora"]);
  [ada, bora] = [botIdOf(hub, "ada"), botIdOf(hub, "bora")];
  owner = await testPerson(store.db, "owner", { owner: true });
  mert = await testPerson(store.db, "mert");
});
afterEach(() => {
  hub.close();
  store.close();
});

const as = (session: Session): { context: Context } => ({
  context: { session, db: store.db, trustedOrigins: [], hermes: async () => hub },
});
const code = async (run: Promise<unknown>) => {
  try {
    await run;
    return "allowed";
  } catch (error) {
    return error instanceof ORPCError ? String(error.code) : "allowed";
  }
};
const permit = (...given: Permission[]) =>
  call(
    appRouter.people.setPermissions,
    {
      userId: "mert",
      permissions: { ...NO_PERMISSIONS, ...Object.fromEntries(given.map((each) => [each, true])) },
      expected: NO_PERMISSIONS,
    },
    as(owner),
  );
const setOpen = (userId: string, open: boolean, who = owner) =>
  call(appRouter.people.setOpen, { userId, open }, as(who));

test("each permission opens its own actions and nothing of the others, and an undo closes them", async () => {
  const actions: Record<Permission, () => Promise<unknown>> = {
    makeBots: () => call(appRouter.botAdmin.createByChat, {} as never, as(mert)),
    files: () => call(appRouter.files.list, { path: "" } as never, as(mert)),
    budget: () => call(appRouter.budget.resume, { botId: ada } as never, as(mert)),
    invite: () => call(appRouter.invitations.list, undefined, as(mert)),
  };
  const names = Object.keys(actions) as Permission[];
  await testGrant(store.db, "mert", ada, "message");
  for (const given of names) {
    await permit(given);
    for (const name of names)
      assert.equal(
        (await code(actions[name]())) === "FORBIDDEN",
        name !== given,
        `${given} ${name}`,
      );
    const [latest] = (await call(appRouter.company.audit, {}, as(owner))).entries;
    assert.ok(latest?.subject === "permissions");
    assert.equal(
      await code(call(appRouter.company.undo, { id: latest.id }, as(mert))),
      "FORBIDDEN",
    );
    await call(appRouter.company.undo, { id: latest.id }, as(owner));
    assert.equal(await code(actions[given]()), "FORBIDDEN");
  }
  assert.equal(
    await code(
      call(
        appRouter.people.setPermissions,
        {
          userId: "mert",
          permissions: NO_PERMISSIONS,
          expected: { ...NO_PERMISSIONS, files: true },
        },
        as(owner),
      ),
    ),
    "CONFLICT",
  );
});

test("whoever may invite gives no more than they have, and sees and ends only their own links", async () => {
  await permit("invite");
  await testGrant(store.db, "mert", ada, "message", "assign");
  const invite = (who: Session, botId: string, ...rights: ("message" | "assign" | "manage")[]) =>
    call(
      appRouter.invitations.create,
      {
        bots: [
          { botId, rights: { ...NO_RIGHTS, ...Object.fromEntries(rights.map((r) => [r, true])) } },
        ],
      },
      as(who),
    );
  const own = await invite(mert, ada, "message");
  assert.notEqual(await code(invite(mert, ada, "message", "manage")), "allowed");
  assert.notEqual(await code(invite(mert, bora, "message")), "allowed");
  const theirs = await invite(owner, bora, "manage");
  const seen = await call(appRouter.invitations.list, undefined, as(mert));
  assert.deepEqual(
    seen.map(({ id }) => id),
    [own.invitation.id],
  );
  assert.equal(
    await code(call(appRouter.invitations.revoke, { id: theirs.invitation.id }, as(mert))),
    "NOT_FOUND",
  );
});

test("a closed account answers no call and keeps its Bots for the day it is opened again", async () => {
  await testGrant(store.db, "mert", ada, "message");
  await store.db.insert(sessions).values({ ...mert.session, id: "s", token: "t" });
  const status = () => code(call(appRouter.cards.list, undefined, as(mert)));
  assert.equal(await status(), "allowed");
  const people = await setOpen("mert", false);
  assert.ok(people.find(({ id }) => id === "mert")?.closedAt);
  assert.equal(await status(), "UNAUTHORIZED");
  assert.deepEqual(await store.db.select().from(sessions).where(eq(sessions.userId, "mert")), []);
  assert.equal(await code(setOpen("mert", false)), "UNCHANGED");
  await setOpen("mert", true);
  assert.equal(await status(), "allowed");
  assert.equal((await readAccess(store.db, "mert")).get(ada)?.message, true);
});

test("nobody closes their own account, and a closed owner is no owner", async () => {
  assert.equal(await code(setOpen("owner", false)), "OWN_ACCOUNT");
  assert.equal(await code(setOpen("owner", false, mert)), "FORBIDDEN");
  const second = await testPerson(store.db, "second", { owner: true });
  await setOpen("owner", false, second);
  // The one left is the last, though a closed account still carries the role.
  assert.equal(
    await code(call(appRouter.transfer.setOwner, { userId: "second", owner: false }, as(second))),
    "LAST_OWNER",
  );
  await claimAsOwner(store.db, "owner", ada);
  assert.equal((await readAccess(store.db, "owner")).get(ada)?.message, false);
});

test("a closed account signs in with nothing", async () => {
  const env = {
    NODE_ENV: "test",
    BETTER_AUTH_URL: "http://localhost:5731",
    BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
    CORS_ORIGIN: "http://localhost:5732",
  } as const;
  const fresh = createTestDatabase();
  try {
    const auth = createAuth(env, fresh.db);
    const email = "person@example.test";
    const password = randomBytes(18).toString("base64url");
    const post = (path: string, body: object) =>
      auth.handler(
        new Request(`${env.BETTER_AUTH_URL}/api/auth/${path}`, {
          method: "POST",
          headers: { "content-type": "application/json", origin: env.CORS_ORIGIN },
          body: JSON.stringify(body),
        }),
      );
    assert.equal((await post("sign-up/email", { name: "Person", email, password })).status, 200);
    assert.equal((await post("sign-in/email", { email, password })).status, 200);
    await fresh.db.update(user).set({ closedAt: new Date() });
    const refused = await post("sign-in/email", { email, password });
    assert.equal(refused.status, 403);
    assert.equal(((await refused.json()) as { code?: string }).code, "ACCOUNT_CLOSED");
  } finally {
    fresh.close();
  }
});

test("a Bot a member makes gets a container, and is not made without one", async () => {
  const backends = (...ready: string[]) =>
    ["local", "docker", "modal"].map((name) => ({
      name,
      label: name,
      description: "",
      status: ready.includes(name) ? "ready" : "needs_setup",
      active: name === "local",
      detail: "",
    }));
  let list = backends("local", "docker");
  hub.api.request = async (_method, _path, { schema }) =>
    schema.parse({ active: "local", backends: list });
  const target = { kind: "local", hub, verify: async () => undefined } as const;
  assert.equal(await containedPlace(store, target), "docker");
  list = backends("local");
  assert.equal(await code(containedPlace(store, target)), "NO_CONTAINER");
});
