import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, test } from "node:test";

import { createAuth, type Session } from "@novogent/auth";
import { createInvitation } from "@novogent/auth/invitations";
import { ALL_PERMISSIONS, NO_PERMISSIONS } from "@novogent/auth/people";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { call, ORPCError } from "@orpc/server";

import type { Context } from "../context";
import { NOVOGENT_VERSION, OLDEST_APP } from "../version";
import { appRouter } from "./index";

// The access and invitation procedures with the context the server builds per request: the
// session better-auth reads from the cookie its own sign-up set, on a fresh database per test.

const env = {
  NODE_ENV: "test",
  BETTER_AUTH_URL: "http://localhost:5731",
  BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
  CORS_ORIGIN: "http://localhost:5732",
} as const;

let store: TestDatabase;
let auth: ReturnType<typeof createAuth>;

beforeEach(() => {
  store = createTestDatabase();
  auth = createAuth(env, store.db);
});
afterEach(() => store.close());

function context(session: Session | null): Context {
  return {
    session,
    db: store.db,
    trustedOrigins: [],
    hermes: () => Promise.reject(new Error("These procedures never reach Hermes.")),
  };
}

/** Signs a person up through better-auth's handler and returns the session its cookie opens. */
async function signUp(invitation?: string): Promise<Session> {
  const response = await auth.handler(
    new Request(`${env.BETTER_AUTH_URL}/api/auth/sign-up/email`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: env.CORS_ORIGIN },
      body: JSON.stringify({
        name: "Test person",
        email: `person-${randomBytes(6).toString("hex")}@example.test`,
        password: randomBytes(18).toString("base64url"),
        invitation,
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
  return session;
}

const refusedWith = (code: string) => (error: unknown) =>
  error instanceof ORPCError && error.code === code;

test("access.status offers the owner sign-up only until the first account exists", async () => {
  const versions = {
    version: NOVOGENT_VERSION,
    oldestApp: OLDEST_APP,
    permissions: NO_PERMISSIONS,
  };
  const withCode = { ...context(null), ownerCodeRequired: true };
  assert.deepEqual(await call(appRouter.access.status, undefined, { context: context(null) }), {
    signUp: "owner",
    ownerCode: false,
    superadmin: false,
    ...versions,
  });
  assert.deepEqual(await call(appRouter.access.status, undefined, { context: withCode }), {
    signUp: "owner",
    ownerCode: true,
    superadmin: false,
    ...versions,
  });
  const inContainer = { ...withCode, dataFolder: "lost" as const };
  const first = await call(appRouter.access.status, undefined, { context: inContainer });
  assert.equal(first.dataFolder, "lost");
  const owner = await signUp();
  const later = await call(appRouter.access.status, undefined, { context: inContainer });
  assert.equal(later.dataFolder, undefined, "only the first account's page is told");
  assert.deepEqual(await call(appRouter.access.status, undefined, { context: withCode }), {
    signUp: "invitation",
    ownerCode: false,
    superadmin: false,
    ...versions,
  });
  assert.deepEqual(await call(appRouter.access.status, undefined, { context: context(owner) }), {
    signUp: "invitation",
    ownerCode: false,
    superadmin: true,
    ...versions,
    permissions: ALL_PERMISSIONS,
  });
});

test("a signed-out caller cannot list, create or revoke invitations", async () => {
  await signUp();
  const signedOut = { context: context(null) };
  await assert.rejects(
    call(appRouter.invitations.list, undefined, signedOut),
    refusedWith("UNAUTHORIZED"),
  );
  await assert.rejects(
    call(appRouter.invitations.create, {}, signedOut),
    refusedWith("UNAUTHORIZED"),
  );
  await assert.rejects(
    call(appRouter.invitations.revoke, { id: "a".repeat(22) }, signedOut),
    refusedWith("UNAUTHORIZED"),
  );
});

test("a member cannot create, list or revoke invitations", async () => {
  const owner = await signUp();
  const { token, invitation } = await createInvitation(store.db, { createdBy: owner.user.id });
  const member = { context: context(await signUp(token)) };
  await assert.rejects(call(appRouter.invitations.create, {}, member), refusedWith("FORBIDDEN"));
  await assert.rejects(
    call(appRouter.invitations.list, undefined, member),
    refusedWith("FORBIDDEN"),
  );
  await assert.rejects(
    call(appRouter.invitations.revoke, { id: invitation.id }, member),
    refusedWith("FORBIDDEN"),
  );
  const status = await call(appRouter.access.status, undefined, member);
  assert.equal(status.superadmin, false);
});

test("the superadmin creates an invitation whose token is returned once and never listed", async () => {
  const owner = { context: context(await signUp()) };
  const created = await call(appRouter.invitations.create, { label: "  Ayşe  " }, owner);
  assert.equal(created.invitation.status, "pending");
  assert.equal(created.invitation.label, "Ayşe");
  const lifetime = created.invitation.expiresAt.getTime() - created.invitation.createdAt.getTime();
  assert.equal(lifetime, 48 * 60 * 60 * 1000);

  const listed = await call(appRouter.invitations.list, undefined, owner);
  assert.deepEqual(
    listed.map((each) => [each.id, each.status]),
    [[created.invitation.id, "pending"]],
  );
  const secret = created.token.split(".")[1] ?? "";
  assert.ok(secret.length > 0);
  assert.ok(!JSON.stringify(listed).includes(secret));
  assert.ok(!Object.keys(listed[0] ?? {}).some((key) => /token|secret|hash/i.test(key)));
});

test("the list shows who used an invitation", async () => {
  const owner = await signUp();
  const ownerCall = { context: context(owner) };
  const { token } = await call(appRouter.invitations.create, {}, ownerCall);
  const member = await signUp(token);
  const [used] = await call(appRouter.invitations.list, undefined, ownerCall);
  assert.equal(used?.status, "used");
  assert.deepEqual(used?.usedBy, { name: member.user.name, email: member.user.email });
});

test("check tells a link holder whether the invitation still works", async () => {
  const ownerSession = await signUp();
  const owner = { context: context(ownerSession) };
  const anyone = { context: context(null) };
  const pending = await call(appRouter.invitations.create, {}, owner);
  const checked = await call(appRouter.invitations.check, { token: pending.token }, anyone);
  assert.deepEqual(checked, { expiresAt: pending.invitation.expiresAt });

  await call(appRouter.invitations.revoke, { id: pending.invitation.id }, owner);
  await assert.rejects(
    call(appRouter.invitations.check, { token: pending.token }, anyone),
    refusedWith("INVITATION_REVOKED"),
  );

  const used = await call(appRouter.invitations.create, {}, owner);
  await signUp(used.token);
  await assert.rejects(
    call(appRouter.invitations.check, { token: used.token }, anyone),
    refusedWith("INVITATION_USED"),
  );

  const lastWeek = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const expired = await createInvitation(store.db, {
    createdBy: ownerSession.user.id,
    now: lastWeek,
  });
  await assert.rejects(
    call(appRouter.invitations.check, { token: expired.token }, anyone),
    refusedWith("INVITATION_EXPIRED"),
  );

  const [id] = pending.token.split(".");
  for (const token of [`${id}.${randomBytes(32).toString("base64url")}`, "nonsense"]) {
    await assert.rejects(
      call(appRouter.invitations.check, { token }, anyone),
      refusedWith("INVITATION_INVALID"),
    );
  }
});

test("revoke stops a pending invitation once and refuses an unknown id", async () => {
  const owner = { context: context(await signUp()) };
  const { invitation } = await call(appRouter.invitations.create, {}, owner);
  const revoked = await call(appRouter.invitations.revoke, { id: invitation.id }, owner);
  assert.equal(revoked.status, "revoked");
  assert.ok(revoked.revokedAt);
  await assert.rejects(
    call(appRouter.invitations.revoke, { id: invitation.id }, owner),
    refusedWith("INVITATION_NOT_PENDING"),
  );
  await assert.rejects(
    call(appRouter.invitations.revoke, { id: "b".repeat(22) }, owner),
    refusedWith("NOT_FOUND"),
  );
});
