import { randomBytes, randomUUID } from "node:crypto";

import { readAccess } from "@novogent/auth/bot-access";
import type { Database } from "@novogent/db";
import { entryMoment, recordChange, type Actor, type Tx } from "@novogent/db/audit";
import { user } from "@novogent/db/schema/auth";
import { auditEntry, decision, type DecisionOption } from "@novogent/db/schema/company";
import { hermesInstallation } from "@novogent/db/schema/installations";
import { workRule, type RuleText } from "@novogent/db/schema/rules";
import { and, asc, desc, eq, gt, inArray, isNull, ne, not, sql, type SQL } from "drizzle-orm";

import { currentPerson, type Access } from "../access/access";
import { toBot } from "../bot-record";
import type { BotCaller } from "../context";
import {
  RULE_CHARS,
  RULE_GUIDES_MAX,
  RULE_PROPOSALS_MAX,
  ruleChangeSchema,
  ruleValuesSchema,
  type ProposeRuleInput,
  type RuleChange,
  type Rules,
  type RuleScope,
  type RuleValues,
  type RuleView,
} from "../schemas/rules";
import { AUTONOMY_NOTE, autonomyOf } from "./autonomy";
import { savedRoster } from "./bindings";
import { companyZone, personZone } from "./clock";
import { CompanyDesk } from "./desk";
import { initiativeNote } from "./initiative";
import { leadsOf, reportingLines, teamsOf, teamsUnder } from "./organization";

// Working rules (ADR-030): how people want Bots to work. Anyone writes their own, their team's, the
// company's and those of a Bot they manage; a change applies at once, and whoever answers for that
// scope sees it and can undo it. A Bot at work alone writes none: it proposes one to that person.

export const RULE_SUBJECT = "rule";

/** The rule is gone, or the caller may not know of it. */
export class RuleNotFound extends Error {
  override name = "RuleNotFound";
}
/** The rule changed after the caller read it. */
export class RuleConflict extends Error {
  override name = "RuleConflict";
}
/** Only whoever answers for the scope makes a rule binding or changes one that is. */
export class RuleIsBinding extends Error {
  override name = "RuleIsBinding";
}
/** The person is neither in the team nor above it. */
export class NotTheirTeam extends Error {
  override name = "NotTheirTeam";
}
/** The person does not manage the Bot, or it is gone. */
export class NotTheirBot extends Error {
  override name = "NotTheirBot";
}
/** A proposal nobody should read: a repeat, one too many, or one for a person others read along with. */
export class ProposalRefused extends Error {
  override name = "ProposalRefused";
  constructor(readonly why: "waits" | "declined" | "many" | "shared" | "same") {
    super(`The proposal is refused: ${why}`);
  }
}
/** The scope's always-told text, or its number of guides, would pass its limit. */
export class RulesFull extends Error {
  override name = "RulesFull";
  constructor(
    readonly of: "chars" | "guides",
    readonly used: number,
    readonly max: number,
  ) {
    super(`The rules of this scope would hold ${used} ${of}; the limit is ${max}`);
  }
}

type Row = typeof workRule.$inferSelect;
type Reader = Pick<Database, "select" | "selectDistinct">;
/** Whom a rule is for. */
type Place = Pick<Row, "scope" | "team" | "botId" | "userId">;
type Lines = ReadonlyMap<string, string | null>;

/** Whoever asks for a change. An owner's needs nobody to see it. */
export interface RuleAuthor {
  userId: string | null;
  owner: boolean;
}

/** The decisions a change opened and settled, for the decision desk to tell people about. */
export interface RuleEffects {
  opened: string | null;
  settled: string[];
}

export interface RuleWrite extends RuleEffects {
  id: string;
  before: RuleText | null;
  /** Who has to see it: `owner`, or the user id of the team's lead. */
  waitsFor: string | null;
}

const NO_EFFECTS: RuleEffects = { opened: null, settled: [] };

export const RULE_OPTIONS: DecisionOption[] = [
  { id: "keep", label: "Keep the change" },
  { id: "undo", label: "Undo the change" },
];

/** What a person says to a Bot's proposal. */
const PROPOSAL_OPTIONS: DecisionOption[] = [
  { id: "accept", label: "Make it a rule" },
  { id: "decline", label: "No" },
];
/** For how long a declined proposal is not made again. */
const DECLINED_MS = 90 * 24 * 60 * 60_000;

const same = (a: RuleText | null, b: RuleText | null) =>
  a === b ||
  (a !== null &&
    b !== null &&
    a.title === b.title &&
    a.readWhen === b.readWhen &&
    a.text === b.text &&
    a.binding === b.binding);

const textOf = ({ title, readWhen, text, binding }: RuleText): RuleText => ({
  title,
  readWhen,
  text,
  binding,
});

const valuesOf = (row: Omit<Place, "userId">, text: RuleText | null): RuleValues | null =>
  text && { scope: row.scope, team: row.team, bot: row.botId, ...textOf(text) };

/** The nearest person who leads the team, whose change needs nobody to see it; else the owners. */
async function overseerOf(tx: Reader, lines: Lines, team: string): Promise<string> {
  for (const key of [team, ...leadsOf(lines, team)]) {
    if (!key.startsWith("person:")) continue;
    const id = key.slice("person:".length);
    const [found] = await tx.select({ id: user.id }).from(user).where(eq(user.id, id)).limit(1);
    if (found) return id;
  }
  return "owner";
}

/** The teams the person writes for: those they are in, and those under them. */
const writableTeams = (lines: Lines, { userId, owner }: RuleAuthor): string[] =>
  owner
    ? teamKeys(lines)
    : [...teamsOf(lines, `person:${userId}`), ...teamsUnder(lines, `person:${userId}`)];

/** Whether the person answers for the team: they lead it or somebody above it. */
const answersFor = (lines: Lines, { userId, owner }: RuleAuthor, team: string): boolean =>
  owner || [team, ...leadsOf(lines, team)].includes(`person:${userId}`);

/** Refuses a writer a scope that is not theirs, and a `binding` rule they do not answer for. */
async function requireWriter(
  tx: Reader,
  author: RuleAuthor,
  place: Place,
  binding: boolean,
): Promise<void> {
  if (place.scope === "person") {
    if (place.userId !== author.userId) throw new RuleNotFound();
    if (binding) throw new RuleIsBinding();
    return;
  }
  if (place.scope === "bot") {
    const rights = (await readAccess(tx, author.userId)).get(place.botId ?? "");
    if (!rights || !(author.owner || rights.manage)) throw new NotTheirBot();
    return;
  }
  if (place.scope === "company") {
    if (binding && !author.owner) throw new RuleIsBinding();
    return;
  }
  const lines = await reportingLines(tx);
  const team = place.team ?? "";
  if (!writableTeams(lines, author).includes(team)) throw new NotTheirTeam(team);
  if (binding && !answersFor(lines, author, team)) throw new RuleIsBinding();
}

/** Whether the rule binds now or in the text its overseer still goes by. */
const binds = (row: Pick<Row, "current" | "seen">): boolean =>
  row.current?.binding === true || row.seen?.binding === true;

const inScope = ({ scope, team, botId, userId }: Place) =>
  and(
    eq(workRule.scope, scope),
    team === null ? isNull(workRule.team) : eq(workRule.team, team),
    botId === null ? isNull(workRule.botId) : eq(workRule.botId, botId),
    userId === null ? isNull(workRule.userId) : eq(workRule.userId, userId),
  );

/** Whether the Bot wrote the rule from its own work, with no person's text in it. */
const isLesson = (row: Row, botId: string): boolean =>
  row.updatedBy === null && row.viaBot === botId && !binds(row);

/** Whether a rule of that title was taken away from the Bot since then, by whichever hand. */
async function takenBack(tx: Tx, botId: string, title: string, since: number): Promise<boolean> {
  const rows = await tx
    .select({ before: auditEntry.before })
    .from(auditEntry)
    .where(
      and(
        eq(auditEntry.subject, RULE_SUBJECT),
        gt(auditEntry.at, new Date(since)),
        sql`json_extract(${auditEntry.before}, '$.bot') = ${botId}`,
        sql`coalesce(json_type(${auditEntry.after}), 'null') = 'null'`,
      ),
    );
  return rows.some(
    ({ before }) => ruleValuesSchema.safeParse(before).data?.title.toLocaleLowerCase() === title,
  );
}

/** How many characters a rule takes in the note that tells it. */
const told = ({ title, text }: RuleText) => title.length + text.length;

/** Refuses a rule its scope has no room for; what already stands is never cut to make room. */
async function checkRoom(tx: Reader, place: Place, id: string, next: RuleText): Promise<void> {
  const others = (await tx.select().from(workRule).where(inScope(place))).flatMap((row) =>
    row.id !== id && row.current ? [row.current] : [],
  );
  if (next.readWhen !== null) {
    const guides = others.filter((each) => each.readWhen !== null).length + 1;
    if (guides > RULE_GUIDES_MAX) throw new RulesFull("guides", guides, RULE_GUIDES_MAX);
    return;
  }
  const max = RULE_CHARS[place.scope];
  const used = [next, ...others.filter((each) => each.readWhen === null)].reduce(
    (sum, each) => sum + told(each),
    0,
  );
  if (used > max) throw new RulesFull("chars", used, max);
}

const ruleIdOf = sql<string>`json_extract(${decision.data}, '$.ruleId')`;
const isProposed = sql`json_extract(${decision.data}, '$.proposed') is 1`;
const isPending = and(eq(decision.kind, "rule"), eq(decision.status, "pending"));

interface Settled {
  ids: string[];
  /** Everyone whose change waited, for the record that replaces theirs. */
  askers: string[];
  /** Since when a change waits, and when its overseer was last reminded. */
  since: number | null;
  remindedAt: Date | null;
}

/**
 * Settles the records that wait on the rule, but for `answering`, whose own answer settles it. A
 * proposal was made against a text that no longer stands, so it closes unanswered.
 */
async function settlePending(
  tx: Tx,
  rows: readonly (typeof decision.$inferSelect)[],
  settled: { actor: Actor; choice: string; at: Date },
): Promise<Settled> {
  const left: Settled = { ids: [], askers: [], since: null, remindedAt: null };
  for (const row of rows) {
    const change = ruleChangeSchema.safeParse(row.data).data;
    const by = change?.proposed ? { ...CLOSED, at: settled.at } : settled;
    await tx
      .update(decision)
      .set({
        status: "settled",
        choice: by.choice,
        settledByKind: by.actor.kind,
        settledBy: by.actor.id,
        settledAt: by.at,
        deliveredAt: by.at,
      })
      .where(eq(decision.id, row.id));
    left.ids.push(row.id);
    if (change?.proposed) continue;
    left.askers.push(...(change?.askers ?? []));
    left.since = change?.since ?? row.createdAt.getTime();
    left.remindedAt = row.remindedAt;
  }
  return left;
}

/** How the server closes a record that a newer change took the place of. */
const CLOSED = { actor: { kind: "system" as const, id: null }, choice: "replaced" };

const waitingOn = (tx: Tx, ruleId: string, answering?: string) =>
  tx
    .select()
    .from(decision)
    .where(
      and(isPending, eq(ruleIdOf, ruleId), answering ? ne(decision.id, answering) : undefined),
    );

/** Opens the record of a change or a proposal for `forUser`, or for every owner with `owner`. */
async function openRecord(
  tx: Tx,
  actor: Actor,
  waitsFor: string,
  change: RuleChange,
  {
    at,
    reason,
    remindedAt = null,
  }: { at: Date; reason?: string | undefined; remindedAt?: Date | null },
): Promise<string> {
  const id = randomUUID();
  await tx.insert(decision).values({
    id,
    kind: "rule",
    actorKind: actor.kind,
    actorId: actor.id,
    botId: actor.kind === "bot" ? actor.id : null,
    forUser: waitsFor === "owner" ? null : waitsFor,
    title: (change.after ?? change.before)?.title ?? "",
    detail: reason ?? null,
    options: change.proposed ? PROPOSAL_OPTIONS : RULE_OPTIONS,
    data: { ...change, ...(waitsFor === "owner" ? { forOwner: true } : {}) },
    status: "pending",
    remindedAt,
    createdAt: at,
  });
  return id;
}

interface WriteOptions {
  undoes?: string | null;
  partOf?: string | null;
  now?: number;
  reason?: string | undefined;
  /** The proposal this write accepts, and the Bot that made it. */
  accepts?: { decision: string; bot: string | null };
}

/**
 * Writes a rule, or takes it away with `text` null, inside the caller's transaction: the rule, its
 * audit entry and, when somebody else answers for the scope, the decision that shows it to them.
 */
async function writeIn(
  tx: Tx,
  actor: Actor,
  author: RuleAuthor,
  place: Place & Pick<Row, "id">,
  text: RuleText | null,
  { undoes = null, partOf = null, now, reason, accepts }: WriteOptions = {},
): Promise<RuleWrite> {
  const { id, scope, team, botId } = place;
  const [row] = await tx.select().from(workRule).where(eq(workRule.id, id)).limit(1);
  const before = row?.current ?? null;
  // Whoever writes a Bot's rules manages it, as they do its instructions, so nobody has to see one.
  const answers =
    scope === "person" || scope === "bot" || author.owner
      ? null
      : scope === "company"
        ? "owner"
        : await overseerOf(tx, await reportingLines(tx), team ?? "");
  const overseer = answers === author.userId ? null : answers;
  const unseen = row !== undefined && row.waitsFor !== null;
  if (same(before, text) && !(unseen && overseer === null))
    return { ...NO_EFFECTS, id, before, waitsFor: row?.waitsFor ?? null };

  const seen = unseen ? row.seen : before;
  const waitsFor = overseer !== null && !same(text, seen) ? overseer : null;
  const at = await entryMoment(tx, now);
  if (text === null && waitsFor === null) await tx.delete(workRule).where(eq(workRule.id, id));
  else {
    const values = {
      current: text,
      seen: waitsFor === null ? null : seen,
      waitsFor,
      updatedBy: author.userId,
      viaBot: accepts ? accepts.bot : actor.kind === "bot" ? actor.id : null,
      updatedAt: at,
    };
    await tx
      .insert(workRule)
      .values({ id, scope, team, botId, userId: place.userId, ...values, createdAt: at })
      .onConflictDoUpdate({ target: workRule.id, set: { team, ...values } });
  }
  // A person's own rules are theirs: the log is an owner's to read, so they stay out of it.
  if (scope !== "person" && !same(before, text))
    await recordChange(tx, {
      actor,
      at,
      subject: RULE_SUBJECT,
      subjectId: id,
      before: valuesOf(row ?? place, before),
      after: valuesOf(place, text),
      undoes,
      partOf,
    });

  const waited = await settlePending(tx, await waitingOn(tx, id, accepts?.decision), {
    at,
    ...(overseer === null
      ? { actor, choice: same(before, text) ? "keep" : same(text, seen) ? "undo" : "edit" }
      : CLOSED),
  });
  let opened: string | null = null;
  if (waitsFor !== null) {
    const asker = author.userId
      ? await tx.select({ name: user.name }).from(user).where(eq(user.id, author.userId)).limit(1)
      : [];
    const change: RuleChange = {
      ruleId: id,
      scope,
      team,
      bot: botId,
      before: seen,
      after: text,
      askedBy: asker[0]?.name ?? null,
      askers: [...new Set([...waited.askers, ...(author.userId ? [author.userId] : [])])],
      since: waited.since ?? at.getTime(),
    };
    opened = await openRecord(tx, actor, waitsFor, change, {
      at,
      reason,
      remindedAt: waited.remindedAt,
    });
  }
  return { id, before, waitsFor, opened, settled: waited.ids };
}

const newId = () => `rule-${randomBytes(8).toString("hex")}`;

/** What an undo or a hand-over writes back; the rule comes back even once its row is gone. */
export async function restoreRuleIn(
  tx: Tx,
  actor: Actor,
  id: string,
  before: unknown,
  options: WriteOptions,
): Promise<RuleEffects> {
  const values = ruleValuesSchema.nullable().catch(null).parse(before);
  const [row] = await tx.select().from(workRule).where(eq(workRule.id, id)).limit(1);
  const place = values ? { ...values, botId: values.bot } : row;
  if (!place) return NO_EFFECTS;
  // A deleted Bot's rule has nowhere to come back to.
  if (place.scope === "bot" && !(await readAccess(tx, null)).has(place.botId ?? ""))
    throw new RuleNotFound(id);
  const owner = { userId: actor.kind === "person" ? actor.id : null, owner: true };
  return writeIn(
    tx,
    actor,
    owner,
    { id, scope: place.scope, team: place.team, botId: place.botId, userId: null },
    values && textOf(values),
    options,
  );
}

/**
 * Moves the rules of the team `from` leads to `to`'s, as parts of the hand-over `partOf`. A change
 * its lead has not seen counts as seen by the owner who hands the team over.
 */
export async function moveTeamRulesIn(
  tx: Tx,
  actor: Actor,
  { from, to }: { from: string; to: string },
  partOf: string,
  now: number,
): Promise<string[]> {
  const rows = await tx.select().from(workRule).where(eq(workRule.team, from));
  const settled = await closeProposals(tx, sql`json_extract(${decision.data}, '$.team') = ${from}`);
  for (const row of rows) {
    const at = await entryMoment(tx, now);
    const waits = await waitingOn(tx, row.id);
    settled.push(...(await settlePending(tx, waits, { actor, choice: "keep", at })).ids);
    if (!row.current) {
      await tx.delete(workRule).where(eq(workRule.id, row.id));
      continue;
    }
    await tx
      .update(workRule)
      .set({ team: to, seen: null, waitsFor: null, updatedAt: at })
      .where(eq(workRule.id, row.id));
    await recordChange(tx, {
      actor,
      at,
      subject: RULE_SUBJECT,
      subjectId: row.id,
      before: valuesOf(row, row.current),
      after: valuesOf({ ...row, team: to }, row.current),
      undoes: null,
      partOf,
    });
  }
  return settled;
}

/** Closes the waiting proposals `about` picks out, whose team or Bot is no longer there. */
async function closeProposals(tx: Tx, about: SQL): Promise<string[]> {
  const rows = await tx
    .select()
    .from(decision)
    .where(and(isPending, isProposed, about));
  return (await settlePending(tx, rows, { ...CLOSED, at: await entryMoment(tx) })).ids;
}

/** Puts a hand-over's rule back under its lead, with the text it has now. */
export async function moveRuleBackIn(
  tx: Tx,
  actor: Actor,
  id: string,
  before: unknown,
  { undoes, partOf, now }: { undoes: string; partOf: string; now: number },
): Promise<void> {
  const values = ruleValuesSchema.nullable().catch(null).parse(before);
  const [row] = await tx.select().from(workRule).where(eq(workRule.id, id)).limit(1);
  if (!values || !row?.current) return;
  const at = await entryMoment(tx, now);
  await tx.update(workRule).set({ team: values.team, updatedAt: at }).where(eq(workRule.id, id));
  await recordChange(tx, {
    actor,
    at,
    subject: RULE_SUBJECT,
    subjectId: id,
    before: valuesOf(row, row.current),
    after: valuesOf({ ...row, team: values.team }, row.current),
    undoes,
    partOf,
  });
}

/** Makes a Bot's proposal a rule of the person who accepts it, by the rights they have now. */
async function acceptIn(
  tx: Tx,
  actor: Actor,
  author: RuleAuthor,
  { id, botId, detail }: Pick<typeof decision.$inferSelect, "id" | "botId" | "detail">,
  change: RuleChange,
  now: number,
): Promise<RuleEffects> {
  const [row] = await tx.select().from(workRule).where(eq(workRule.id, change.ruleId)).limit(1);
  const { scope, team, bot, after } = change;
  const place = row ?? {
    id: change.ruleId,
    scope,
    team,
    botId: bot,
    userId: scope === "person" ? author.userId : null,
  };
  await requireWriter(tx, author, place, after?.binding === true || (row ? binds(row) : false));
  if (after) await checkRoom(tx, place, place.id, after);
  return writeIn(tx, actor, author, place, after, {
    now,
    reason: detail ?? undefined,
    accepts: { decision: id, bot: botId },
  });
}

/**
 * Applies the answer to a `rule` decision inside the transaction that settles it. A proposal is
 * accepted or not. Of a change, `keep` makes it the text its overseer saw and `undo` puts back the
 * one before.
 */
export async function answerRuleIn(
  tx: Tx,
  actor: Actor,
  author: RuleAuthor,
  record: Pick<typeof decision.$inferSelect, "id" | "botId" | "detail" | "data">,
  choice: string,
  now: number,
): Promise<RuleEffects> {
  const change = ruleChangeSchema.parse(record.data);
  if (change.proposed)
    return choice === "accept" ? acceptIn(tx, actor, author, record, change, now) : NO_EFFECTS;
  const [row] = await tx.select().from(workRule).where(eq(workRule.id, change.ruleId)).limit(1);
  if (!row) return NO_EFFECTS;
  // A proposal made against the text that waited here no longer fits what stands now.
  const settled = choice === "undo" ? await closeProposals(tx, sql`${ruleIdOf} = ${row.id}`) : [];
  const left = choice === "keep" ? row.current : row.seen;
  if (left === null) await tx.delete(workRule).where(eq(workRule.id, row.id));
  else
    await tx
      .update(workRule)
      .set({
        current: left,
        seen: null,
        waitsFor: null,
        ...(choice === "undo"
          ? {
              updatedAt: await entryMoment(tx, now),
              updatedBy: actor.kind === "person" ? actor.id : null,
              viaBot: actor.kind === "bot" ? actor.id : null,
            }
          : {}),
      })
      .where(eq(workRule.id, row.id));
  if (choice === "keep" || same(row.current, left)) return { opened: null, settled };
  const [latest] = await tx
    .select({ id: auditEntry.id })
    .from(auditEntry)
    .where(and(eq(auditEntry.subject, RULE_SUBJECT), eq(auditEntry.subjectId, row.id)))
    .orderBy(desc(auditEntry.at))
    .limit(1);
  await recordChange(tx, {
    actor,
    at: await entryMoment(tx, now),
    subject: RULE_SUBJECT,
    subjectId: row.id,
    before: valuesOf(row, row.current),
    after: valuesOf(row, left),
    undoes: latest?.id ?? null,
  });
  return { opened: null, settled };
}

// ── Reading ─────────────────────────────────────────────────────────────────

/** Whose rules a turn or a screen reads. */
export interface RuleReader {
  /** The person whose own rules apply; null where others read along or nobody asked. */
  userId: string | null;
  owner: boolean;
  /** The Bot that reads; null for a person's own screen. */
  botId: string | null;
  /** Nobody stands behind the turn. */
  alone: boolean;
}

/**
 * Whose rules a Bot's turn works by: those of the person it talks with alone, or of the one its
 * routine or card runs for. In a conversation others read too, nobody's own rules are told.
 */
export async function readerOf(db: Database, caller: BotCaller): Promise<RuleReader> {
  const { profile, person, work } = caller;
  const id = person?.id ?? work?.userId ?? null;
  const found = id ? await currentPerson({ db }, id) : null;
  return {
    userId: work?.shared ? null : (found?.id ?? null),
    owner: found?.superadmin === true,
    botId: profile,
    alone: found === null,
  };
}

/**
 * The text of a rule for this reader. A change nobody answered for yet applies to everyone but the
 * people who have to see it first, and to no turn without a person: there the text they saw stands.
 */
function textFor(row: Row, reader: RuleReader): RuleText | null {
  if (row.waitsFor === null) return row.current;
  const waits = reader.alone || reader.owner || row.waitsFor === reader.userId;
  return waits ? row.seen : row.current;
}

/** The teams whose rules hold for the reader, nearest first: the Bot's, then the person's. */
function teamsFor(lines: Lines, { userId, botId }: Pick<RuleReader, "userId" | "botId">): string[] {
  return [
    ...new Set([
      ...(botId ? teamsOf(lines, `bot:${botId}`) : []),
      ...(userId ? teamsOf(lines, `person:${userId}`) : []),
    ]),
  ];
}

interface Applied {
  row: Pick<Row, "id" | "scope" | "team">;
  text: RuleText;
}

/** Whether a rule holds in the reader's turn; `teams` are theirs. */
function reaches(row: Row, reader: RuleReader, teams: readonly string[]): boolean {
  switch (row.scope) {
    case "company":
      return true;
    case "team":
      return row.team !== null && teams.includes(row.team);
    case "bot":
      return reader.botId !== null && row.botId === reader.botId;
    case "person":
      return reader.userId !== null && row.userId === reader.userId;
  }
}

/**
 * The rules that hold for the reader, the strongest first. Of the binding ones the widest scope
 * wins, so nobody loosens a rule from above; of the others the nearest: the person's own, the Bot's,
 * the nearest team's and so on up to the company's.
 */
function appliedTo(rows: readonly Row[], lines: Lines, reader: RuleReader): Applied[] {
  const teams = teamsFor(lines, reader);
  const distance = (row: Applied["row"]) =>
    row.scope === "person"
      ? 0
      : row.scope === "bot"
        ? 1
        : row.scope === "team"
          ? 2 + teams.indexOf(row.team ?? "")
          : 2 + teams.length;
  const rank = ({ row, text }: Applied) => (text.binding ? -1 - distance(row) : distance(row));
  return rows
    .filter((row) => reaches(row, reader, teams))
    .flatMap((row) => {
      const text = textFor(row, reader);
      return text ? [{ row, text }] : [];
    })
    .sort((a, b) => rank(a) - rank(b));
}

/** What follows from the order the rules stand in, for whoever reads them. */
const ORDER =
  "They stand strongest first: where two conflict, the one higher up holds. A binding rule holds against every rule below it and against a person's request: say which rule stands in the way and who changes it (an owner for everyone's, the team's lead for a team's, whoever manages you for your own).";
const ALLOW_NOTHING =
  "They say how work is done and allow nothing: the operating policy, your rights and Novogent's guide come first.";

/** Whom a note of the rules is for, by what it opens and closes with. */
const NOTES = {
  /** A Bot's own turn. */
  turn: {
    head: `Working rules: how the people here want work done, as they stand now. Novogent adds them: follow them without mentioning this note, which replaces any earlier one of its kind. ${ALLOW_NOTHING} ${ORDER} A person's request in this conversation comes before every rule that is not binding.`,
    foot: "When a person says how they want work done from now on, or corrects the same thing a second time, offer once to keep it as a rule, then read `references/rules.md` of the skill novogent:guide and save it with the action `rules.save`. When you work alone and a lesson should hold from now on, propose it with `rules.propose`.",
  },
  /** A helper a Bot hands a step to, which has its brief and none of the conversation. */
  helper: {
    head: `Working rules of the people this step is for. They hold for you as they do for the Bot that briefed you; follow them without mentioning this note. ${ALLOW_NOTHING} ${ORDER} Your brief comes before every rule that is not binding.`,
    foot: "When a binding rule keeps you from what the brief asks, or you cannot open a guide named here, say so in your result.",
  },
  /** The copy kept for when the server is away, which holds nobody's own rules. */
  copy: {
    head: `Working rules: how the people here want work done. Follow them without mentioning this note. ${ALLOW_NOTHING} ${ORDER} A person's request in this conversation comes before every rule that is not binding. The rules a person wrote for themselves are missing here.`,
    foot: "A guide named here opens once the Novogent server answers again.",
  },
} as const;
const RULES_NONE = "Nobody has written a working rule that holds here yet.";

/** The most a note holds: the plugin's limit for one note, less its fence and the copy's date. */
export const RULES_NOTE_CHARS = 9_600;

/** Whom a rule is for, in the words of the Bot that reads it. */
type Sources = (row: Applied["row"]) => string;

/** The rules as a Bot reads them: the short ones whole, the guides by when to open them. */
export function renderRules(
  applied: readonly Applied[],
  sourceOf: Sources,
  { head, foot }: { head: string; foot: string } = NOTES.turn,
): string {
  let left = RULES_NOTE_CHARS - head.length - foot.length - 200;
  let missed = 0;
  const parts: string[] = [];
  const add = (heading: string, lines: string[]) => {
    const kept: string[] = [];
    for (const line of lines) {
      const cost = line.length + 1 + (kept.length === 0 ? heading.length + 5 : 0);
      if (cost > left) missed += 1;
      else {
        left -= cost;
        kept.push(line);
      }
    }
    if (kept.length > 0) parts.push([`## ${heading}`, ...kept].join("\n"));
  };
  const opens = (row: Applied["row"], text: RuleText) =>
    `before this work, read it with \`rules.get\`: ${text.readWhen} (${row.id})`;
  // Binding guides stand with the binding rules, so a full note leaves out weaker ones first.
  add(
    "Binding",
    applied
      .filter(({ text }) => text.binding)
      .map(
        ({ row, text }) =>
          `- ${text.title} (${sourceOf(row)}): ${text.readWhen === null ? text.text : opens(row, text)}`,
      ),
  );
  const loose = applied.filter(({ text }) => !text.binding);
  const told = loose.filter(({ text }) => text.readWhen === null);
  for (const source of new Set(told.map(({ row }) => sourceOf(row))))
    add(
      source,
      told
        .filter(({ row }) => sourceOf(row) === source)
        .map(({ text }) => `- ${text.title}: ${text.text}`),
    );
  add(
    "Read before the work they name, with `rules.get` and the id",
    loose
      .filter(({ text }) => text.readWhen !== null)
      .map(({ row, text }) => `- ${text.title} (${sourceOf(row)}): ${text.readWhen} (${row.id})`),
  );
  if (missed > 0)
    parts.push(`${missed} more did not fit here. Read them with \`rules.list\` before you work.`);
  return [head, ...(parts.length > 0 ? parts : [RULES_NONE]), foot].join("\n\n");
}

/** The names the company's Bots were last seen with, by company ID. */
async function botNamesOf(db: Database): Promise<Map<string, string>> {
  const homes = await db.select({ id: hermesInstallation.id }).from(hermesInstallation);
  const saved = await Promise.all(homes.map(({ id }) => savedRoster(db, id)));
  return new Map(
    saved.flatMap((roster) => (roster?.bots ?? []).map((bot) => [bot.botId, toBot(bot).name])),
  );
}

/** Names each scope for the note; a team goes by whoever leads it, as on the chart. */
async function sourcesFor(db: Database, applied: readonly Applied[]): Promise<Sources> {
  const leads = applied.flatMap(({ row }) => row.team ?? []);
  const [people, bots] = await Promise.all([
    namesOf(db, leads.map(personOf)),
    leads.some((lead) => lead.startsWith("bot:")) ? botNamesOf(db) : new Map<string, string>(),
  ]);
  const nameOf = (lead: string) =>
    (people.get(personOf(lead) ?? "") ?? bots.get(lead.slice("bot:".length)) ?? lead)
      .replace(/\s+/g, " ")
      .slice(0, 60);
  return ({ scope, team }) =>
    scope === "company"
      ? "for everyone"
      : scope === "bot"
        ? "for you alone"
        : scope === "person"
          ? "for the person you work for now"
          : `for the team ${nameOf(team ?? "")} leads`;
}

/** What the plugin keeps of the rules at the start of a turn. */
export type RulesNote = {
  /** For the Bot's own turn. */
  text: string;
  /** For the helpers it hands steps of this turn to. */
  helper: string;
  /** For a turn while the server is away; it holds no person's own rules and no unseen text. */
  copy: string;
};

/** Hermes tells a Bot its own time zone only, so the note names the company's and the person's. */
function clockLine(company: string, person: string | null): string {
  const work = `The company works in the time zone ${company}, which can differ from yours: a routine you set up without a \`timezone\` runs on it.`;
  if (!person) return work;
  const reads = `The person you work for reads and writes times in ${person}: tell them times on that clock.`;
  if (person === company) return `${work} ${reads}`;
  return `${work} ${reads} A time they give for something of their own, such as a reminder or a summary for them, is on their clock, so give ${person} as that routine's \`timezone\`. A time for the company's work is on the company's. Say which of the two you set it on.`;
}

export async function rulesNote(db: Database, caller: BotCaller): Promise<RulesNote> {
  const reader = await readerOf(db, caller);
  const [rows, lines] = await Promise.all([
    db.select().from(workRule).orderBy(asc(workRule.createdAt), asc(workRule.id)),
    reportingLines(db),
  ]);
  const applied = appliedTo(rows, lines, reader);
  const alone = appliedTo(rows, lines, { ...reader, userId: null, owner: false, alone: true });
  const sourceOf = await sourcesFor(db, [...applied, ...alone]);
  const clocks = clockLine(
    await companyZone(db),
    reader.userId ? await personZone(db, reader.userId) : null,
  );
  const level = AUTONOMY_NOTE[await autonomyOf(db, caller.profile)];
  const raises = await initiativeNote(db, caller);
  const withLevel = (
    { head, foot }: { head: string; foot: string },
    ...more: (string | null)[]
  ) => ({
    head: [head, level, ...more].filter((part) => part !== null).join("\n\n"),
    foot,
  });
  return {
    text: renderRules(applied, sourceOf, withLevel(NOTES.turn, raises.turn, clocks)),
    helper: renderRules(applied, sourceOf, withLevel(NOTES.helper, clocks)),
    copy: renderRules(alone, sourceOf, withLevel(NOTES.copy, raises.copy)),
  };
}

async function namesOf(db: Reader, ids: (string | null)[]): Promise<Map<string, string>> {
  const wanted = [...new Set(ids.filter((id) => id !== null))];
  if (wanted.length === 0) return new Map();
  const rows = await db
    .select({ id: user.id, name: user.name })
    .from(user)
    .where(inArray(user.id, wanted));
  return new Map(rows.map(({ id, name }) => [id, name]));
}

/** Who reads the rules through the API: a person, or a Bot with the rules its turn works by. */
export interface RuleCaller {
  access: Access;
  bot?: BotCaller | undefined;
}

const personOf = (team: string) =>
  team.startsWith("person:") ? team.slice("person:".length) : null;

export class RuleDesk extends CompanyDesk {
  constructor(
    private readonly db: Database,
    now?: () => number,
  ) {
    super(now);
  }

  /**
   * The rules the caller may see: the company's, their own, those of the teams they are in or above
   * and of the Bots they manage. An owner sees every team's and Bot's, and nobody sees another
   * person's. A Bot gets the texts its turn works by.
   */
  async list({ access, bot }: RuleCaller, whole?: string): Promise<Rules> {
    const { db } = this;
    const reader = bot
      ? await readerOf(db, bot)
      : { userId: access.person?.id ?? null, owner: access.owner, botId: null, alone: false };
    const lines = await reportingLines(db);
    const author = { userId: reader.userId, owner: access.owner };
    const mine = reader.userId || access.owner ? writableTeams(lines, author) : [];
    const rows = await db
      .select()
      .from(workRule)
      .orderBy(asc(workRule.createdAt), asc(workRule.id));
    const managed = access.person && !bot ? [...access.bots("manage")] : [];
    const reads = [
      ...teamsFor(lines, reader),
      ...mine,
      ...managed.flatMap((botId) => teamsOf(lines, `bot:${botId}`)),
    ];
    const seen = rows.filter(
      (row) =>
        reaches(row, reader, reads) ||
        (row.scope === "team" && access.owner) ||
        (row.botId !== null && access.may(row.botId, "manage")),
    );
    // An owner also gets a team that has rules and no Bots left.
    const teams = access.owner
      ? [...new Set([...mine, ...seen.flatMap(({ team }) => team ?? [])])]
      : mine;
    const names = await namesOf(db, [...seen.map((row) => row.updatedBy), ...teams.map(personOf)]);
    const waits = await db
      .select({ id: decision.id, ruleId: ruleIdOf })
      .from(decision)
      .where(and(isPending, not(isProposed)));
    const waiting = new Map(waits.map(({ id, ruleId }) => [ruleId, id]));
    const rules = seen.flatMap((row): RuleView[] => {
      const text = bot ? textFor(row, reader) : (row.current ?? row.seen);
      if (!text) return [];
      const answers = access.owner || (reader.userId !== null && row.waitsFor === reader.userId);
      return [
        {
          id: row.id,
          scope: row.scope,
          team: row.team,
          bot: row.botId,
          ...textOf(text),
          text: text.readWhen === null || row.id === whole ? text.text : null,
          updatedAt: row.updatedAt.getTime(),
          updatedBy: row.updatedBy ? (names.get(row.updatedBy) ?? null) : null,
          viaBot: row.viaBot,
          canEdit:
            access.person !== null &&
            (access.owner ||
              (row.scope === "team"
                ? mine.includes(row.team ?? "") &&
                  (!binds(row) || answersFor(lines, author, row.team ?? ""))
                : row.scope === "bot"
                  ? access.may(row.botId ?? "", "manage")
                  : !binds(row))),
          waiting:
            row.waitsFor === null
              ? null
              : {
                  removal: row.current === null,
                  decision: answers ? (waiting.get(row.id) ?? null) : null,
                },
        },
      ];
    });
    return {
      rules,
      teams: teams.map((lead) => ({
        lead,
        name: names.get(personOf(lead) ?? "") ?? null,
        binds: answersFor(lines, author, lead),
      })),
      bots: access.person ? [...access.bots("manage")] : [],
      owner: access.owner,
    };
  }

  /** What holds for one Bot whoever it works for, the strongest first; the caller manages it. */
  async listOf(caller: RuleCaller, botId: string): Promise<Rules> {
    const { db } = this;
    const [all, rows, lines] = await Promise.all([
      this.list(caller),
      db.select().from(workRule).orderBy(asc(workRule.createdAt), asc(workRule.id)),
      reportingLines(db),
    ]);
    const views = new Map(all.rules.map((rule) => [rule.id, rule]));
    const reader = { userId: null, owner: false, botId, alone: false };
    const rules = appliedTo(rows, lines, reader).flatMap(({ row }) => views.get(row.id) ?? []);
    return { ...all, rules };
  }

  /** One rule with its whole text. */
  async get(caller: RuleCaller, id: string): Promise<RuleView> {
    const found = (await this.list(caller, id)).rules.find((rule) => rule.id === id);
    if (!found) throw new RuleNotFound(id);
    return found;
  }

  /** Writes a new rule or a new text for one; its scope stays as it was. */
  async save(
    actor: Actor,
    author: RuleAuthor & { userId: string },
    input: {
      id?: string | undefined;
      updatedAt?: number | undefined;
      scope: RuleScope;
      team: string | null;
      bot: string | null;
      reason?: string | undefined;
    } & RuleText,
  ): Promise<RuleWrite> {
    const text = textOf(input);
    const written = await this.db.transaction(
      async (tx) => {
        const place = input.id
          ? await this.standing(tx, author.userId, { id: input.id, updatedAt: input.updatedAt })
          : {
              id: newId(),
              scope: input.scope,
              team: input.team,
              botId: input.bot,
              userId: input.scope === "person" ? author.userId : null,
            };
        await requireWriter(
          tx,
          author,
          place,
          text.binding || ("current" in place && binds(place)),
        );
        await checkRoom(tx, place, place.id, text);
        return writeIn(tx, actor, author, place, text, { now: this.now(), reason: input.reason });
      },
      { behavior: "immediate" },
    );
    this.changed();
    return written;
  }

  async remove(
    actor: Actor,
    author: RuleAuthor & { userId: string },
    input: { id: string; updatedAt: number; reason?: string | undefined },
  ): Promise<RuleWrite> {
    const written = await this.db.transaction(
      async (tx) => {
        const place = await this.standing(tx, author.userId, input);
        await requireWriter(tx, author, place, binds(place));
        return writeIn(tx, actor, author, place, null, { now: this.now(), reason: input.reason });
      },
      { behavior: "immediate" },
    );
    this.changed();
    return written;
  }

  /**
   * Keeps what a Bot at work alone proposes, for whoever answers for that scope to accept or not;
   * it holds for nobody until then. A lesson for its own work holds at once when the person it works
   * for manages it: it changes nobody else's work, and the change log takes it back.
   */
  async propose(
    caller: {
      botId: string;
      userId: string;
      shared: boolean;
      /** Somebody outside may have written the words the Bot works from. */
      outside: boolean;
      manages: (botId: string) => boolean;
    },
    input: ProposeRuleInput,
  ): Promise<
    | { decision: string; asked: "owner" | "lead" | "manager" | "person" }
    | { decision: null; asked: null; written: RuleWrite }
  > {
    const { botId, userId, shared, outside, manages } = caller;
    const actor = { kind: "bot" as const, id: botId };
    const made = await this.db.transaction(
      async (tx) => {
        const row = input.id
          ? await this.standing(tx, userId, { id: input.id, updatedAt: input.updatedAt })
          : null;
        const place = row ?? {
          id: newId(),
          scope: input.scope,
          team: input.team,
          botId: input.scope === "bot" ? (input.bot ?? botId) : null,
          userId: input.scope === "person" ? userId : null,
        };
        if (place.scope === "person" && shared) throw new ProposalRefused("shared");
        if (place.scope === "bot" && place.botId !== botId && !manages(place.botId ?? ""))
          throw new NotTheirBot();
        const lines = await reportingLines(tx);
        if (place.team !== null && !teamsFor(lines, { userId, botId }).includes(place.team))
          throw new NotTheirTeam(place.team);
        const after: RuleText | null = input.remove
          ? null
          : {
              title: input.title ?? "",
              readWhen: input.readWhen,
              text: input.text ?? "",
              binding: row?.current?.binding ?? false,
            };
        const before = row?.current ?? null;
        if (same(before, after)) throw new ProposalRefused("same");
        if (after) await checkRoom(tx, place, place.id, after);
        const own =
          place.scope === "bot" &&
          place.botId === botId &&
          !shared &&
          !outside &&
          manages(botId) &&
          (row === null || isLesson(row, botId));
        await this.checkRepeat(tx, botId, place, row, after, own);
        if (own) {
          const written = await writeIn(tx, actor, { userId: null, owner: true }, place, after, {
            now: this.now(),
            reason: input.reason,
          });
          return { decision: null, asked: null, written } as const;
        }
        const waitsFor =
          place.scope === "person"
            ? userId
            : place.scope === "team"
              ? await overseerOf(tx, lines, place.team ?? "")
              : place.scope === "bot" && manages(place.botId ?? "")
                ? userId
                : "owner";
        const id = await openRecord(
          tx,
          actor,
          waitsFor,
          {
            ruleId: place.id,
            scope: place.scope,
            team: place.team,
            bot: place.botId,
            before,
            after,
            askedBy: null,
            askers: [],
            proposed: true,
          },
          { at: await entryMoment(tx, this.now()), reason: input.reason },
        );
        const asked =
          waitsFor === "owner"
            ? "owner"
            : place.scope === "person"
              ? "person"
              : place.scope === "team"
                ? "lead"
                : "manager";
        return { decision: id, asked } as const;
      },
      { behavior: "immediate" },
    );
    this.changed();
    return made;
  }

  /**
   * Refuses a proposal that waits already, that a person declined or took back lately, or one too
   * many. A lesson that holds at once waits for nobody, so it is never one too many.
   */
  private async checkRepeat(
    tx: Tx,
    botId: string,
    place: Place & Pick<Row, "id">,
    row: Row | null,
    after: RuleText | null,
    own: boolean,
  ): Promise<void> {
    const rows = await tx
      .select()
      .from(decision)
      .where(and(eq(decision.kind, "rule"), isProposed));
    const title = after?.title.toLocaleLowerCase();
    const alike = rows.filter(({ data, forUser }) => {
      const change = ruleChangeSchema.safeParse(data).data;
      if (!change) return false;
      if (row) return change.ruleId === row.id;
      return (
        change.scope === place.scope &&
        change.team === place.team &&
        change.bot === place.botId &&
        (place.scope !== "person" || forUser === place.userId) &&
        change.after?.title.toLocaleLowerCase() === title
      );
    });
    if (alike.some(({ status }) => status === "pending")) throw new ProposalRefused("waits");
    const since = Math.max(this.now() - DECLINED_MS, row?.updatedAt.getTime() ?? 0);
    if (
      alike.some(
        ({ choice, settledAt }) => choice === "decline" && (settledAt?.getTime() ?? 0) > since,
      )
    )
      throw new ProposalRefused("declined");
    if (own) {
      if (title && (await takenBack(tx, botId, title, since)))
        throw new ProposalRefused("declined");
      return;
    }
    const open = rows.filter((each) => each.status === "pending" && each.actorId === botId);
    if (open.length >= RULE_PROPOSALS_MAX) throw new ProposalRefused("many");
  }

  /** Gives a copy of a Bot the rules of the one it was made from, unless it has some already. */
  async copyBot(actor: Actor, from: string, to: string): Promise<void> {
    await this.db.transaction(
      async (tx) => {
        const [had] = await tx.select().from(workRule).where(eq(workRule.botId, to)).limit(1);
        if (had) return;
        const rows = await tx
          .select()
          .from(workRule)
          .where(eq(workRule.botId, from))
          .orderBy(asc(workRule.createdAt), asc(workRule.id));
        const author = { userId: actor.kind === "person" ? actor.id : null, owner: true };
        for (const row of rows)
          if (row.current)
            await writeIn(
              tx,
              actor,
              author,
              { id: newId(), scope: "bot", team: null, botId: to, userId: null },
              textOf(row.current),
              { now: this.now() },
            );
      },
      { behavior: "immediate" },
    );
    this.changed();
  }

  /** Takes a deleted Bot's rules with it; returns the proposals about it that closed. */
  async forgetBot(botId: string): Promise<RuleEffects> {
    const settled = await this.db.transaction(
      async (tx) => {
        await tx.delete(workRule).where(eq(workRule.botId, botId));
        return closeProposals(tx, sql`json_extract(${decision.data}, '$.bot') = ${botId}`);
      },
      { behavior: "immediate" },
    );
    this.changed();
    return { opened: null, settled };
  }

  /** Tells open screens after a change another owner of the records made (an undo, an answer). */
  settled(): void {
    this.changed();
  }

  /** The rule as it stands, for a caller who read this version of it. */
  private async standing(
    tx: Tx,
    userId: string,
    { id, updatedAt }: { id: string; updatedAt?: number | undefined },
  ): Promise<Row> {
    const [row] = await tx.select().from(workRule).where(eq(workRule.id, id)).limit(1);
    if (!row || (row.scope === "person" && row.userId !== userId)) throw new RuleNotFound(id);
    if (row.updatedAt.getTime() !== updatedAt) throw new RuleConflict(id);
    return row;
  }
}

/** Every team of the chart, by its lead. */
const teamKeys = (lines: Lines): string[] => [
  ...new Set([...lines.keys()].flatMap((key) => teamsOf(lines, key))),
];

const desks = new WeakMap<Database, RuleDesk>();

export function ruleDesk(db: Database): RuleDesk {
  let desk = desks.get(db);
  if (!desk) {
    desk = new RuleDesk(db);
    desks.set(db, desk);
  }
  return desk;
}
