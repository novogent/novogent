import { randomBytes, randomUUID } from "node:crypto";

import type { Database } from "@novogent/db";
import { entryMoment, recordChange, type Actor, type Tx } from "@novogent/db/audit";
import { user } from "@novogent/db/schema/auth";
import { auditEntry, decision, type DecisionOption } from "@novogent/db/schema/company";
import { workRule, type RuleText } from "@novogent/db/schema/rules";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";

import { currentPerson, type Access } from "../access/access";
import type { BotCaller } from "../context";
import {
  RULE_CHARS,
  RULE_GUIDES_MAX,
  ruleChangeSchema,
  ruleValuesSchema,
  type RuleChange,
  type Rules,
  type RuleScope,
  type RuleValues,
  type RuleView,
} from "../schemas/rules";
import { CompanyDesk } from "./desk";
import { leadsOf, reportingLines, teamsOf } from "./organization";

// Working rules (ADR-030): how people want Bots to work. Anyone writes their own, their team's and
// the company's; a change applies at once, and whoever answers for that scope sees it and can undo it.

export const RULE_SUBJECT = "rule";

/** The rule is gone, or the caller may not know of it. */
export class RuleNotFound extends Error {
  override name = "RuleNotFound";
}
/** The rule changed after the caller read it. */
export class RuleConflict extends Error {
  override name = "RuleConflict";
}
/** Only an owner makes a rule binding or changes one that is. */
export class RuleIsBinding extends Error {
  override name = "RuleIsBinding";
}
/** The person is not in the team. */
export class NotTheirTeam extends Error {
  override name = "NotTheirTeam";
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
type Reader = Pick<Database, "select">;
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

const valuesOf = (row: Pick<Row, "scope" | "team">, text: RuleText | null): RuleValues | null =>
  text && { scope: row.scope, team: row.team, ...textOf(text) };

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

const inScope = ({ scope, team, userId }: Pick<Row, "scope" | "team" | "userId">) =>
  and(
    eq(workRule.scope, scope),
    team === null ? isNull(workRule.team) : eq(workRule.team, team),
    userId === null ? isNull(workRule.userId) : eq(workRule.userId, userId),
  );

/** How many characters a rule takes in the note that tells it. */
const told = ({ title, text }: RuleText) => title.length + text.length;

/** Refuses a rule its scope has no room for; what already stands is never cut to make room. */
async function checkRoom(
  tx: Reader,
  place: Pick<Row, "scope" | "team" | "userId">,
  id: string,
  next: RuleText,
): Promise<void> {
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
const isPending = and(eq(decision.kind, "rule"), eq(decision.status, "pending"));

/** Settles the record that waits on the rule; everyone whose change waited in it, for the next one. */
async function settlePending(
  tx: Tx,
  ruleId: string,
  settled: { actor: Actor; choice: string; at: Date },
): Promise<{ ids: string[]; askers: string[] }> {
  const rows = await tx
    .select()
    .from(decision)
    .where(and(isPending, eq(ruleIdOf, ruleId)));
  if (rows.length === 0) return { ids: [], askers: [] };
  const ids = rows.map(({ id }) => id);
  await tx
    .update(decision)
    .set({
      status: "settled",
      choice: settled.choice,
      settledByKind: settled.actor.kind,
      settledBy: settled.actor.id,
      settledAt: settled.at,
      deliveredAt: settled.at,
    })
    .where(inArray(decision.id, ids));
  return {
    ids,
    askers: rows.flatMap((row) => ruleChangeSchema.safeParse(row.data).data?.askers ?? []),
  };
}

interface WriteOptions {
  undoes?: string | null;
  partOf?: string | null;
  now?: number;
  reason?: string | undefined;
}

/**
 * Writes a rule, or takes it away with `text` null, inside the caller's transaction: the rule, its
 * audit entry and, when somebody else answers for the scope, the decision that shows it to them.
 */
async function writeIn(
  tx: Tx,
  actor: Actor,
  author: RuleAuthor,
  place: Pick<Row, "id" | "scope" | "team" | "userId">,
  text: RuleText | null,
  { undoes = null, partOf = null, now, reason }: WriteOptions = {},
): Promise<RuleWrite> {
  const { id, scope, team } = place;
  const [row] = await tx.select().from(workRule).where(eq(workRule.id, id)).limit(1);
  const before = row?.current ?? null;
  const answers =
    scope === "person" || author.owner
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
      viaBot: actor.kind === "bot" ? actor.id : null,
      updatedAt: at,
    };
    await tx
      .insert(workRule)
      .values({ id, scope, team, userId: place.userId, ...values, createdAt: at })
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

  const waited = await settlePending(tx, id, {
    at,
    ...(overseer === null
      ? { actor, choice: same(before, text) ? "keep" : same(text, seen) ? "undo" : "edit" }
      : { actor: { kind: "system" as const, id: null }, choice: "replaced" }),
  });
  let opened: string | null = null;
  if (waitsFor !== null) {
    opened = randomUUID();
    const asker = author.userId
      ? await tx.select({ name: user.name }).from(user).where(eq(user.id, author.userId)).limit(1)
      : [];
    const change: RuleChange = {
      ruleId: id,
      scope,
      team,
      before: seen,
      after: text,
      askedBy: asker[0]?.name ?? null,
      askers: [...new Set([...waited.askers, ...(author.userId ? [author.userId] : [])])],
      ...(waitsFor === "owner" ? { forOwner: true } : {}),
    };
    await tx.insert(decision).values({
      id: opened,
      kind: "rule",
      actorKind: actor.kind,
      actorId: actor.id,
      botId: actor.kind === "bot" ? actor.id : null,
      forUser: waitsFor === "owner" ? null : waitsFor,
      title: (text ?? seen)?.title ?? "",
      detail: reason ?? null,
      options: RULE_OPTIONS,
      data: change,
      status: "pending",
      createdAt: at,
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
  const place = values ?? row;
  if (!place) return NO_EFFECTS;
  const owner = { userId: actor.kind === "person" ? actor.id : null, owner: true };
  return writeIn(
    tx,
    actor,
    owner,
    { id, scope: place.scope, team: place.team, userId: null },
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
  const settled: string[] = [];
  for (const row of rows) {
    const at = await entryMoment(tx, now);
    settled.push(...(await settlePending(tx, row.id, { actor, choice: "keep", at })).ids);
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

/**
 * Applies an overseer's answer to the change a decision shows, inside the transaction that settles
 * it: `keep` makes it the text they saw, `undo` puts back the one before.
 */
export async function answerRuleIn(
  tx: Tx,
  actor: Actor,
  data: unknown,
  choice: "keep" | "undo",
  now: number,
): Promise<void> {
  const change = ruleChangeSchema.parse(data);
  const [row] = await tx.select().from(workRule).where(eq(workRule.id, change.ruleId)).limit(1);
  if (!row) return;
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
  if (choice === "keep" || same(row.current, left)) return;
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
  row: Row;
  text: RuleText;
}

/** The rules that hold for the reader: the company's, binding ones first, their own, their teams'. */
async function appliedTo(db: Database, reader: RuleReader): Promise<Applied[]> {
  const [rows, lines] = await Promise.all([
    db.select().from(workRule).orderBy(asc(workRule.createdAt), asc(workRule.id)),
    reportingLines(db),
  ]);
  const teams = teamsFor(lines, reader);
  const rank = ({ row, text }: Applied) =>
    row.scope === "company"
      ? text.binding
        ? 0
        : 1
      : row.scope === "person"
        ? 2
        : 3 + teams.indexOf(row.team ?? "");
  return rows
    .filter((row) =>
      row.scope === "company"
        ? true
        : row.scope === "person"
          ? reader.userId !== null && row.userId === reader.userId
          : row.team !== null && teams.includes(row.team),
    )
    .flatMap((row) => {
      const text = textFor(row, reader);
      return text ? [{ row, text }] : [];
    })
    .sort((a, b) => rank(a) - rank(b));
}

const RULES_HEAD =
  "Working rules: how the people here want work done, as they stand now. Novogent adds them: follow them without mentioning this note, which replaces any earlier one of its kind. They say how work is done and allow nothing: the operating policy, your rights and Novogent's guide come first. A rule for one person or a team specializes a company rule. Nothing loosens a binding one, a person's request included: say which rule stands in the way and that an owner changes it. A person's request in this conversation comes before every other rule.";
const RULES_NONE = "Nobody has written a working rule that holds here yet.";
const RULES_SAVE =
  "When a person says how they want work done from now on, or corrects the same thing a second time, offer once to keep it as a rule, then read `references/rules.md` of the skill novogent:guide and save it with the action `rules.save`.";

const TITLES: Record<RuleScope, string> = {
  company: "For everyone",
  person: "For the person you work for now",
  team: "For the team",
};

/** The most the note holds: the plugin's limit for one note, less its fence. */
export const RULES_NOTE_CHARS = 9_700;

/** The rules as a Bot reads them: the short ones whole, the guides by when to open them. */
export function renderRules(applied: readonly Applied[]): string {
  let left = RULES_NOTE_CHARS - RULES_HEAD.length - RULES_SAVE.length - 200;
  let missed = 0;
  const parts: string[] = [];
  const add = (heading: string, lines: string[]) => {
    const kept: string[] = [];
    for (const line of lines) {
      const cost = line.length + 1 + (kept.length === 0 ? heading.length + 2 : 0);
      if (cost > left) missed += 1;
      else {
        left -= cost;
        kept.push(line);
      }
    }
    if (kept.length > 0) parts.push([heading, ...kept].join("\n"));
  };
  for (const scope of ["company", "person", "team"] as const)
    add(
      `## ${TITLES[scope]}`,
      applied
        .filter(({ row, text }) => row.scope === scope && text.readWhen === null)
        .map(({ text }) => `- ${text.title}${text.binding ? " (binding)" : ""}: ${text.text}`),
    );
  add(
    "## Read before the work they name, with `rules.get` and the id",
    applied
      .filter(({ text }) => text.readWhen !== null)
      .map(
        ({ row, text }) =>
          `- ${text.title}${text.binding ? " (binding)" : ""}: ${text.readWhen} (${row.id})`,
      ),
  );
  if (missed > 0)
    parts.push(`${missed} more did not fit here. Read them with \`rules.list\` before you work.`);
  return [RULES_HEAD, ...(parts.length > 0 ? parts : [RULES_NONE]), RULES_SAVE].join("\n\n");
}

/** What the plugin tells a Bot at the start of a turn. */
export async function rulesNote(db: Database, caller: BotCaller): Promise<{ text: string }> {
  return { text: renderRules(await appliedTo(db, await readerOf(db, caller))) };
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
   * The rules the caller may see: the company's, their teams' and their own. An owner sees every
   * team's, and nobody sees another person's. A Bot gets the texts its turn works by.
   */
  async list({ access, bot }: RuleCaller, whole?: string): Promise<Rules> {
    const { db } = this;
    const reader = bot
      ? await readerOf(db, bot)
      : { userId: access.person?.id ?? null, owner: access.owner, botId: null, alone: false };
    const lines = await reportingLines(db);
    const mine = reader.userId ? teamsOf(lines, `person:${reader.userId}`) : [];
    const rows = await db
      .select()
      .from(workRule)
      .orderBy(asc(workRule.createdAt), asc(workRule.id));
    const reads = teamsFor(lines, reader);
    const seen = rows.filter((row) =>
      row.scope === "company"
        ? true
        : row.scope === "person"
          ? reader.userId !== null && row.userId === reader.userId
          : row.team !== null && (access.owner || reads.includes(row.team)),
    );
    const teams = access.owner
      ? [...new Set([...mine, ...teamKeys(lines), ...seen.flatMap(({ team }) => team ?? [])])]
      : mine;
    const names = await namesOf(db, [...seen.map((row) => row.updatedBy), ...teams.map(personOf)]);
    const waits = await db
      .select({ id: decision.id, ruleId: ruleIdOf })
      .from(decision)
      .where(isPending);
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
          ...textOf(text),
          text: text.readWhen === null || row.id === whole ? text.text : null,
          updatedAt: row.updatedAt.getTime(),
          updatedBy: row.updatedBy ? (names.get(row.updatedBy) ?? null) : null,
          viaBot: row.viaBot,
          canEdit:
            access.person !== null &&
            (access.owner ||
              (row.scope === "team" ? mine.includes(row.team ?? "") : !text.binding)),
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
      teams: teams.map((lead) => ({ lead, name: names.get(personOf(lead) ?? "") ?? null })),
      owner: access.owner,
    };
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
      reason?: string | undefined;
    } & RuleText,
  ): Promise<RuleWrite> {
    const text = textOf(input);
    const written = await this.db.transaction(
      async (tx) => {
        const place = input.id
          ? await this.standing(tx, author, { id: input.id, updatedAt: input.updatedAt })
          : {
              id: newId(),
              scope: input.scope,
              team: input.team,
              userId: input.scope === "person" ? author.userId : null,
            };
        if (text.binding && (!author.owner || place.scope !== "company")) throw new RuleIsBinding();
        await this.requireTeam(tx, author, place.team);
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
        const place = await this.standing(tx, author, input);
        await this.requireTeam(tx, author, place.team);
        return writeIn(tx, actor, author, place, null, { now: this.now(), reason: input.reason });
      },
      { behavior: "immediate" },
    );
    this.changed();
    return written;
  }

  /** Tells open screens after a change another owner of the records made (an undo, an answer). */
  settled(): void {
    this.changed();
  }

  /** The rule as it stands, for a caller who read this version of it and may change it. */
  private async standing(
    tx: Tx,
    author: RuleAuthor,
    { id, updatedAt }: { id: string; updatedAt?: number | undefined },
  ): Promise<Row> {
    const [row] = await tx.select().from(workRule).where(eq(workRule.id, id)).limit(1);
    if (!row || (row.scope === "person" && row.userId !== author.userId))
      throw new RuleNotFound(id);
    if (row.updatedAt.getTime() !== updatedAt) throw new RuleConflict(id);
    // The owner's text stands behind a change they have not seen, so its binding counts too.
    if (!author.owner && (row.current?.binding || row.seen?.binding)) throw new RuleIsBinding();
    return row;
  }

  private async requireTeam(tx: Tx, author: RuleAuthor, team: string | null): Promise<void> {
    if (team === null) return;
    const lines = await reportingLines(tx);
    const teams = author.owner ? teamKeys(lines) : teamsOf(lines, `person:${author.userId}`);
    if (!teams.includes(team)) throw new NotTheirTeam(team);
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
