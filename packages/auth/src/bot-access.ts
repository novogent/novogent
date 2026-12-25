import type { Database } from "@novogent/db";
import { entryMoment, recordChange, type Actor, type Tx } from "@novogent/db/audit";
import { botAccess, botLink, channelReader, primaryBot } from "@novogent/db/schema/access";
import { solePerson, takeBotChatIn } from "./conversations";
import { endPartsIn, joinOpenTopicsIn } from "./shared-conversations";
import { user } from "@novogent/db/schema/auth";
import { auditEntry } from "@novogent/db/schema/company";
import { botBinding, hermesInstallation, hermesPeer } from "@novogent/db/schema/installations";
import type { InvitedBot } from "@novogent/db/schema/invitations";
import { and, eq, isNotNull, isNull, min, or, sql } from "drizzle-orm";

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

/** The rights both hold. */
export const commonRights = (a: BotRights, b: BotRights): BotRights => ({
  message: a.message && b.message,
  share: a.share && b.share,
  assign: a.assign && b.assign,
  manage: a.manage && b.manage,
});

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
export const linkRecord = ({ from, to }: BotLink) => `${from}:${to}`;

export function linkOfRecord(record: string): BotLink {
  const cut = record.indexOf(":");
  return { from: record.slice(0, cut), to: record.slice(cut + 1) };
}

/** The audit subject of a change to who reads a Bot's messaging conversations. */
export const CHANNEL_READER = "channelReader";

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

/**
 * What `userId` may do with every active Bot: an owner everything, anyone else what they were given
 * by name. `readAccess` tells the two apart, because an owner's own rights are written down only
 * once they use a Bot (`claimAsOwnerIn`).
 */
export async function readRights(db: Reader, userId: string): Promise<Map<string, BotRights>> {
  const [named, owner] = await Promise.all([readAccess(db, userId), isOwner(db, userId)]);
  return owner ? new Map([...named.keys()].map((botId) => [botId, ALL_RIGHTS])) : named;
}

/** Whether the account is an owner's and open. */
export async function isOwner(db: Reader, userId: string): Promise<boolean> {
  const [found] = await db
    .select({ superadmin: user.superadmin })
    .from(user)
    .where(and(eq(user.id, userId), isNull(user.closedAt)))
    .limit(1);
  return found?.superadmin === true;
}

/** Whether more than one person has an account here. */
export async function severalPeople(db: Reader): Promise<boolean> {
  return (await db.select({ id: user.id }).from(user).limit(2)).length > 1;
}

/** The rights by which a person puts words in front of a Bot: they talk with it or give it work. */
const WORKING = ["message", "share", "assign"] as const satisfies readonly BotRight[];

/**
 * Whether more than one person holds or ever held one of `rights` on the Bot by name, by default
 * those that put words in front of it. Somebody whose access ended still counts, because what they
 * told the Bot stays in its Hermes.
 */
export async function workedWithBySeveral(
  db: Reader,
  botId: string,
  rights: readonly BotRight[] = WORKING,
): Promise<boolean> {
  const now = await db
    .select({ userId: botAccess.userId })
    .from(botAccess)
    .where(
      and(eq(botAccess.botId, botId), or(...rights.map((right) => eq(botAccess[right], true)))),
    )
    .limit(2);
  if (now.length > 1) return true;
  const record = accessRecord(botId, "");
  const gave = (right: BotRight) => sql`json_extract(${auditEntry.after}, ${`$.${right}`})`;
  // The end of access and of the account itself removes the grant and leaves its audit entries.
  const ever = await db
    .selectDistinct({ record: auditEntry.subjectId })
    .from(auditEntry)
    .where(
      and(
        eq(auditEntry.subject, BOT_ACCESS),
        // An exact prefix: a user id may hold `_`, which LIKE reads as any character.
        sql`substr(${auditEntry.subjectId}, 1, ${record.length}) = ${record}`,
        or(...rights.map(gave)),
      ),
    );
  const people = new Set(ever.map((entry) => accessOfRecord(entry.record).userId));
  for (const { userId } of now) people.add(userId);
  return people.size > 1;
}

/**
 * The person who worked with the Bot by themselves until somebody else could, whose words are the
 * only ones in its notes. Null when nobody did, or when the server gave several accounts the Bot at
 * once, as in a company from before rights per Bot, where any of them may have used it.
 */
export async function firstWithBot(db: Reader, botId: string): Promise<string | null> {
  const record = accessRecord(botId, "");
  const gave = (right: BotRight) => sql`json_extract(${auditEntry.after}, ${`$.${right}`})`;
  const [first, second] = await db
    .select({
      record: auditEntry.subjectId,
      at: min(auditEntry.at),
      server: sql<number>`max(${auditEntry.actorKind} = 'system')`,
    })
    .from(auditEntry)
    .where(
      and(
        eq(auditEntry.subject, BOT_ACCESS),
        sql`substr(${auditEntry.subjectId}, 1, ${record.length}) = ${record}`,
        or(gave("message"), gave("share"), gave("assign")),
      ),
    )
    .groupBy(auditEntry.subjectId)
    .orderBy(min(auditEntry.at))
    .limit(2);
  if (!first || (second && (second.server || Number(second.at) === Number(first.at)))) return null;
  return accessOfRecord(first.record).userId;
}

/** The Bot the person's home opens on, while they may still talk to it. */
export async function readPrimary(db: Reader, userId: string): Promise<string | null> {
  const [chosen] = await db
    .select({ botId: primaryBot.botId })
    .from(primaryBot)
    .where(eq(primaryBot.userId, userId))
    .limit(1);
  if (!chosen) return null;
  return (await readRights(db, userId)).get(chosen.botId)?.message ? chosen.botId : null;
}

async function writePrimaryIn(tx: Tx, userId: string, botId: string | null): Promise<void> {
  if (botId === null) {
    await tx.delete(primaryBot).where(eq(primaryBot.userId, userId));
    return;
  }
  if (!(await readRights(tx, userId)).get(botId)?.message) throw new AccessTargetNotFound();
  await tx
    .insert(primaryBot)
    .values({ userId, botId })
    .onConflictDoUpdate({ target: primaryBot.userId, set: { botId } });
}

/** Keeps the person's own choice of the Bot their home opens on; null leaves none chosen. */
export async function choosePrimary(
  db: Database,
  userId: string,
  botId: string | null,
): Promise<void> {
  await db.transaction((tx) => writePrimaryIn(tx, userId, botId), { behavior: "immediate" });
  accessChanged(db);
}

/**
 * Gives an account what its invitation held, once: `claim` marks the invitation in the same
 * transaction and answers null when it was marked before. What changed since the invitation was made
 * counts as it is now: nobody gives a right they do not have themselves, and a Bot that is gone is
 * left out.
 */
export async function grantInvited(
  db: Database,
  userId: string,
  claim: (tx: Tx) => Promise<{
    invitedBy: string;
    bots: readonly InvitedBot[];
    primaryBot: string | null;
  } | null>,
): Promise<void> {
  const gave = await db.transaction(
    async (tx) => {
      const invited = await claim(tx);
      if (!invited || invited.bots.length === 0) return false;
      const own = await readRights(tx, invited.invitedBy);
      const actor: Actor = { kind: "person", id: invited.invitedBy };
      for (const { botId, rights } of invited.bots) {
        const given = own.has(botId)
          ? commonRights(rights, own.get(botId) ?? NO_RIGHTS)
          : NO_RIGHTS;
        if (hasAnyRight(given)) await writeAccessIn(tx, actor, { userId, botId }, given);
      }
      const first = invited.primaryBot;
      if (first && (await readAccess(tx, userId)).get(first)?.message)
        await writePrimaryIn(tx, userId, first);
      return true;
    },
    { behavior: "immediate" },
  );
  if (gave) accessChanged(db);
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

/** Whom an owner lets read the messaging conversations of which active Bot. */
export async function readChannelReaders(db: Reader): Promise<{ userId: string; botId: string }[]> {
  const known = await readAccess(db, null);
  const rows = await db
    .select({ userId: channelReader.userId, botId: channelReader.botId })
    .from(channelReader)
    .orderBy(channelReader.userId, channelReader.botId);
  return rows.filter(({ botId }) => known.has(botId));
}

const readerRow = ({ userId, botId }: { userId: string; botId: string }) =>
  and(eq(channelReader.userId, userId), eq(channelReader.botId, botId));

/**
 * Whether the person may read what others write to the Bot in messaging apps: an owner, and whoever
 * an owner lets, while they still hold a right on the Bot. Whose words are private is decided per
 * conversation (`company/channel-chats.ts` in packages/api).
 */
export async function mayReadChannels(
  db: Reader,
  target: { userId: string; botId: string },
): Promise<boolean> {
  if (await isOwner(db, target.userId)) return true;
  const rights = (await readAccess(db, target.userId)).get(target.botId);
  if (!rights || !hasAnyRight(rights)) return false;
  return (await db.select().from(channelReader).where(readerRow(target)).limit(1)).length > 0;
}

/**
 * Lets a person read the Bot's messaging conversations, or stops it, with its audit entry, inside
 * the caller's transaction. Only somebody with a right on the Bot can be let. `expected` is what the
 * caller saw. Returns the entry's id, or null when nothing changed.
 */
export async function writeReaderIn(
  tx: Tx,
  actor: Actor,
  target: { userId: string; botId: string },
  allowed: boolean,
  {
    expected,
    undoes = null,
    partOf = null,
    now = Date.now(),
  }: { expected?: boolean; undoes?: string | null; partOf?: string | null; now?: number } = {},
): Promise<string | null> {
  const { userId, botId } = target;
  const held = (await readAccess(tx, userId)).get(botId);
  if (!held || (allowed && !hasAnyRight(held))) throw new AccessTargetNotFound();
  const before =
    (await tx.select().from(channelReader).where(readerRow(target)).limit(1)).length > 0;
  if (expected !== undefined && expected !== before) throw new AccessConflict();
  if (before === allowed) return null;
  const at = await entryMoment(tx, now);
  if (allowed) await tx.insert(channelReader).values({ botId, userId, createdAt: at });
  else await tx.delete(channelReader).where(readerRow(target));
  return recordChange(tx, {
    actor,
    at,
    subject: CHANNEL_READER,
    subjectId: accessRecord(botId, userId),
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
  if (!next.share) await endPartsIn(tx, { userId, botId, at });
  else if (!before.share) await joinOpenTopicsIn(tx, { userId, botId, at });
  // A right given back later does not bring the old choice with it.
  if (!next.message)
    await tx
      .delete(primaryBot)
      .where(and(eq(primaryBot.userId, userId), eq(primaryBot.botId, botId)));
  const entry = await recordChange(tx, {
    actor,
    at,
    subject: BOT_ACCESS,
    subjectId: accessRecord(botId, userId),
    before,
    after: next,
    undoes,
  });
  // Without a right left nothing of the Bot is theirs to read, also once a right comes back.
  if (!hasAnyRight(next)) await writeReaderIn(tx, actor, target, false, { partOf: entry });
  return entry;
}

/**
 * Writes down every right an owner has on the Bots they are about to put words in front of, and
 * answers whether anything was written. Until then the Bot counts only the people who use it, so an
 * owner who never does leaves its notes and its search of past chats to them
 * (`workedWithBySeveral`). Does nothing for anyone who is no owner.
 */
export async function claimAsOwnerIn(
  tx: Tx,
  userId: string,
  botIds: readonly string[],
): Promise<boolean> {
  if (!(await isOwner(tx, userId))) return false;
  const named = await readAccess(tx, userId);
  let wrote = false;
  for (const botId of new Set(botIds)) {
    const rights = named.get(botId);
    if (!rights || sameRights(rights, ALL_RIGHTS)) continue;
    await writeAccessIn(tx, { kind: "person", id: userId }, { userId, botId }, ALL_RIGHTS);
    wrote = true;
  }
  return wrote;
}

/** {@link claimAsOwnerIn} for one Bot, ahead of a turn; the write lock is taken only when needed. */
export async function claimAsOwner(db: Database, userId: string, botId: string): Promise<void> {
  const rights = (await readAccess(db, userId)).get(botId);
  if (!rights || sameRights(rights, ALL_RIGHTS) || !(await isOwner(db, userId))) return;
  const wrote = await db.transaction((tx) => claimAsOwnerIn(tx, userId, [botId]), {
    behavior: "immediate",
  });
  if (wrote) accessChanged(db);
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
      if (decided) return null;
      if ((await solePerson(tx)) === target.userId)
        await takeBotChatIn(tx, target.botId, target.userId);
      return writeAccessIn(tx, actor, target, ALL_RIGHTS);
    },
    { behavior: "immediate" },
  );
  if (wrote) accessChanged(db);
}

const SERVER: Actor = { kind: "system", id: null };

/** What an account that is no owner's keeps on every Bot when a company had no rights per Bot. */
const EARLIER_RIGHTS: BotRights = { ...ALL_RIGHTS, manage: false };

/**
 * Settles access in a company that comes from a version where every account used every Bot and read
 * the same conversations: owners get every right, everyone else all but managing, and each Bot may
 * write to each other one. The first owner keeps the `Bot Chat` and the topics opened until now,
 * which they could read already; the others start conversations of their own.
 */
export async function grantEarlierAccounts(
  db: Database,
): Promise<{ owner: string | null; people: number }> {
  const settled = await db.transaction(
    async (tx) => {
      const accounts = await tx
        .select({ id: user.id, superadmin: user.superadmin })
        .from(user)
        .orderBy(user.createdAt, user.id);
      const owner = accounts.find(({ superadmin }) => superadmin === true)?.id ?? null;
      const people = accounts.length;
      if (owner === null) return { owner, people };
      const bots = [...(await readAccess(tx, null)).keys()];
      for (const botId of bots) {
        for (const { id: userId, superadmin } of accounts)
          await writeAccessIn(
            tx,
            SERVER,
            { userId, botId },
            superadmin === true ? ALL_RIGHTS : EARLIER_RIGHTS,
          );
        await takeBotChatIn(tx, botId, owner);
        for (const to of bots)
          if (to !== botId) await writeLinkIn(tx, SERVER, { from: botId, to }, true);
      }
      return { owner, people };
    },
    { behavior: "immediate" },
  );
  accessChanged(db);
  return settled;
}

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
      const sole = await solePerson(tx);
      for (const botId of open.botIds) {
        const target = { userId: open.userId, botId };
        const partOf = await writeAccessIn(tx, SERVER, target, ALL_RIGHTS);
        if (sole === open.userId) await takeBotChatIn(tx, botId, open.userId);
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
