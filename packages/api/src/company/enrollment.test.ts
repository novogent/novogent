import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { test, type TestContext } from "node:test";

import { ALL_RIGHTS, readAccess } from "@novogent/auth/bot-access";
import { session } from "@novogent/db/schema/auth";
import { decision } from "@novogent/db/schema/company";
import { botBinding, hermesPeer, hermesTrustEvent } from "@novogent/db/schema/installations";
import { sharedConversation, sharedConversationBot } from "@novogent/db/schema/shared";
import { eq } from "drizzle-orm";

import { enrollmentFixture } from "./enrollment.fixtures";
import { directoryOf } from "./identity";

const secret = () => randomBytes(32).toString("base64url");

test("single-use trust, a changed address and rotation never give a pending peer work", async (t) => {
  const { db, owner, authority, enter, connect, issue, machines, roster, primary } =
    await enrollmentFixture(t);
  const credential = secret();
  const proof = { credential, address: "Studio 1", grant: await issue() };
  const home = connect();
  const id = await enter(home, proof);
  await assert.rejects(enter(connect(), proof));
  await assert.rejects(enter(connect(), { ...proof, grant: await issue() }));
  await assert.rejects(authority.manage(owner, { id: primary.id, action: "revoke" }));
  assert.equal((await machines())[1]?.state, "pending");
  assert.equal((await roster()).length, 1);
  assert.equal((await db.select().from(botBinding)).length, 1);
  await authority.manage(owner, { id, action: "rename", label: "Office" });
  assert.ok((await authority.manage(owner, { id, action: "test" })).ok);
  await authority.manage(owner, { id, action: "disconnect" });
  assert.ok(home.signal.aborted);
  const moved = { credential, address: "Studio 2" };
  await assert.rejects(enter(connect(), moved));
  await authority.manage(owner, { id, action: "reconnect" });
  await assert.rejects(enter(connect("c".repeat(32)), moved));
  const next = connect();
  assert.equal(await enter(next, moved), id);
  const row = (await machines())[1];
  assert.equal(row?.label, "Office");
  assert.equal(row?.address, moved.address);
  const grant = await issue(id);
  assert.ok(next.signal.aborted);
  await assert.rejects(enter(connect(), moved));
  const rotated = { address: moved.address, credential: secret() };
  const last = connect();
  assert.equal(await enter(last, { ...rotated, grant }), id);
  last.close();
  await assert.rejects(enter(connect(), moved));
  await enter(connect(), rotated);
  const outstanding = await issue(id);
  await authority.manage(owner, { id, action: "revoke" });
  await assert.rejects(enter(connect(), { ...rotated, grant: outstanding }));
  await assert.rejects(enter(connect(), rotated));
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
  const { db, owner, authority, enter, connect, issue, primary } = await enrollmentFixture(t);
  const home = connect();
  const proof = { credential: secret(), address: "Studio", grant: await issue() };
  const id = await enter(home, proof);
  const [bound] = (await directoryOf(db).refresh(id, home, home.signal)).bots;
  assert.ok(bound && id !== primary.id);
  const rights = async () => (await readAccess(db, owner.user.id)).get(bound.botId);
  assert.equal(await rights(), undefined);
  await authority.admit(id, home);
  assert.deepEqual(await rights(), ALL_RIGHTS);
});

test("a revoked identity requires a new grant even when the previous code named no home", async (t) => {
  const { authority, owner, enter, connect, issue } = await enrollmentFixture(t);
  const proof = { credential: secret(), address: "Office", grant: await issue() };
  const id = await enter(connect(), proof);
  const unused = await issue();
  await authority.manage(owner, { id, action: "revoke" });
  await assert.rejects(enter(connect(), { ...proof, grant: unused }));
  const fresh = await enter(connect(), {
    ...proof,
    credential: secret(),
    grant: await issue(),
  });
  assert.notEqual(fresh, id);
});

async function admittedMachine(t: TestContext) {
  const fixture = await enrollmentFixture(t);
  const { authority, enter, connect, issue, installations, roster, primary } = fixture;
  const home = connect();
  const said = { credential: secret(), address: "Studio" };
  const id = await enter(home, { ...said, grant: await issue() });
  await installations.attachRemote(home, id, () => authority.admit(id, home));
  const [, bot] = await roster();
  assert.ok(bot && id !== primary.id);
  return { ...fixture, home, said, id, bot };
}

test("a machine's own open decision delays its removal and never its disconnection", async (t) => {
  const { db, owner, authority, enter, connect, issue, machines, home, said, id, bot } =
    await admittedMachine(t);
  await db.insert(decision).values({
    id: "open",
    kind: "escalation",
    actorKind: "bot",
    actorId: bot.id,
    botId: bot.id,
    status: "pending",
  });
  await assert.rejects(authority.manage(owner, { id, action: "revoke" }), { code: "CONFLICT" });
  assert.ok(home.signal.aborted);
  assert.equal((await machines())[1]?.state, "unpaired");
  await assert.rejects(enter(connect(), said));
  await assert.rejects(enter(connect(), { ...said, grant: await issue(id) }));

  await db.delete(decision);
  assert.ok((await authority.manage(owner, { id, action: "revoke" })).ok);
  assert.equal((await machines()).length, 1);
});

test("a machine leaves its groups: a pause stops their rounds, a removal deletes them", async (t) => {
  const { db, owner, authority, installations, id, bot, machines } = await admittedMachine(t);
  const seat = (peer: string, digit: string) => ({
    member_id: "b:" + digit.repeat(32),
    profile: "default",
    handle: "member-" + digit,
    target: {
      kind: "peer",
      profile: "default",
      peer_id: peer,
      installation_id: "install:" + "b".repeat(32),
      capability_digest: "2".repeat(64),
    },
  });
  const rooms = new Map(
    Object.entries({ "g-seated": seat(id, "1"), "g-other": seat(randomUUID(), "2") }).map(
      ([room_id, member]) => [
        room_id,
        {
          room_id,
          name: "Review",
          members: [member],
          created_at: 1,
          authority_gateway_id: "install:" + "a".repeat(32),
          authority_epoch: 1,
        },
      ],
    ),
  );
  await db.insert(sharedConversation).values({ id: "g-seated", kind: "group", createdBy: "u" });
  await db.insert(sharedConversationBot).values({ conversation: "g-seated", botId: bot.id });
  let reachable = true;
  const calls: string[] = [];
  const hub = await installations.resolve();
  hub.bot("default").call = async (method, params, schema) => {
    if (!reachable) throw new Error("Hermes is away");
    const id = String(params.room_id);
    if (method === "groups.list") return schema.parse({ rooms: [...rooms.values()] });
    if (method === "groups.state") return schema.parse({ room: rooms.get(id) });
    if (method === "groups.stop" || method === "groups.disband") calls.push(`${method} ${id}`);
    if (method === "groups.disband") {
      rooms.delete(id);
      const tombstone = { room_id: id, disbanded_at: 5, idempotent: false };
      return schema.parse({ tombstone });
    }
    return schema.parse({});
  };
  reachable = false;
  await assert.rejects(authority.manage(owner, { id, action: "disconnect" }), {
    code: "SERVICE_UNAVAILABLE",
  });
  assert.equal((await machines())[1]?.state, "paused", "cut off even while Hermes is away");
  reachable = true;
  await authority.manage(owner, { id, action: "disconnect" });
  assert.deepEqual(calls.splice(0), ["groups.stop g-seated"]);
  await authority.manage(owner, { id, action: "revoke" });
  assert.deepEqual(calls, ["groups.stop g-seated", "groups.disband g-seated"]);
  assert.equal((await db.select().from(sharedConversation)).length, 0);
  assert.equal((await machines()).length, 1);
});

test("foreign, expired and signed-out grants fail before reading any home data", async (t) => {
  const { db, owner, enter, connect, issue, contacts } = await enrollmentFixture(t);
  const proof = { credential: secret(), address: "Office", grant: await issue() };
  await assert.rejects(enter(connect(undefined, randomUUID()), proof));
  const now = Date.now();
  const clock = t.mock.method(Date, "now", () => now + 301_000);
  await assert.rejects(enter(connect(), proof));
  clock.mock.restore();
  proof.grant = await issue();
  await db.delete(session).where(eq(session.id, owner.session.id));
  await assert.rejects(enter(connect(), proof));
  assert.equal(contacts(), 0);
  assert.equal((await db.select().from(hermesPeer)).length, 0);
});

test("a lost probe cannot enroll a home or return a result after revocation", async (t) => {
  const { owner, authority, enter, connect, issue, second, machines } = await enrollmentFixture(t);
  const proof = { credential: secret(), address: "Studio", grant: await issue() };
  const lost = connect();
  lost.close();
  await assert.rejects(enter(lost, proof));
  await assert.rejects(enter(connect(), proof));
  assert.equal((await machines()).length, 1);
  const attached = connect();
  const id = await enter(attached, { ...proof, grant: await issue() });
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
