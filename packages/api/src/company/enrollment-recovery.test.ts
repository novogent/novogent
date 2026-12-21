import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { test, type TestContext } from "node:test";

import { botBinding, hermesDirectory, hermesPeer } from "@novogent/db/schema/installations";
import { eq } from "drizzle-orm";

import { enrollmentFixture } from "./enrollment.fixtures";

const credential = () => randomBytes(32).toString("base64url");

async function paired(t: TestContext) {
  const fixture = await enrollmentFixture(t);
  const { db, authority, connect, issue, second, installations } = fixture;
  const { identity } = await second.discover();
  const profiles = [
    { name: "default", proof: "1:2:3" },
    { name: "ada", proof: "1:3:4" },
  ];
  second.discover = async () => ({
    identity,
    profiles: profiles.map(({ name, proof }) => ({
      profile: { name, is_default: name === "default" },
      previousNames: [],
      proof,
    })),
  });
  const old = { address: "Studio", credential: credential() };
  const predecessor = connect();
  const id = await authority.accept(predecessor, { ...old, grant: await issue() });
  await installations.attachRemote(predecessor, id, () => authority.admit(id, predecessor));
  assert.ok(await authority.admitted(id, predecessor));
  const history = () => db.select().from(botBinding).where(eq(botBinding.installationId, id));
  const original = await history();
  assert.equal(original.length, 2);
  for (const profile of profiles) profile.proof = "2:" + profile.proof.slice(2);
  const bindings = profiles.map(({ name, proof }) => {
    const row = original.find((entry) => entry.profile === name);
    assert.ok(row);
    return { botId: row.botId, profile: name, proof, previous: row.proof };
  });
  const replacement = { id, bindings };
  const fresh = { address: "New office", credential: credential() };
  return { ...fixture, original, history, old, id, predecessor, replacement, fresh };
}

test("a rotated recovery changes the address and binding intervals and waits for readmission", async (t) => {
  const {
    db,
    original,
    history,
    old,
    id,
    predecessor,
    replacement,
    fresh,
    issue,
    authority,
    connect,
    installations,
    machines,
    roster,
  } = await paired(t);
  const directory = () =>
    db.select().from(hermesDirectory).where(eq(hermesDirectory.installationId, id));
  assert.equal((await directory()).length, 1);
  const grant = await issue(id);
  assert.ok(predecessor.signal.aborted);
  const request = {
    ...fresh,
    grant,
    replacement: { id, bindings: [...replacement.bindings].reverse() },
  };
  const pairing = connect();
  assert.equal(await authority.accept(pairing, request), id);
  assert.equal(await authority.admitted(id, pairing), false);
  assert.equal((await machines())[1]?.address, fresh.address);
  assert.equal((await machines())[1]?.state, "pending");
  assert.equal((await roster()).length, 1);
  assert.equal((await directory()).length, 0);
  const [peer] = await db
    .select({ admittedAt: hermesPeer.admittedAt })
    .from(hermesPeer)
    .where(eq(hermesPeer.installationId, id));
  assert.equal(peer?.admittedAt, null);
  const rows = await history();
  assert.equal(rows.length, 4);
  for (const entry of original) {
    const before = rows.find((row) => row.id === entry.id);
    const after = rows.find((row) => row.botId === entry.botId && !row.retiredAt);
    assert.ok(before?.retiredAt && after);
    assert.equal(before.proof, entry.proof);
    assert.equal(before.retiredAt.getTime(), after.boundAt.getTime());
    assert.notEqual(after.id, before.id);
    assert.equal(after.profile, entry.profile);
    assert.equal(after.main, false);
    assert.equal(
      after.proof,
      replacement.bindings.find((item) => item.botId === entry.botId)?.proof,
    );
  }
  pairing.close();
  await assert.rejects(authority.accept(connect(), request));
  await assert.rejects(authority.accept(connect(), old));
  await assert.rejects(authority.accept(connect(), { ...fresh, replacement }));
  const [a, b] = replacement.bindings;
  assert.ok(a && b);
  for (const bindings of [
    [a, { ...b, previous: "9:9:9" }],
    [a, { ...b, previous: b.proof, proof: "3:3:4" }],
  ]) {
    await assert.rejects(
      authority.accept(connect(), {
        ...fresh,
        credential: credential(),
        replacement: { id, bindings },
        grant: await issue(id),
      }),
    );
  }
  const retry = connect();
  const next = { ...fresh, credential: credential() };
  const retryRequest = { ...next, replacement, grant: await issue(id) };
  assert.equal(await authority.accept(retry, retryRequest), id);
  assert.equal(await authority.admitted(id, retry), false);
  assert.deepEqual(await history(), rows);
  retry.close();
  await assert.rejects(authority.accept(connect(), retryRequest));
  await assert.rejects(authority.accept(connect(), fresh));
  const resumed = connect();
  assert.equal(await authority.accept(resumed, next), id);
  assert.equal(await authority.admitted(id, resumed), false);
  await installations.attachRemote(resumed, id, () => authority.admit(id, resumed));
  assert.ok(await authority.admitted(id, resumed));
  const bots = await roster();
  assert.equal(bots.length, 3);
  for (const row of original)
    assert.ok(bots.some((bot) => bot.id === row.botId && bot.profileName === row.profile));
  assert.equal((await history()).length, 4);
});

test("incomplete, stale, swapped and duplicate proofs leave every interval unchanged", async (t) => {
  const { original, history, id, replacement, fresh, authority, connect, issue } = await paired(t);
  const [a, b] = replacement.bindings;
  assert.ok(a && b);
  for (const bindings of [
    [a],
    [a, b, b],
    [a, { ...b, previous: "9:9:9" }],
    [a, { ...b, proof: a.proof }],
    [a, { ...b, proof: b.previous }],
    [a, { ...b, proof: "invalid" }],
    [a, { ...b, botId: a.botId }],
    [
      { ...a, profile: b.profile },
      { ...b, profile: a.profile },
    ],
    [
      { ...a, botId: b.botId },
      { ...b, botId: a.botId },
    ],
  ]) {
    const grant = await issue(id);
    await assert.rejects(
      authority.accept(connect(), { ...fresh, grant, replacement: { id, bindings } }),
    );
    assert.deepEqual(await history(), original);
  }
});

test("only the owner's current rotation of this company and installation can replace a machine", async (t) => {
  const {
    original,
    history,
    id,
    old,
    replacement,
    fresh,
    authority,
    connect,
    issue,
    owner,
    second,
  } = await paired(t);
  let probes = 0;
  const discover = second.discover;
  second.discover = async () => {
    probes++;
    return discover();
  };
  await assert.rejects(authority.accept(connect(), { ...old, replacement }));
  await assert.rejects(
    authority.accept(connect(), { ...fresh, replacement, grant: await issue() }),
  );
  await assert.rejects(
    authority.accept(connect(), { ...old, replacement, grant: await issue(id) }),
  );
  await assert.rejects(
    authority.accept(connect(), {
      ...fresh,
      replacement: { ...replacement, id: randomUUID() },
      grant: await issue(id),
    }),
  );
  await assert.rejects(
    authority.accept(connect(undefined, randomUUID()), {
      ...fresh,
      replacement,
      grant: await issue(id),
    }),
  );
  await assert.rejects(
    authority.accept(connect("c".repeat(32)), { ...fresh, replacement, grant: await issue(id) }),
  );
  assert.equal(probes, 0);
  assert.deepEqual(await history(), original);
  const grant = await issue(id);
  await authority.manage(owner, { id, action: "revoke" });
  await assert.rejects(authority.accept(connect(), { ...fresh, replacement, grant }));
  await assert.rejects(
    authority.accept(connect(), { ...fresh, replacement, grant: await issue() }),
  );
  const rows = await history();
  assert.equal(rows.length, 2);
  assert.ok(rows.every((row) => row.retiredAt));
});
