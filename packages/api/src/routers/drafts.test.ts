import { botIdOf } from "../company/identity";
import { HermesHub } from "@novogent/hermes";
import { bindTestProfiles } from "../company/identity.fixtures";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, test } from "node:test";

import { createAuth, type Session } from "@novogent/auth";
import { user } from "@novogent/db/schema/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { call, ORPCError } from "@orpc/server";

import type { Context } from "../context";
import { appRouter } from "./index";

// An unsent message belongs to the person who wrote it, on whichever device they sign in.

const env = {
  NODE_ENV: "test",
  BETTER_AUTH_URL: "http://localhost:5731",
  BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
  CORS_ORIGIN: "http://localhost:5732",
} as const;

let store: TestDatabase;
let ada: string;
beforeEach(async () => {
  store = createTestDatabase();
  const hub = new HermesHub({ install: { home: "unused", agentDir: "unused", bin: "unused" } });
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  ada = botIdOf(hub, "ada");
});
afterEach(() => store.close());

function context(session: Session | null): Context {
  return {
    session,
    db: store.db,
    trustedOrigins: [],
    hermes: () => Promise.reject(new Error("Drafts never reach Hermes")),
  };
}

async function signedIn(): Promise<Session> {
  const auth = createAuth(env, store.db);
  const email = `owner-${randomBytes(6).toString("hex")}@example.test`;
  const password = randomBytes(18).toString("base64url");
  await auth.api.signUpEmail({ body: { name: "Owner", email, password } });
  const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
  const cookie = response.headers
    .getSetCookie()
    .map((header) => header.split(";")[0])
    .join("; ");
  const session = await auth.api.getSession({ headers: new Headers({ cookie }) });
  assert.ok(session);
  return session;
}

test("a person's draft is theirs alone, each save has a later version, and an empty one is gone", async () => {
  const { drafts } = appRouter;
  const session = await signedIn();
  const mine = { context: context(session) };
  const other = { ...session.user, id: "other", email: "other@example.test" };
  await store.db.insert(user).values({ id: other.id, name: other.name, email: other.email });
  const theirs = { context: context({ ...session, user: other }) };
  const first = await call(drafts.save, { chat: ada, text: "Half a", quotes: [] }, mine);
  const page = {
    id: "m",
    text: "offer.pdf",
    note: "",
    from: null,
    mark: {
      file: { kind: "folder" as const, path: `bots/${ada}/offer.pdf` },
      name: "offer.pdf",
      version: { at: 1_700_000_000_000, size: 10 },
      place: { kind: "page" as const, page: 2, pages: 3, around: null },
    },
  };
  const quotes = [{ id: "q", text: "Ship it", note: "When?", from: { id: "r1", nth: 0 } }, page];
  const second = await call(drafts.save, { chat: ada, text: "Half a thought", quotes }, mine);
  const outside = {
    ...page,
    mark: { ...page.mark, file: { kind: "folder" as const, path: "../secret" } },
  };
  await assert.rejects(
    call(drafts.save, { chat: ada, text: "", quotes: [outside] }, mine),
    (error) => error instanceof ORPCError && error.code === "BAD_REQUEST",
  );
  assert.ok(first.version && second.version && second.version > first.version);
  assert.deepEqual(await call(drafts.get, { chat: ada }, mine), {
    text: "Half a thought",
    quotes,
    version: second.version,
  });
  assert.equal(await call(drafts.get, { chat: ada }, theirs), null);
  assert.deepEqual(await call(drafts.save, { chat: ada, text: " ", quotes: [] }, mine), {
    version: null,
  });
  assert.equal(await call(drafts.get, { chat: ada }, mine), null);
  await assert.rejects(
    call(drafts.get, { chat: ada }, { context: context(null) }),
    (error) => error instanceof ORPCError && error.code === "UNAUTHORIZED",
  );
});
