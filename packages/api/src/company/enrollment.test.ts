import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { test, type TestContext } from "node:test";

import type { Session } from "@novogent/auth";
import { session, user } from "@novogent/db/schema/auth";
import { botBinding, hermesPeer, hermesTrustEvent } from "@novogent/db/schema/installations";
import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { createRouterClient } from "@orpc/server";
import { eq } from "drizzle-orm";

import { NOVOGENT_VERSION } from "../version";
import { bindTestProfiles } from "./identity.fixtures";
import { CompanyHermes, companyBots } from "./installations";
import { PeerHost, peerRouter, type PeerSession } from "./peer";
import { RemoteHome } from "./remote";

const secret = () => randomBytes(32).toString("base64url");
const identity = "b".repeat(32);

async function setup(t: TestContext) {
  const store = createTestDatabase();
  const { db } = store;
  const [person] = await db
    .insert(user)
    .values({
      id: randomUUID(),
      name: "Owner",
      email: randomUUID() + "@example.test",
      superadmin: true,
    })
    .returning();
  assert.ok(person);
  const [account] = await db
    .insert(session)
    .values({
      id: randomUUID(),
      token: secret(),
      userId: person.id,
      expiresAt: new Date(Date.now() + 3600_000),
      updatedAt: new Date(),
    })
    .returning();
  assert.ok(account);
  const owner: Session = { user: { ...person, superadmin: true }, session: account };
  const hub = () =>
    new HermesHub({
      install: { home: "unused", bin: "unused", agentDir: "unused", version: "1.0.7" },
    });
  const first = hub();
  const second = hub();
  await bindTestProfiles(db, first, ["default"]);
  const installations = new CompanyHermes(db, async () => first);
  await installations.resolve();
  t.after(async () => {
    await installations.close();
    await second.close();
    store.close();
  });
  const authority = installations.enrollment;
  const machines = () => authority.list(owner);
  const primary = (await machines())[0];
  assert.ok(primary);
  const company = primary.id;
  const issue = async (id?: string) => {
    const { code } = await authority.issue(owner, id ? { id } : { label: "Studio" });
    const [root, grant] = code.split(".");
    assert.equal(root, company);
    assert.ok(grant);
    return grant;
  };
  let contacts = 0;
  second.discover = async () => {
    contacts++;
    return {
      identity,
      profiles: [
        { profile: { name: "default", is_default: true }, previousNames: [], proof: "1:2:3" },
      ],
    };
  };
  const connect = (installation = identity, root = company) => {
    const link: PeerSession = {
      company: root,
      installation,
      connection: randomUUID(),
      version: NOVOGENT_VERSION,
      hermes: "1.0.7",
    };
    const lifetime = new AbortController();
    const client = createRouterClient(peerRouter, {
      context: { session: link, host: new PeerHost(second, link), lifetime: lifetime.signal },
    });
    return new RemoteHome(link, client, () => lifetime.abort());
  };
  const roster = () => companyBots({ db, installations, hermes: installations.resolve });
  return {
    db,
    owner,
    authority,
    connect,
    issue,
    machines,
    roster,
    primary,
    second,
    contacts: () => contacts,
  };
}

test("single-use trust, a changed address and rotation never give a pending peer work", async (t) => {
  const { db, owner, authority, connect, issue, machines, roster, primary } = await setup(t);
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

test("foreign, expired and signed-out grants fail before reading any home data", async (t) => {
  const { db, owner, authority, connect, issue, contacts } = await setup(t);
  const proof = { credential: secret(), address: "Office", grant: await issue() };
  await assert.rejects(authority.accept(connect(identity, randomUUID()), proof));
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
  const { owner, authority, connect, issue, second, machines } = await setup(t);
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
