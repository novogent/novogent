import type { Database } from "@novogent/db";
import { entryMoment, recordChange, type Actor, type Tx } from "@novogent/db/audit";
import { botAccess, botLink } from "@novogent/db/schema/access";
import { user } from "@novogent/db/schema/auth";
import { auditEntry } from "@novogent/db/schema/company";
import { botBinding, hermesInstallation, hermesPeer } from "@novogent/db/schema/installations";
import { and, eq, isNotNull, isNull, or } from "drizzle-orm";

// Who may work with which Bot (ADR-029). Every grant is written here, with its audit entry, so the
// first owner's sign-up, an invitation and the owner's own edits cannot follow different rules.

/** What a person may be given on one Bot. None implies another; any one makes the Bot visible. */
export const BOT_RIGHTS = ["message", "share", "assign", "manage"] as const;
export type BotRight = (typeof BOT_RIGHTS)[number];
export type BotRights = Readonly<Record<BotRight, boolean>>;

export const NO_RIGHTS: BotRights = { message: false, share: false, assign: false, manage: false };
export const ALL_RIGHTS: BotRights = { message: true, share: true, assign: true, manage: true };

export const hasAnyRight = (rights: BotRights): boolean =>
  BOT_RIGHTS.some((right) => rights[right]);

export const sameRights = (a: BotRights, b: BotRights): boolean =>
  BOT_RIGHTS.every((right) => a[right] === b[right]);

/** The audit subject of a change to one person's access to one Bot. */
export const BOT_ACCESS = "botAccess";

/** The audit record of one person and one Bot; a Bot's company ID holds no colon. */
export const accessRecord = (botId: string, userId: string) => `${botId}:${userId}`;

export function accessOfRecord(record: string): { botId: string; userId: string } {
  const cut = record.indexOf(":");
  return { botId: record.slice(0, cut), userId: record.slice(cut + 1) };
}

/** The audit subject of a change to whether one Bot may write to another. */
export const BOT_LINK = "botLink";

export interface BotLink {
  from: string;
  to: string;
}
const linkRecord = ({ from, to }: BotLink) => `${from}:${to}`;

export function linkOfRecord(record: string): BotLink {
  const cut = record.indexOf(":");
  return { from: record.slice(0, cut), to: record.slice(cut + 1) };
}

/** The person or the Bot a grant names is not an account or an active Bot of this company. */
export class AccessTargetNotFound extends Error {
  override name = "AccessTargetNotFound";
}

/** The grant changed since the caller read it, so writing would replace a newer one. */
export class AccessConflict extends Error {
  override name = "AccessConflict";
}

const followers = new WeakMap<Database, Set<() => void>>();

/** Hears every change of who may work with which Bot, after it is committed; returns the stop. */
export function followAccess(db: Database, heard: () => void): () => void {
  const all = followers.get(db) ?? new Set();
  followers.set(db, all);
  all.add(heard);
  return () => void all.delete(heard);
}

/** Tells open streams and sockets to read access again. Called after the change is committed. */
export function accessChanged(db: Database): void {
  for (const heard of followers.get(db) ?? []) heard();
}

type Reader = Pick<Database, "select" | "selectDistinct">;

/** A Bot counts only while its binding and its home stand and the home was admitted. */
const active = and(
  isNull(botBinding.retiredAt),
  isNull(hermesInstallation.revokedAt),
  or(isNull(hermesPeer.installationId), isNotNull(hermesPeer.admittedAt)),
);

/** Every active Bot of the company with what `userId` may do with it; `null` names nobody. */
export async function readAccess(
  db: Reader,
  userId: string | null,
): Promise<Map<string, BotRights>> {
  const rows = await db
    .select({
      botId: botBinding.botId,
      message: botAccess.message,
      share: botAccess.share,
      assign: botAccess.assign,
      manage: botAccess.manage,
    })
    .from(botBinding)
    .innerJoin(hermesInstallation, eq(hermesInstallation.id, botBinding.installationId))
    .leftJoin(hermesPeer, eq(hermesPeer.installationId, hermesInstallation.id))
    .leftJoin(
      botAccess,
      and(eq(botAccess.botId, botBinding.botId), eq(botAccess.userId, userId ?? "")),
    )
    .where(active);
  return new Map(
    rows.map(({ botId, message, share, assign, manage }) => [
      botId,
      {
        message: message === true,
        share: share === true,
        assign: assign === true,
        manage: manage === true,
      },
    ]),
  );
}

/** Every grant that gives something, for each active Bot. */
export async function readGrants(
  db: Reader,
): Promise<{ userId: string; botId: string; rights: BotRights }[]> {
  const known = await readAccess(db, null);
  const rows = await db.select().from(botAccess).orderBy(botAccess.userId, botAccess.botId);
  return rows
    .filter(({ botId }) => known.has(botId))
    .map(({ userId, botId, message, share, assign, manage }) => ({
      userId,
      botId,
      rights: { message, share, assign, manage },
    }));
}

/** Which active Bot may write to which. */
export async function readLinks(db: Reader): Promise<BotLink[]> {
  const known = await readAccess(db, null);
  const rows = await db
    .select({ from: botLink.fromBot, to: botLink.toBot })
    .from(botLink)
    .orderBy(botLink.fromBot, botLink.toBot);
  return rows.filter(({ from, to }) => known.has(from) && known.has(to));
}

/**
 * Lets one Bot write to another, or stops it, with its audit entry, inside the caller's
 * transaction. `expected` is what the caller saw. Returns the entry's id, or null when nothing
 * changed.
 */
export async function writeLinkIn(
  tx: Tx,
  actor: Actor,
  link: BotLink,
  allowed: boolean,
  {
    expected,
    undoes = null,
    partOf = null,
    now = Date.now(),
  }: { expected?: boolean; undoes?: string | null; partOf?: string | null; now?: number } = {},
): Promise<string | null> {
  const { from, to } = link;
  const known = await readAccess(tx, null);
  if (from === to || !known.has(from) || !known.has(to)) throw new AccessTargetNotFound();
  const here = and(eq(botLink.fromBot, from), eq(botLink.toBot, to));
  const [row] = await tx.select({ from: botLink.fromBot }).from(botLink).where(here).limit(1);
  const before = row !== undefined;
  if (expected !== undefined && expected !== before) throw new AccessConflict();
  if (before === allowed) return null;
  const at = await entryMoment(tx, now);
  if (allowed) await tx.insert(botLink).values({ fromBot: from, toBot: to, createdAt: at });
  else await tx.delete(botLink).where(here);
  return recordChange(tx, {
    actor,
    at,
    subject: BOT_LINK,
    subjectId: linkRecord(link),
    before: { allowed: before },
    after: { allowed },
    undoes,
    partOf,
  });
}

/**
 * Writes what a person may do with a Bot and its audit entry, inside the caller's transaction.
 * `expected` is what the caller saw: a grant that changed since is refused, not overwritten.
 * Returns the entry's id, or null when nothing changed.
 */
export async function writeAccessIn(
  tx: Tx,
  actor: Actor,
  target: { userId: string; botId: string },
  next: BotRights,
  {
    expected,
    undoes = null,
    now = Date.now(),
  }: { expected?: BotRights; undoes?: string | null; now?: number } = {},
): Promise<string | null> {
  const { userId, botId } = target;
  const [person] = await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).limit(1);
  const before = (await readAccess(tx, userId)).get(botId);
  if (!person || !before) throw new AccessTargetNotFound();
  if (expected && !sameRights(expected, before)) throw new AccessConflict();
  if (sameRights(before, next)) return null;
  const at = await entryMoment(tx, now);
  if (hasAnyRight(next))
    await tx
      .insert(botAccess)
      .values({ userId, botId, ...next, updatedAt: at })
      .onConflictDoUpdate({
        target: [botAccess.userId, botAccess.botId],
        set: { ...next, updatedAt: at },
      });
  else
    await tx.delete(botAccess).where(and(eq(botAccess.userId, userId), eq(botAccess.botId, botId)));
  return recordChange(tx, {
    actor,
    at,
    subject: BOT_ACCESS,
    subjectId: accessRecord(botId, userId),
    before,
    after: next,
    undoes,
  });
}

/**
 * Gives whoever made a Bot every right on it. A pair somebody already decided on stays as it is, so
 * a creation that resumes after a failure never brings back what was taken away.
 */
export async function grantMaker(
  db: Database,
  actor: Actor,
  target: { userId: string; botId: string },
): Promise<void> {
  const wrote = await db.transaction(
    async (tx) => {
      const [decided] = await tx
        .select({ id: auditEntry.id })
        .from(auditEntry)
        .where(
          and(
            eq(auditEntry.subject, BOT_ACCESS),
            eq(auditEntry.subjectId, accessRecord(target.botId, target.userId)),
          ),
        )
        .limit(1);
      return decided ? null : writeAccessIn(tx, actor, target, ALL_RIGHTS);
    },
    { behavior: "immediate" },
  );
  if (wrote) accessChanged(db);
}

const SERVER: Actor = { kind: "system", id: null };

/** The only account, while it is an owner's, and the active Bots nobody has decided on for it. */
async function undecided(db: Reader): Promise<{ userId: string; botIds: string[] } | null> {
  const accounts = await db
    .select({ id: user.id, superadmin: user.superadmin })
    .from(user)
    .limit(2);
  const [owner] = accounts;
  if (!owner || accounts.length > 1 || owner.superadmin !== true) return null;
  const rows = await db
    .selectDistinct({ record: auditEntry.subjectId })
    .from(auditEntry)
    .where(eq(auditEntry.subject, BOT_ACCESS));
  const decided = new Set(rows.map(({ record }) => record));
  const bots = [...(await readAccess(db, owner.id)).keys()];
  return {
    userId: owner.id,
    botIds: bots.filter((botId) => !decided.has(accessRecord(botId, owner.id))),
  };
}

/**
 * Gives the only account of a company, its owner, every right on each Bot it has not decided on
 * yet, so a workspace of one person works from its first chat. A Bot whose access that owner ever
 * changed is left as they set it, and once a second account exists nothing is given by itself. The
 * Bot also gets a link to and from each other Bot nobody decided on, as parts of the same change,
 * so the Bots of one person work together until that person says otherwise.
 */
export async function grantSoleOwner(db: Database): Promise<void> {
  // The roster read calls this often; only a new Bot takes the write lock.
  if (!(await undecided(db))?.botIds.length) return;
  await db.transaction(
    async (tx) => {
      const open = await undecided(tx);
      if (!open) return;
      const others = [...(await readAccess(tx, null)).keys()];
      const rows = await tx
        .selectDistinct({ record: auditEntry.subjectId })
        .from(auditEntry)
        .where(eq(auditEntry.subject, BOT_LINK));
      const decided = new Set(rows.map(({ record }) => record));
      for (const botId of open.botIds) {
        const target = { userId: open.userId, botId };
        const partOf = await writeAccessIn(tx, SERVER, target, ALL_RIGHTS);
        for (const other of others)
          for (const link of [
            { from: botId, to: other },
            { from: other, to: botId },
          ])
            if (other !== botId && !decided.has(linkRecord(link)))
              await writeLinkIn(tx, SERVER, link, true, { partOf });
      }
    },
    { behavior: "immediate" },
  );
  accessChanged(db);
}
