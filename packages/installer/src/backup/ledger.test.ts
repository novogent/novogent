import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { copyFileSync } from "node:fs";
import { backup, DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";

import { createTestDatabase } from "@novogent/db/testing";

import {
  checkLiveTrust,
  recoveryHomeSchema,
  recoveryLedger,
  resetRestoredTrust,
  type RecoveryHome,
} from "./ledger.ts";

const primary: RecoveryHome = {
  id: "20000000-0000-4000-8000-000000000001",
  identity: "a".repeat(32),
  primary: true,
  version: null,
  bindings: [
    { botId: `b~${"a".repeat(32)}`, profile: "ada", proof: "1:2:3" },
    { botId: `b~${"b".repeat(32)}`, profile: "default", proof: "1:4:5" },
  ],
};
const companion: RecoveryHome = {
  id: "10000000-0000-4000-8000-000000000001",
  identity: "b".repeat(32),
  primary: false,
  version: "0.23.6",
  bindings: [
    { botId: `b~${"c".repeat(32)}`, profile: "ada", proof: "1:2:3" },
    { botId: `b~${"d".repeat(32)}`, profile: "default", proof: "1:4:5" },
  ],
};

function snapshot(t: TestContext, homes: RecoveryHome[] = []) {
  const store = createTestDatabase();
  const source = store.url.slice("file:".length);
  const file = `${source}.snapshot`;
  copyFileSync(source, file);
  const db = new DatabaseSync(file);
  t.after(() => {
    db.close();
    store.close();
  });
  for (const home of homes) {
    db.prepare("INSERT INTO hermes_installation (id, identity, is_primary) VALUES (?, ?, ?)").run(
      home.id,
      home.identity,
      Number(home.primary),
    );
    if (home.version)
      db.prepare(`INSERT INTO hermes_peer
        (installation_id, label, address, version, credential_digest, admitted_at, last_seen_at)
        VALUES (?, 'Second', 'test', ?, hex(randomblob(32)), ?, 1)`).run(
        home.id,
        home.version,
        home.bindings.length ? 1 : null,
      );
    for (const { botId, profile, proof } of [...home.bindings].reverse())
      db.prepare(`INSERT INTO bot_binding
        (id, bot_id, installation_id, profile, proof, is_main) VALUES (?, ?, ?, ?, ?, ?)`).run(
        randomUUID(),
        botId,
        home.id,
        profile,
        proof,
        Number(home.primary && profile === "default"),
      );
  }
  return { file, db };
}

test("the ledger includes namesakes and unpaired homes, including a peer awaiting its first roster", (t) => {
  const pending = { ...companion, id: randomUUID(), identity: "c".repeat(32), bindings: [] };
  const { db, file } = snapshot(t, [primary, companion, pending]);
  db.prepare("DELETE FROM hermes_peer WHERE installation_id = ?").run(companion.id);
  db.exec("UPDATE hermes_peer SET credential_digest = NULL, paused = 1");
  assert.deepEqual(
    recoveryLedger(file),
    [{ ...companion, version: null }, primary, pending].sort((a, b) => a.id.localeCompare(b.id)),
  );
  assert.equal(recoveryHomeSchema.safeParse({ ...primary, address: "test" }).success, false);
  assert.equal(recoveryHomeSchema.safeParse({ ...primary, bindings: [] }).success, false);
});

test("a fresh registry can be empty, but broken schema, foreign keys and unbound Bot references fail", (t) => {
  const { db, file } = snapshot(t);
  assert.deepEqual(recoveryLedger(file), []);
  resetRestoredTrust(file, null, new Map());
  db.exec("INSERT INTO org_member (id) VALUES ('bot:ada')");
  assert.throws(() => recoveryLedger(file), /unbound Bot references/);
  db.exec(`
    DELETE FROM org_member;
    PRAGMA foreign_keys = OFF;
    INSERT INTO hermes_directory (installation_id, members, recorded_at) VALUES ('missing', '[]', 1);
  `);
  assert.throws(() => recoveryLedger(file), /integrity checks/);
  db.exec(
    "DELETE FROM hermes_directory; ALTER TABLE hermes_peer RENAME COLUMN paused TO old_paused",
  );
  assert.throws(() => recoveryLedger(file));
});

test("a broken installation or active binding cannot authorize a recovery", (t) => {
  for (const damage of [
    "UPDATE hermes_installation SET is_primary = 0",
    "UPDATE hermes_installation SET revoked_at = 1 WHERE is_primary = 0",
    "UPDATE hermes_installation SET identity = 'other' WHERE is_primary = 0",
    "UPDATE bot_binding SET is_main = 0",
    "UPDATE bot_binding SET bot_id = 'ada' WHERE is_main = 1",
    "UPDATE bot_binding SET profile = '../ada' WHERE is_main = 1",
    "UPDATE bot_binding SET proof = 'unknown' WHERE is_main = 1",
    "UPDATE bot_binding SET retired_at = 1 WHERE profile = 'default' AND is_main = 0",
    "DROP INDEX bot_binding_active_proof; UPDATE bot_binding SET proof = '1:2:3'",
    "DROP INDEX bot_binding_active_bot; UPDATE bot_binding SET bot_id = 'b~aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'",
  ]) {
    const { db, file } = snapshot(t, [primary, companion]);
    db.exec(damage);
    assert.throws(() => recoveryLedger(file), /recovery ledger/);
  }
});

function signIn(db: DatabaseSync) {
  db.exec(`
    INSERT INTO user (id, name, email, superadmin) VALUES ('owner', 'Owner', 'owner@example.test', 1);
    INSERT INTO account (id, account_id, provider_id, user_id, updated_at)
      VALUES ('login', 'owner', 'credential', 'owner', 1);
    INSERT INTO session (id, token, user_id, expires_at, updated_at)
      VALUES ('current', hex(randomblob(32)), 'owner', 9999999999999, 1);
    INSERT INTO device_code (id, device_code, user_code, expires_at, status)
      VALUES ('device', hex(randomblob(32)), hex(randomblob(8)), 9999999999999, 'pending');
    INSERT INTO verification (id, identifier, value, expires_at)
      VALUES ('verification', 'owner', hex(randomblob(32)), 9999999999999);
    INSERT INTO invitation (id, secret_hash, created_by, expires_at, used_at, revoked_at)
      VALUES ('pending', hex(randomblob(32)), 'owner', 9999999999999, NULL, NULL),
             ('used', hex(randomblob(32)), 'owner', 9999999999999, 2, NULL),
             ('revoked', hex(randomblob(32)), 'owner', 9999999999999, NULL, 3);
    INSERT INTO template_share (id, token_hash, bot_id, files, parts)
      SELECT 'share', hex(randomblob(32)), bot_id, '[]', '{}' FROM bot_binding WHERE is_main = 1;
    INSERT INTO hermes_directory (installation_id, members, recorded_at)
      SELECT id, '[]', 1 FROM hermes_installation;
  `);
}

test("a fresh installation can receive a different company until it has trust history", (t) => {
  const saved = snapshot(t, [primary, companion]);
  signIn(saved.db);
  const empty = snapshot(t);
  checkLiveTrust(empty.file, saved.file);
  const clean = snapshot(t, [
    {
      ...primary,
      id: randomUUID(),
      identity: "f".repeat(32),
      bindings: primary.bindings.filter(({ profile }) => profile === "default"),
    },
  ]);
  checkLiveTrust(clean.file, saved.file);
  clean.db
    .prepare(`INSERT INTO hermes_installation (id, identity, is_primary, revoked_at)
                    VALUES (?, ?, 0, 1)`)
    .run(companion.id, companion.identity);
  assert.throws(() => checkLiveTrust(clean.file, saved.file), /company access/);
});

async function earlierCompany(t: TestContext) {
  const { file, db } = snapshot(t, [primary, companion]);
  signIn(db);
  db.exec(`
    INSERT INTO passkey (id, user_id, public_key, credential_id, counter, device_type, backed_up)
      VALUES ('key', 'owner', hex(randomblob(32)), hex(randomblob(16)), 1, 'singleDevice', 0);
    INSERT INTO two_factor (id, user_id, secret, backup_codes)
      VALUES ('codes', 'owner', hex(randomblob(32)), hex(randomblob(32)));
    UPDATE user SET two_factor_enabled = 1;
    INSERT INTO skill_reader (bot_id, skill, use)
      SELECT bot_id, 'orders', 'needed' FROM bot_binding WHERE profile = 'ada' AND installation_id IN
        (SELECT id FROM hermes_installation WHERE is_primary = 0);
  `);
  const saved = `${file}.earlier`;
  await backup(db, saved);
  return { file, db, saved };
}

test("work, presentation, session and pairing changes allow a same-company restore", async (t) => {
  const { file, db, saved } = await earlierCompany(t);
  db.exec(`
    INSERT INTO org_member (id, keeps) SELECT 'bot:' || bot_id, 'Orders' FROM bot_binding WHERE is_main = 1;
    UPDATE user SET name = 'Changed', updated_at = 9;
    UPDATE account SET updated_at = 9;
    UPDATE passkey SET name = 'Renamed';
    DELETE FROM session;
    UPDATE hermes_peer SET paused = 1, credential_digest = NULL;
    UPDATE bot_binding SET proof = '8:9:10' WHERE is_main = 1;
  `);
  checkLiveTrust(file, saved);
  assert.ok(db.prepare("SELECT 1 FROM org_member WHERE keeps = 'Orders'").get());
  const archive = new DatabaseSync(saved, { readOnly: true });
  try {
    assert.ok(archive.prepare("SELECT 1 FROM session").get());
  } finally {
    archive.close();
  }
});

test("a backup cannot undo a changed account, owner, login, machine, binding or reading grant", async (t) => {
  for (const change of [
    "DELETE FROM user",
    "UPDATE user SET superadmin = 0",
    "UPDATE user SET email = 'changed@example.test'",
    "DELETE FROM account",
    "UPDATE account SET password = hex(randomblob(32))",
    "DELETE FROM passkey",
    "UPDATE passkey SET public_key = hex(randomblob(32))",
    "UPDATE passkey SET counter = counter + 1",
    "UPDATE user SET two_factor_enabled = 0",
    "UPDATE two_factor SET secret = hex(randomblob(32))",
    "UPDATE hermes_installation SET identity = lower(hex(randomblob(16))) WHERE is_primary = 1",
    "UPDATE hermes_installation SET identity = lower(hex(randomblob(16))) WHERE is_primary = 0",
    `UPDATE bot_binding SET retired_at = 1 WHERE installation_id IN
       (SELECT id FROM hermes_installation WHERE is_primary = 0);
     UPDATE hermes_installation SET revoked_at = 1 WHERE is_primary = 0`,
    "UPDATE bot_binding SET retired_at = 1 WHERE profile = 'ada'",
    "UPDATE bot_binding SET profile = 'bora' WHERE profile = 'ada'",
    "UPDATE skill_reader SET use = 'off'",
    "DELETE FROM skill_reader",
  ]) {
    const { file, db, saved } = await earlierCompany(t);
    db.exec(change);
    assert.throws(() => checkLiveTrust(file, saved), /company access/);
  }
});

test("a stale primary or a partial or ambiguous proof map leaves all trust untouched", (t) => {
  const { file, db } = snapshot(t, [primary, companion]);
  signIn(db);
  const proofs = new Map([
    ["ada", "7:1:2"],
    ["default", "7:3:4"],
  ]);
  for (const wrong of [
    null,
    companion,
    { ...primary, identity: "e".repeat(32) },
    {
      ...primary,
      bindings: primary.bindings.map((row) => ({ ...row, proof: `9:${row.proof.slice(2)}` })),
    },
  ])
    assert.throws(() => resetRestoredTrust(file, wrong, proofs));
  for (const wrong of [
    new Map([["default", "7:3:4"]]),
    new Map([
      ["ada", "7:3:4"],
      ["default", "7:3:4"],
    ]),
    new Map([
      ["other", "7:1:2"],
      ["default", "7:3:4"],
    ]),
    new Map([
      ["ada", "7:1:2"],
      ["default", "invalid"],
    ]),
  ])
    assert.throws(() => resetRestoredTrust(file, primary, wrong));
  assert.deepEqual(recoveryLedger(file), [companion, primary]);
  assert.ok(db.prepare("SELECT 1 FROM session").get());
  assert.ok(
    db
      .prepare("SELECT 1 FROM hermes_peer WHERE credential_digest IS NOT NULL AND paused = 0")
      .get(),
  );
});

test("rebasing can swap directory proofs and closes grants without changing accounts or historical IDs", (t) => {
  const { file, db } = snapshot(t, [primary, companion]);
  signIn(db);
  db.prepare(`INSERT INTO bot_binding
    (id, bot_id, installation_id, profile, proof, is_main, retired_at)
    VALUES (?, ?, ?, 'ada', '1:6:7', 0, 10)`).run(randomUUID(), `b~${"e".repeat(32)}`, primary.id);
  const proofs = new Map([
    ["ada", "1:4:5"],
    ["default", "1:2:3"],
  ]);
  resetRestoredTrust(file, primary, proofs);
  assert.deepEqual(recoveryLedger(file), [
    companion,
    {
      ...primary,
      bindings: primary.bindings.map((row) => ({ ...row, proof: proofs.get(row.profile) })),
    },
  ]);
  assert.equal(
    db.prepare("SELECT proof FROM bot_binding WHERE retired_at = 10").get()?.proof,
    "1:6:7",
  );
  assert.ok(
    db.prepare("SELECT 1 FROM hermes_peer WHERE paused = 1 AND credential_digest IS NULL").get(),
  );
  for (const table of ["session", "device_code", "verification", "hermes_directory"])
    assert.equal(db.prepare(`SELECT 1 FROM ${table}`).get(), undefined);
  assert.ok(
    db
      .prepare("SELECT 1 FROM user JOIN account ON account.user_id = user.id WHERE superadmin = 1")
      .get(),
  );
  assert.ok(
    db.prepare("SELECT 1 FROM invitation WHERE id = 'pending' AND revoked_at IS NOT NULL").get(),
  );
  assert.ok(db.prepare("SELECT 1 FROM invitation WHERE used_at = 2 AND revoked_at IS NULL").get());
  assert.ok(db.prepare("SELECT 1 FROM invitation WHERE revoked_at = 3").get());
  assert.ok(db.prepare("SELECT 1 FROM template_share WHERE stopped_at IS NOT NULL").get());
});
