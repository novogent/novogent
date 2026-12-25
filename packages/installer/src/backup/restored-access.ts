import { randomBytes } from "node:crypto";
import { lstatSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

import type { ClosedSenders } from "./restored-senders";

const RIGHTS = ["message", "share", "assign", "manage"] as const;
const PARTS = ["computer", "accounts", "files"] as const;
/** What a person may do in the company beside their Bots, by its column. */
const PERMISSIONS = {
  makeBots: "can_make_bots",
  files: "can_use_files",
  budget: "can_set_budget",
  invite: "can_invite",
} as const;
type Permission = keyof typeof PERMISSIONS;
const PERMISSION_NAMES = Object.keys(PERMISSIONS) as Permission[];
type Row = Record<string, unknown>;
type Rights = Record<(typeof RIGHTS)[number], boolean>;

const flags = <Name extends string>(names: readonly Name[], of: (name: Name) => boolean) =>
  Object.fromEntries(names.map((name) => [name, of(name)])) as Record<Name, boolean>;

/**
 * Closes, in the isolated copy a restore puts in place, access to Bots and permissions that ended
 * after the backup was made. What the company being replaced still gives stays, and each closed right or link is an
 * audit entry of its own. On a computer that does not hold that company nobody can tell what ended,
 * so only the owners keep their Bots, and one entry gives everything back at once. Returns whether
 * the replaced company could say what ended.
 */
export function closeEndedAccess(restoredFile: string, liveFile: string): boolean {
  for (const file of [restoredFile, liveFile])
    if (!lstatSync(file).isFile()) throw new Error("A company database is missing");
  const db = new DatabaseSync(restoredFile);
  try {
    db.exec("PRAGMA trusted_schema = OFF; PRAGMA foreign_keys = ON");
    db.prepare("ATTACH DATABASE ? AS live").run(liveFile);
    db.exec("BEGIN IMMEDIATE");
    const known = holdsCompany(db);
    if (known) closeEndedSince(db);
    else closeUnconfirmed(db);
    keepPartsOff(db);
    // An account counts as a person's own only where the replaced company still says so.
    db.exec(
      `DELETE FROM main.messaging_account${
        known
          ? ` WHERE NOT EXISTS (SELECT 1 FROM live.messaging_account AS l
          WHERE l.bot_id = messaging_account.bot_id AND l.platform = messaging_account.platform
            AND l.account_id = messaging_account.account_id AND l.user_id = messaging_account.user_id)`
          : ""
      }`,
    );
    if (known) keepAccountsPrivate(db);
    closeOwnAccounts(db, known);
    closeMail(db, known);
    db.exec(`DELETE FROM main.primary_bot WHERE NOT EXISTS (
      SELECT 1 FROM main.bot_access AS a WHERE a.user_id = primary_bot.user_id
        AND a.bot_id = primary_bot.bot_id AND a.can_message = 1)`);
    db.exec("COMMIT");
    return known;
  } finally {
    // Closing a connection with an uncommitted transaction rolls every change back.
    db.close();
  }
}

/**
 * A messaging conversation stays private because the change log names whose account it ever was
 * (channel-chats.ts in packages/api). An account that became somebody's after the backup gets an
 * entry here, or an owner could read in the restored company what was closed to them.
 */
function keepAccountsPrivate(db: DatabaseSync): void {
  const linked = (schema: "main" | "live") =>
    db
      .prepare(`SELECT DISTINCT subject_id AS id, account FROM (
          SELECT subject_id, json_extract(before, '$.account') AS account
            FROM ${schema}.audit_entry WHERE subject = 'channelOwner'
          UNION SELECT subject_id, json_extract(after, '$.account')
            FROM ${schema}.audit_entry WHERE subject = 'channelOwner')
        WHERE account IS NOT NULL ORDER BY id, account`)
      .all()
      .map((row) => ({ id: String(row.id), account: String(row.account) }));
  const held = new Set(linked("main").map(({ id, account }) => `${account} ${id}`));
  const record = recorder(db);
  for (const { id, account } of linked("live"))
    if (!held.has(`${account} ${id}`))
      record("channelOwner", id, { named: false, account }, { named: false, account: null });
}

/**
 * Whose a signed-in account of a Bot is opens that person's mail and calendar to them, so it counts
 * only while the replaced company says the same. Without their yes there, what was learned from a
 * person's mail goes too: they took it back.
 */
function closeOwnAccounts(db: DatabaseSync, known: boolean): void {
  db.exec(
    `UPDATE main.hosted_account SET signed_in_by = NULL${
      known
        ? ` WHERE NOT EXISTS (SELECT 1 FROM live.hosted_account AS l
        WHERE l.installation_id = hosted_account.installation_id AND l.id = hosted_account.id
          AND l.signed_in_by = hosted_account.signed_in_by)`
        : ""
    }`,
  );
  if (!known) return;
  const takenBack = `NOT EXISTS (SELECT 1 FROM live.sent_mail_learning AS l
    WHERE l.user_id = mine.user_id AND l.allowed_at IS NOT NULL)`;
  db.exec(`DELETE FROM main.learned_writing AS mine WHERE ${takenBack}`);
  db.exec(`DELETE FROM main.sent_mail_learning AS mine
    WHERE mine.allowed_at IS NOT NULL AND ${takenBack}`);
}

/**
 * A mail starts work only from an address the replaced company still counts as that person's, and
 * for a Bot that still has the address. Each mailbox is looked at from now on, and what was under
 * way when the backup was made ends, so no mail is worked on or answered a second time.
 */
function closeMail(db: DatabaseSync, known: boolean): void {
  db.exec(
    `DELETE FROM main.person_mail${
      known
        ? ` WHERE NOT EXISTS (SELECT 1 FROM live.person_mail AS l
        WHERE l.user_id = person_mail.user_id AND l.address = person_mail.address
          AND l.confirmed_at IS NOT NULL)`
        : ""
    }`,
  );
  db.exec(
    `DELETE FROM main.bot_mailbox${
      known
        ? ` WHERE NOT EXISTS (SELECT 1 FROM live.bot_mailbox AS l
        WHERE l.bot_id = bot_mailbox.bot_id AND l.address = bot_mailbox.address
          AND l.mailbox = bot_mailbox.mailbox)`
        : ""
    }`,
  );
  db.exec("UPDATE main.bot_mailbox SET uid_validity = NULL, last_uid = NULL");
  db.exec(`UPDATE main.bot_mail SET state = 'failed', failure = 'work', given = NULL
    WHERE state IN ('waiting', 'working', 'sending')`);
}

/** Records in the restored copy the outside senders and webhooks the same restore closed. */
export function recordClosedSenders(restoredFile: string, closed: ClosedSenders): void {
  const db = new DatabaseSync(restoredFile);
  try {
    db.exec("PRAGMA trusted_schema = OFF");
    recorder(db)("restoredSenders", "company", closed, null);
  } finally {
    db.close();
  }
}

/**
 * Whether the replaced database can say what ended: it has this company's accounts, and its own
 * access is not still closed by an earlier restore. A new computer has only the account that
 * opened it.
 */
function holdsCompany(db: DatabaseSync): boolean {
  const shared = db.prepare("SELECT 1 FROM main.user JOIN live.user USING (id) LIMIT 1").get();
  const last = db
    .prepare(`SELECT undoes FROM live.audit_entry WHERE subject = 'restoredAccess'
      ORDER BY at DESC, rowid DESC LIMIT 1`)
    .get();
  return shared !== undefined && (last === undefined || last.undoes !== null);
}

/** Writes the server's audit entries, each later than any the backup holds. */
function recorder(db: DatabaseSync) {
  const last = db.prepare("SELECT coalesce(max(at), 0) AS at FROM main.audit_entry").get()?.at;
  const entry = db.prepare(`INSERT INTO main.audit_entry
    (id, at, actor_kind, actor_id, subject, subject_id, before, after)
    VALUES (?, ?, 'system', NULL, ?, ?, ?, ?)`);
  let at = Math.max(Date.now(), Number(last) + 1);
  return (subject: string, id: string, before: object, after: object | null) => {
    const key = randomBytes(12).toString("base64url");
    entry.run(key, at, subject, id, JSON.stringify(before), JSON.stringify(after));
    at += 1;
  };
}

const grantsOf = (db: DatabaseSync) =>
  (db.prepare("SELECT * FROM main.bot_access").all() as Row[]).map((row) => ({
    userId: String(row.user_id),
    botId: String(row.bot_id),
    rights: flags(RIGHTS, (right) => row[`can_${right}`] === 1),
  }));
const permissionsOf = (row: Row | undefined) =>
  flags(PERMISSION_NAMES, (name) => row?.[PERMISSIONS[name]] === 1);
const permitted = (db: DatabaseSync) =>
  (db.prepare("SELECT * FROM main.person_permission").all() as Row[])
    .map((row) => ({ userId: String(row.user_id), permissions: permissionsOf(row) }))
    .filter(({ permissions }) => PERMISSION_NAMES.some((name) => permissions[name]));
const linksOf = (db: DatabaseSync) =>
  (db.prepare("SELECT from_bot, to_bot FROM main.bot_link").all() as Row[]).map((row) => ({
    from: String(row.from_bot),
    to: String(row.to_bot),
  }));
const readersOf = (db: DatabaseSync) =>
  (db.prepare("SELECT user_id, bot_id FROM main.channel_reader").all() as Row[]).map((row) => ({
    userId: String(row.user_id),
    botId: String(row.bot_id),
  }));
const partsOf = (db: DatabaseSync) =>
  (
    db
      .prepare(`SELECT conversation, user_id FROM main.shared_conversation_person
        WHERE ended_at IS NULL`)
      .all() as Row[]
  ).map((row) => ({ conversation: String(row.conversation), userId: String(row.user_id) }));

/** Who each app is open to beside its own person, as an `appAudience` entry words it. */
function audiencesOf(db: DatabaseSync, schema: "main" | "live") {
  const readers = db.prepare(
    `SELECT user_id FROM ${schema}.app_reader WHERE app = ? ORDER BY user_id`,
  );
  return (db.prepare(`SELECT * FROM ${schema}.app_access`).all() as Row[]).map((row) => ({
    app: String(row.app),
    person: row.user_id === null ? null : String(row.user_id),
    everyone: row.everyone === 1,
    people: readers.all(String(row.app)).map(({ user_id }) => String(user_id)),
  }));
}

function writer(db: DatabaseSync) {
  const set = db.prepare(`UPDATE main.bot_access
    SET can_message = ?, can_share = ?, can_assign = ?, can_manage = ?, updated_at = ?
    WHERE user_id = ? AND bot_id = ?`);
  const drop = db.prepare("DELETE FROM main.bot_access WHERE user_id = ? AND bot_id = ?");
  const unlink = db.prepare("DELETE FROM main.bot_link WHERE from_bot = ? AND to_bot = ?");
  const unread = db.prepare("DELETE FROM main.channel_reader WHERE user_id = ? AND bot_id = ?");
  const audience = db.prepare("UPDATE main.app_access SET everyone = ? WHERE app = ?");
  const noReaders = db.prepare("DELETE FROM main.app_reader WHERE app = ?");
  const reader = db.prepare("INSERT INTO main.app_reader (app, user_id) VALUES (?, ?)");
  const end = db.prepare(`UPDATE main.shared_conversation_person SET ended_at = ?, ended_by = ?
    WHERE conversation = ? AND user_id = ?`);
  const permit = db.prepare(`UPDATE main.person_permission SET can_make_bots = ?, can_use_files = ?,
    can_set_budget = ?, can_invite = ?, updated_at = ? WHERE user_id = ?`);
  const now = Date.now();
  return {
    permit(userId: string, { makeBots, files, budget, invite }: Record<Permission, boolean>) {
      permit.run(...[makeBots, files, budget, invite].map(Number), now, userId);
    },
    grant(userId: string, botId: string, rights: Rights) {
      if (RIGHTS.some((right) => rights[right]))
        set.run(...RIGHTS.map((right) => Number(rights[right])), now, userId, botId);
      else drop.run(userId, botId);
    },
    openApp(app: string, everyone: boolean, people: readonly string[]) {
      audience.run(Number(everyone), app);
      noReaders.run(app);
      for (const userId of people) reader.run(app, userId);
    },
    unlink: (from: string, to: string) => void unlink.run(from, to),
    unread: (userId: string, botId: string) => void unread.run(userId, botId),
    /** `by` took them out or left, which keeps them out when their right to the Bot comes back. */
    endPart: (conversation: string, userId: string, by: string | null) =>
      void end.run(now, by, conversation, userId),
  };
}

/** A person out of a shared conversation stays out, so an ended part has no entry to undo. */
function closeEndedSince(db: DatabaseSync): void {
  const record = recorder(db);
  const write = writer(db);
  const grantNow = db.prepare("SELECT * FROM live.bot_access WHERE user_id = ? AND bot_id = ?");
  for (const { userId, botId, rights: before } of grantsOf(db)) {
    const live = grantNow.get(userId, botId) as Row | undefined;
    const after = flags(RIGHTS, (right) => before[right] && live?.[`can_${right}`] === 1);
    if (RIGHTS.every((right) => before[right] === after[right])) continue;
    write.grant(userId, botId, after);
    record("botAccess", `${botId}:${userId}`, before, after);
  }
  const permittedNow = db.prepare("SELECT * FROM live.person_permission WHERE user_id = ?");
  for (const { userId, permissions: before } of permitted(db)) {
    const live = permissionsOf(permittedNow.get(userId) as Row | undefined);
    const after = flags(PERMISSION_NAMES, (name) => before[name] && live[name]);
    if (PERMISSION_NAMES.every((name) => before[name] === after[name])) continue;
    write.permit(userId, after);
    record("permissions", userId, before, after);
  }
  const linkNow = db.prepare("SELECT 1 FROM live.bot_link WHERE from_bot = ? AND to_bot = ?");
  for (const { from, to } of linksOf(db)) {
    if (linkNow.get(from, to)) continue;
    write.unlink(from, to);
    record("botLink", `${from}:${to}`, { allowed: true }, { allowed: false });
  }
  const readsNow = db.prepare("SELECT 1 FROM live.channel_reader WHERE user_id = ? AND bot_id = ?");
  for (const { userId, botId } of readersOf(db)) {
    if (readsNow.get(userId, botId)) continue;
    write.unread(userId, botId);
    record("channelReader", `${botId}:${userId}`, { allowed: true }, { allowed: false });
  }
  const partNow = db.prepare(`SELECT ended_at, ended_by FROM live.shared_conversation_person
    WHERE conversation = ? AND user_id = ?`);
  for (const { conversation, userId } of partsOf(db)) {
    const live = partNow.get(conversation, userId) as Row | undefined;
    if (live && live.ended_at === null) continue;
    write.endPart(conversation, userId, live?.ended_by ? String(live.ended_by) : null);
  }

  const accounts = new Set(
    (db.prepare("SELECT id FROM main.user").all() as Row[]).map(({ id }) => String(id)),
  );
  const openNow = new Map(audiencesOf(db, "live").map((each) => [each.app, each]));
  for (const { app, ...then } of audiencesOf(db, "main")) {
    const live = openNow.get(app);
    const opens = (of: typeof then | undefined, userId: string) =>
      of !== undefined && (of.everyone || of.person === userId || of.people.includes(userId));
    const everyone = then.everyone && live?.everyone === true;
    // While everyone may open it, only a name both hold still means a choice.
    const people = everyone
      ? then.people.filter((id) => live?.people.includes(id))
      : [...new Set([...then.people, ...(live?.people ?? [])])]
          .filter((id) => accounts.has(id) && id !== then.person)
          .filter((id) => opens(then, id) && opens(live, id))
          .sort();
    if (everyone === then.everyone && people.join() === then.people.join()) continue;
    write.openApp(app, everyone, people);
    record("appAudience", app, then, { ...then, everyone, people });
  }
  keepTakenBack(db);
}

/**
 * What a Bot was allowed from now on is a settled decision, and the decision that reverses it ends
 * it (standing-permissions.ts in packages/api), so a reversal made since the backup comes along.
 */
function keepTakenBack(db: DatabaseSync): void {
  const columns = `id, kind, actor_kind, actor_id, bot_id, topic, for_user, title, options, note,
    data, status, settled_by_kind, settled_by, settled_at, reverses, delivered_at, created_at`;
  db.exec(`INSERT INTO main.decision (${columns})
    SELECT ${columns} FROM live.decision AS made WHERE made.kind = 'reversal'
      AND EXISTS (SELECT 1 FROM main.decision AS given
        WHERE given.id = made.reverses AND given.choice = 'always')
      AND NOT EXISTS (SELECT 1 FROM main.decision AS held WHERE held.id = made.id)`);
}

/**
 * A shared conversation closes to all its readers, owners too: whoever stayed could write in it for
 * fewer people than would come back. `reopenRestoredIn` in packages/auth puts all of it back.
 */
function closeUnconfirmed(db: DatabaseSync): void {
  const people = db.prepare("SELECT id, superadmin FROM main.user").all();
  if (people.length < 2) return;
  const owners = new Set(people.flatMap(({ id, superadmin }) => (superadmin === 1 ? [id] : [])));
  const grants = grantsOf(db).filter(({ userId }) => !owners.has(userId));
  const primaries = (db.prepare("SELECT user_id, bot_id FROM main.primary_bot").all() as Row[])
    .map((row) => ({ userId: String(row.user_id), botId: String(row.bot_id) }))
    .filter(({ userId }) => !owners.has(userId));
  const permissions = permitted(db).filter(({ userId }) => !owners.has(userId));
  const links = linksOf(db);
  const all = partsOf(db);
  const open = new Set(
    all.flatMap(({ conversation, userId }) => (owners.has(userId) ? [] : [conversation])),
  );
  const parts = all.filter(({ conversation }) => open.has(conversation));
  // An app stays open to its own person, whose content it is.
  const apps = audiencesOf(db, "main").flatMap(({ app, everyone, people }) =>
    everyone || people.some((id) => !owners.has(id)) ? [{ app, everyone, people }] : [],
  );
  const readers = readersOf(db).filter(({ userId }) => !owners.has(userId));
  const closed = { grants, permissions, primaries, links, parts, apps, readers };
  if (Object.values(closed).every((each) => each.length === 0)) return;
  const write = writer(db);
  const none = flags(RIGHTS, () => false);
  for (const { userId, botId } of grants) write.grant(userId, botId, none);
  for (const { userId } of permissions)
    write.permit(
      userId,
      flags(PERMISSION_NAMES, () => false),
    );
  for (const { from, to } of links) write.unlink(from, to);
  for (const { userId, botId } of readers) write.unread(userId, botId);
  for (const { conversation, userId } of parts) write.endPart(conversation, userId, null);
  for (const { app, people: named } of apps)
    write.openApp(
      app,
      false,
      named.filter((id) => owners.has(id)),
    );
  recorder(db)("restoredAccess", "company", closed, null);
}

/** No row means nobody turned a part off, so a part turned off since is read from the live one. */
function keepPartsOff(db: DatabaseSync): void {
  const reachThen = db.prepare("SELECT * FROM main.bot_reach WHERE bot_id = ?");
  const setReach = db.prepare(`INSERT INTO main.bot_reach (bot_id, computer, accounts, files)
    VALUES (?, ?, ?, ?) ON CONFLICT (bot_id) DO UPDATE
    SET computer = excluded.computer, accounts = excluded.accounts, files = excluded.files`);
  for (const live of db.prepare("SELECT * FROM live.bot_reach").all() as Row[]) {
    const saved = reachThen.get(String(live.bot_id)) as Row | undefined;
    const on = PARTS.map((part) => Number(live[part] === 1 && saved?.[part] !== 0));
    setReach.run(String(live.bot_id), ...on);
  }
}
