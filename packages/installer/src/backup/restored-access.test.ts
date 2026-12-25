import assert from "node:assert/strict";
import { copyFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";

import { createTestDatabase } from "@novogent/db/testing";

import { closeEndedAccess } from "./restored-access.ts";

function company(t: TestContext, setUp = "") {
  const store = createTestDatabase();
  const source = store.url.slice("file:".length);
  const file = `${source}.company`;
  copyFileSync(source, file);
  const db = new DatabaseSync(file);
  t.after(() => {
    db.close();
    store.close();
  });
  db.exec(setUp);
  return { db, file };
}

const people = `
  INSERT INTO user (id, name, email, email_verified, superadmin, updated_at) VALUES
    ('ece', 'Ece', 'ece@example.test', 1, 1, 1), ('mert', 'Mert', 'mert@example.test', 1, 0, 1);`;
const before = `${people}
  INSERT INTO bot_access (user_id, bot_id, can_message, can_share, can_assign, can_manage) VALUES
    ('ece', 'b~1', 1, 1, 1, 1), ('mert', 'b~1', 1, 1, 0, 0), ('mert', 'b~2', 1, 0, 1, 0);
  INSERT INTO person_permission (user_id, can_use_files, can_invite) VALUES ('mert', 1, 1);
  INSERT INTO primary_bot (user_id, bot_id) VALUES ('mert', 'b~1');
  INSERT INTO bot_link (from_bot, to_bot) VALUES ('b~1', 'b~2'), ('b~2', 'b~1');
  INSERT INTO channel_reader (user_id, bot_id) VALUES ('mert', 'b~1'), ('mert', 'b~2');
  INSERT INTO shared_conversation (id, kind, created_by) VALUES ('topic', 'topic', 'ece');
  INSERT INTO shared_conversation_person (conversation, user_id) VALUES
    ('topic', 'ece'), ('topic', 'mert');
  INSERT INTO app_access (app, user_id, everyone) VALUES ('orders', 'ece', 1), ('leads', 'ece', 0);
  INSERT INTO app_reader (app, user_id) VALUES ('leads', 'mert');`;

const grants = (db: DatabaseSync) =>
  db
    .prepare(`SELECT user_id || ' ' || bot_id || ' ' || can_message || can_share || can_assign
      || can_manage AS line FROM bot_access ORDER BY line`)
    .all()
    .map(({ line }) => line);
const permitted = (db: DatabaseSync) =>
  db
    .prepare(`SELECT user_id || ' ' || can_make_bots || can_use_files || can_set_budget
      || can_invite AS line FROM person_permission`)
    .all()
    .map(({ line }) => line);
const apps = (db: DatabaseSync) =>
  db
    .prepare(`SELECT app || everyone || coalesce((SELECT group_concat(user_id) FROM app_reader AS r
      WHERE r.app = a.app), '') AS line FROM app_access AS a ORDER BY line`)
    .all()
    .map(({ line }) => line);
const parts = (db: DatabaseSync) =>
  db
    .prepare("SELECT user_id FROM shared_conversation_person WHERE ended_at IS NULL")
    .all()
    .map(({ user_id }) => user_id);

const readers = (db: DatabaseSync) =>
  db
    .prepare("SELECT user_id || ' ' || bot_id AS line FROM channel_reader")
    .all()
    .map(({ line }) => line);

test("a restore gives back no access that ended after its backup, and records what it closed", (t) => {
  const saved = company(t, before);
  const live = company(
    t,
    `${before}
    DELETE FROM bot_access WHERE user_id = 'mert' AND bot_id = 'b~1';
    UPDATE bot_access SET can_assign = 0, can_manage = 1 WHERE user_id = 'mert';
    UPDATE person_permission SET can_invite = 0, can_make_bots = 1;
    DELETE FROM bot_link WHERE from_bot = 'b~2';
    DELETE FROM channel_reader WHERE bot_id = 'b~1';
    UPDATE shared_conversation_person SET ended_at = 5, ended_by = 'ece' WHERE user_id = 'mert';
    UPDATE app_access SET everyone = 0;
    INSERT INTO app_reader (app, user_id) VALUES ('orders', 'mert');
    DELETE FROM app_reader WHERE app = 'leads';
    INSERT INTO bot_reach (bot_id, computer, accounts, files) VALUES ('b~1', 0, 1, 1);`,
  );
  closeEndedAccess(saved.file, live.file);
  assert.deepEqual(grants(saved.db), ["ece b~1 1111", "mert b~2 1000"]);
  assert.deepEqual(permitted(saved.db), ["mert 0100"]);
  assert.deepEqual(apps(saved.db), ["leads0", "orders0mert"]);
  // Taken out by its host: the right to the Bot alone never brings them back in.
  assert.equal(
    saved.db.prepare("SELECT ended_by FROM shared_conversation_person WHERE user_id = 'mert'").get()
      ?.ended_by,
    "ece",
  );
  assert.equal(saved.db.prepare("SELECT 1 FROM primary_bot").get(), undefined);
  assert.deepEqual(
    saved.db
      .prepare("SELECT from_bot FROM bot_link")
      .all()
      .map(({ from_bot }) => from_bot),
    ["b~1"],
  );
  assert.deepEqual(parts(saved.db), ["ece"]);
  assert.deepEqual(readers(saved.db), ["mert b~2"]);
  assert.equal(saved.db.prepare("SELECT computer FROM bot_reach").get()?.computer, 0);
  const entries = saved.db
    .prepare("SELECT subject, subject_id AS id, actor_kind AS actor FROM audit_entry ORDER BY at")
    .all()
    .map(({ subject, id, actor }) => `${subject} ${id} ${actor}`);
  assert.deepEqual(entries, [
    "botAccess b~1:mert system",
    "botAccess b~2:mert system",
    "permissions mert system",
    "botLink b~2:b~1 system",
    "channelReader b~1:mert system",
    "appAudience orders system",
    "appAudience leads system",
  ]);
  closeEndedAccess(saved.file, live.file);
  assert.equal(saved.db.prepare("SELECT count(*) AS n FROM audit_entry").get()?.n, 7);
});

test("a restore brings back no mail address that was taken away, and answers no mail twice", (t) => {
  const given = `${people}
    INSERT INTO person_mail (user_id, address, sent_at, confirmed_at) VALUES
      ('ece', 'ece@out.test', 1, 1), ('mert', 'mert@out.test', 1, 1);
    INSERT INTO bot_mailbox (bot_id, address, mailbox, receiver, uid_validity, last_uid) VALUES
      ('b~1', 'office+ada@office.test', 'office@office.test', 'mx.office.test', 7, 3),
      ('b~2', 'office+bora@office.test', 'office@office.test', 'mx.office.test', 7, 3);
    INSERT INTO bot_mail (id, bot_id, uid_validity, uid, thread, sender, subject, user_id, state)
      VALUES ('m-1', 'b~1', 7, 3, '[]', 'ece@out.test', 'Offer', 'ece', 'waiting');`;
  const saved = company(t, given);
  const live = company(
    t,
    `${given} DELETE FROM person_mail WHERE user_id = 'mert';
    DELETE FROM bot_mailbox WHERE bot_id = 'b~2';`,
  );
  closeEndedAccess(saved.file, live.file);
  const one = (sql: string) => saved.db.prepare(sql).get();
  assert.equal(one("SELECT group_concat(address) AS held FROM person_mail")?.held, "ece@out.test");
  assert.equal(one("SELECT group_concat(bot_id) AS held FROM bot_mailbox")?.held, "b~1");
  assert.equal(one("SELECT last_uid FROM bot_mailbox")?.last_uid, null);
  assert.equal(one("SELECT state FROM bot_mail")?.state, "failed");
});

test("a restore keeps ended what a Bot was allowed from now on and lost since the backup", (t) => {
  const given = `${people}
    INSERT INTO decision (id, kind, actor_kind, actor_id, bot_id, status, choice, settled_by_kind,
      settled_by) VALUES
      ('ended', 'draft', 'bot', 'b~1', 'b~1', 'settled', 'always', 'person', 'mert'),
      ('stands', 'draft', 'bot', 'b~1', 'b~1', 'settled', 'always', 'person', 'mert');`;
  const saved = company(t, given);
  const live = company(
    t,
    `${given} INSERT INTO decision (id, kind, actor_kind, actor_id, bot_id, status, reverses)
      VALUES ('back', 'reversal', 'person', 'mert', 'b~1', 'settled', 'ended');`,
  );
  closeEndedAccess(saved.file, live.file);
  closeEndedAccess(saved.file, live.file);
  assert.deepEqual(
    saved.db
      .prepare("SELECT reverses FROM decision WHERE kind = 'reversal'")
      .all()
      .map(({ reverses }) => reverses),
    ["ended"],
  );
});

test("a messaging account stays a person's own only where the replaced company still says so", (t) => {
  const accounts = (...ids: string[]) =>
    `${people} INSERT INTO messaging_account (bot_id, platform, account_id, user_id) VALUES
      ${ids.map((id) => `('b~1', 'telegram', '${id}', 'ece')`).join(", ")};`;
  const saved = company(t, accounts("1", "2"));
  const held = () =>
    saved.db
      .prepare("SELECT account_id FROM messaging_account")
      .all()
      .map(({ account_id }) => account_id);
  closeEndedAccess(saved.file, company(t, accounts("2", "3")).file);
  assert.deepEqual(held(), ["2"]);
  closeEndedAccess(saved.file, company(t).file);
  assert.deepEqual(held(), [], "a new computer cannot tell");
});

test("a restore opens nobody's own conversation, mailbox or lesson that closed since the backup", (t) => {
  const linked = (id: string, account: string) =>
    `INSERT INTO audit_entry (id, at, actor_kind, subject, subject_id, before, after) VALUES
      ('${id}', 1, 'person', 'channelOwner', 'b~1:telegram:${account}',
        '{"named":false,"account":null}', '{"named":false,"account":"mert"}');`;
  const given = `${people} ${linked("then", "1")}
    INSERT INTO hosted_account (installation_id, id, app, signed_in_by) VALUES
      ('home', 'kept', 'gmail', 'mert'), ('home', 'taken', 'gmail', 'mert');
    INSERT INTO sent_mail_learning (user_id, state, allowed_at) VALUES
      ('ece', 'read', 1), ('mert', 'read', 1);
    INSERT INTO learned_writing (id, user_id, kind, text) VALUES
      ('l-1', 'ece', 'tone', 'Short.'), ('l-2', 'mert', 'tone', 'Warm.');`;
  const saved = company(t, given);
  const live = company(
    t,
    `${given} ${linked("since", "2")}
    UPDATE hosted_account SET signed_in_by = 'ece' WHERE id = 'taken';
    DELETE FROM sent_mail_learning WHERE user_id = 'mert';
    DELETE FROM learned_writing WHERE user_id = 'mert';`,
  );
  const all = (sql: string) =>
    saved.db
      .prepare(sql)
      .all()
      .map(({ line }) => line);
  closeEndedAccess(saved.file, live.file);
  closeEndedAccess(saved.file, live.file);
  assert.deepEqual(
    all(`SELECT subject_id || ' ' || json_extract(before, '$.account') AS line FROM audit_entry
      WHERE actor_kind = 'system'`),
    ["b~1:telegram:2 mert"],
  );
  const signedIn =
    "SELECT id || ' ' || coalesce(signed_in_by, '') AS line FROM hosted_account ORDER BY id";
  assert.deepEqual(all(signedIn), ["kept mert", "taken "]);
  assert.deepEqual(all("SELECT user_id AS line FROM learned_writing"), ["ece"]);
  assert.deepEqual(all("SELECT user_id AS line FROM sent_mail_learning"), ["ece"]);

  closeEndedAccess(saved.file, company(t).file);
  assert.deepEqual(all(signedIn), ["kept ", "taken "], "a new computer cannot tell");
});

test("on a new computer only the owners keep their Bots, and one entry holds what was closed", (t) => {
  const saved = company(t, before);
  // The account that opened the new computer to restore there is nobody of the company.
  const opened = `INSERT INTO user (id, name, email, email_verified, superadmin, updated_at)
    VALUES ('new', 'Ece', 'ece@example.test', 1, 1, 1);`;
  closeEndedAccess(saved.file, company(t, opened).file);
  const closed = (db: DatabaseSync) => {
    assert.deepEqual(grants(db), ["ece b~1 1111"]);
    assert.deepEqual(permitted(db), ["mert 0000"]);
    assert.deepEqual(apps(db), ["leads0", "orders0"]);
    assert.deepEqual(parts(db), [], "nobody writes there until everyone is back");
    assert.deepEqual(readers(db), []);
    assert.equal(db.prepare("SELECT 1 FROM bot_link").get(), undefined);
    const entries = db.prepare("SELECT subject, before FROM audit_entry").all();
    assert.deepEqual(
      entries.map(({ subject }) => subject),
      ["restoredAccess"],
    );
    const held = JSON.parse(String(entries[0]?.before));
    assert.deepEqual(
      Object.values(held).map((rows) => (rows as unknown[]).length),
      [2, 1, 1, 2, 2, 2, 2],
    );
  };
  closed(saved.db);
  // The same backup again, before the owner gave anything back.
  const again = company(t, before);
  closeEndedAccess(again.file, saved.file);
  closed(again.db);

  const alone = company(t, `${before} DELETE FROM user WHERE id = 'mert';`);
  closeEndedAccess(alone.file, company(t).file);
  assert.equal(alone.db.prepare("SELECT count(*) AS n FROM bot_link").get()?.n, 2);
});
