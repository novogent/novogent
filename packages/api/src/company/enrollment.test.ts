import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { test } from "node:test";

import { ALL_RIGHTS, readAccess } from "@novogent/auth/bot-access";
import { session } from "@novogent/db/schema/auth";
import { botBinding, hermesPeer, hermesTrustEvent } from "@novogent/db/schema/installations";
import { eq } from "drizzle-orm";

import { enrollmentFixture } from "./enrollment.fixtures";
import { directoryOf } from "./identity";

const secret = () => randomBytes(32).toString("base64url");

test("single-use trust, a changed address and rotation never give a pending peer work", async (t) => {
  const { db, owner, authority, connect, issue, machines, roster, primary } =
    await enrollmentFixture(t);
  const credential = secret();
  const proof = { credential, address: "Studio 1", grant: await issue() };
  const home = connect();
  const id = await authority.accept(home, proof);
  await assert.rejects(authority.accept(connect(), proof));
  await assert.rejects(authority.accept(connect(), { ...proof, grant: await issue() }));
  await assert.rejects(authority.manage(owner, { id: primary.id, action: "revoke" }));
  assert.equal((await machines())[1]?.state, "pending");
  assert.equal((await roster()).length, 1);
  assert.equal((await db.select().from(botBinding)).length, 1);
  await authority.manage(owner, { id, action: "rename", label: "Office" });
  assert.ok((await authority.manage(owner, { id, action: "test" })).ok);
  await authority.manage(owner, { id, action: "disconnect" });
  assert.ok(home.signal.aborted);
  const moved = { credential, address: "Studio 2" };
  await assert.rejects(authority.accept(connect(), moved));
  await authority.manage(owner, { id, action: "reconnect" });
  await assert.rejects(authority.accept(connect("c".repeat(32)), moved));
  const next = connect();
  assert.equal(await authority.accept(next, moved), id);
  const row = (await machines())[1];
  assert.equal(row?.label, "Office");
  assert.equal(row?.address, moved.address);
  const grant = await issue(id);
  assert.ok(next.signal.aborted);
  await assert.rejects(authority.accept(connect(), moved));
  const rotated = { address: moved.address, credential: secret() };
  const last = connect();
  assert.equal(await authority.accept(last, { ...rotated, grant }), id);
  last.close();
  await assert.rejects(authority.accept(connect(), moved));
  await authority.accept(connect(), rotated);
  const outstanding = await issue(id);
  await authority.manage(owner, { id, action: "revoke" });
  await assert.rejects(authority.accept(connect(), { ...rotated, grant: outstanding }));
  await assert.rejects(authority.accept(connect(), rotated));
  assert.equal((await machines()).length, 1);
  const [peer] = await db.select().from(hermesPeer);
  assert.equal(peer?.credentialDigest, null);
  const events = await db.select().from(hermesTrustEvent);
  assert.ok(events.some((e) => e.action === "revoke"));
  const rendered = JSON.stringify([row, events]);
  for (const value of [credential, proof.grant, grant, rotated.credential])
    assert.ok(!rendered.includes(value));
});

test("a sole owner has every right on a paired computer's Bots once it is admitted, not before", async (t) => {
  const { db, owner, authority, connect, issue, primary } = await enrollmentFixture(t);
  const home = connect();
  const proof = { credential: secret(), address: "Studio", grant: await issue() };
  const id = await authority.accept(home, proof);
  const [bound] = (await directoryOf(db).refresh(id, home, home.signal)).bots;
  assert.ok(bound && id !== primary.id);
  const rights = async () => (await readAccess(db, owner.user.id)).get(bound.botId);
  assert.equal(await rights(), undefined);
  await authority.admit(id, home);
  assert.deepEqual(await rights(), ALL_RIGHTS);
});

test("a revoked identity requires a new grant even when the previous code named no home", async (t) => {
  const { authority, owner, connect, issue } = await enrollmentFixture(t);
  const proof = { credential: secret(), address: "Office", grant: await issue() };
  const id = await authority.accept(connect(), proof);
  const unused = await issue();
  await authority.manage(owner, { id, action: "revoke" });
  await assert.rejects(authority.accept(connect(), { ...proof, grant: unused }));
  const fresh = await authority.accept(connect(), {
    ...proof,
    credential: secret(),
    grant: await issue(),
  });
  assert.notEqual(fresh, id);
});

test("foreign, expired and signed-out grants fail before reading any home data", async (t) => {
  const { db, owner, authority, connect, issue, contacts } = await enrollmentFixture(t);
  const proof = { credential: secret(), address: "Office", grant: await issue() };
  await assert.rejects(authority.accept(connect(undefined, randomUUID()), proof));
  const now = Date.now();
  const clock = t.mock.method(Date, "now", () => now + 301_000);
  await assert.rejects(authority.accept(connect(), proof));
  clock.mock.restore();
  proof.grant = await issue();
  await db.delete(session).where(eq(session.id, owner.session.id));
  await assert.rejects(authority.accept(connect(), proof));
  assert.equal(contacts(), 0);
  assert.equal((await db.select().from(hermesPeer)).length, 0);
});

test("a lost probe cannot enroll a home or return a result after revocation", async (t) => {
  const { owner, authority, connect, issue, second, machines } = await enrollmentFixture(t);
  const proof = { credential: secret(), address: "Studio", grant: await issue() };
  const lost = connect();
  lost.close();
  await assert.rejects(authority.accept(lost, proof));
  await assert.rejects(authority.accept(connect(), proof));
  assert.equal((await machines()).length, 1);
  const attached = connect();
  const id = await authority.accept(attached, { ...proof, grant: await issue() });
  const started = Promise.withResolvers<void>();
  const finish = Promise.withResolvers<void>();
  const discover = second.discover;
  second.discover = async () => {
    started.resolve();
    await finish.promise;
    return discover();
  };
  const testing = authority.manage(owner, { id, action: "test" });
  await started.promise;
  try {
    await authority.manage(owner, { id, action: "revoke" });
    assert.ok(attached.signal.aborted);
    assert.equal((await testing).ok, false);
  } finally {
    finish.resolve();
  }
});
