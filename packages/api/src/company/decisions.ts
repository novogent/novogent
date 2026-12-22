import { randomUUID } from "node:crypto";

import type { Database } from "@novogent/db";
import { session, user } from "@novogent/db/schema/auth";
import { notificationDevice } from "@novogent/db/schema/notifications";
import { ORPCError } from "@orpc/server";
import { decision, type DecisionOption } from "@novogent/db/schema/company";
import { goal, workLink } from "@novogent/db/schema/goals";
import { kanban, type Author } from "@novogent/hermes";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  like,
  lt,
  lte,
  ne,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { z } from "zod";

import { companyDirectory, companyHomes, type CompanySource } from "./installations";
import { activeBinding, BindingError } from "./bindings";
import { runChat } from "./chat-dispatch";
import { locateProfile } from "./profile-dispatch";
import type { BoardAction, BoardResult } from "./board-actions";
import { boardValue, handTo, onBoard, withCompanyCard } from "./company-board";
import { notifierFor } from "../push/notifier";

import type { HistoryItem } from "../schemas/chat";
import {
  decisionAmountSchema,
  reviewVerdictSchema,
  type AnswerReviewInput,
  type DecisionView,
  type DecisionsPage,
  type ReviewItem,
  type WaitingDecisions,
} from "../schemas/company";
import { BOT_CHAT, holderOf } from "@novogent/auth/conversations";
import { accessFor, currentPerson } from "../access/access";
import { cardHeld } from "./budget";
import { conversationFor } from "./conversations";
import { cardStands } from "./standing-work";
import { decisionMark } from "./decision-mark";
import { CompanyDesk } from "./desk";
import { ruleChangeSchema } from "../schemas/rules";
import { answerRuleIn, ruleDesk, type RuleEffects } from "./rules";
import type { Actor, Tx } from "@novogent/db/audit";

// Decisions and escalations (ADR-024): a Bot's escalation waits for a person without a timeout,
// an answer from a notification, the Decisions screen or the chat reaches the Bot's work, and an
// escalation nobody answers takes its silence default at its deadline, also across a restart.

type Row = typeof decision.$inferSelect;
/** What an answer writes on its decision. */
type Settling = Pick<typeof decision.$inferInsert, "choice" | "note" | "data" | "deliveredAt">;

/** The escalation a Bot sends with the `escalate` tool; options are named by their own words. */
export const escalationArgs = z
  .object({
    title: z.string().trim().min(1).max(200),
    detail: z.string().trim().max(4000).optional(),
    options: z.array(z.string().trim().min(1).max(120)).min(2).max(6),
    recommendation: z.string().trim().min(1).max(120),
    cost_of_waiting: z.string().trim().min(1).max(500),
    silence_default: z.string().trim().min(1).max(120),
    deadline_minutes: z
      .number()
      .int()
      .min(1)
      .max(60 * 24 * 30),
    card_id: z.string().trim().regex(kanban.CARD_ID).optional(),
    amount: decisionAmountSchema.optional(),
    /** Only the installation's owner answers it, and the answer's turn runs with the owner's rights. */
    for_owner: z.boolean().optional(),
  })
  .superRefine((args, ctx) => {
    const labels = args.options.map((label) => label.toLowerCase());
    if (new Set(labels).size !== labels.length)
      ctx.addIssue({ code: "custom", path: ["options"], message: "two options say the same" });
    for (const key of ["recommendation", "silence_default"] as const)
      if (optionIndex(args.options, args[key]) < 0)
        ctx.addIssue({ code: "custom", path: [key], message: "must be one of the options" });
  });
export type EscalationArgs = z.infer<typeof escalationArgs>;

/** A Bot's own decision, recorded with the `record_decision` tool. */
export const recordArgs = z.object({
  title: z.string().trim().min(1).max(200),
  detail: z.string().trim().max(4000).optional(),
  level: z.union([z.literal(1), z.literal(2)]).optional(),
  card_id: z.string().trim().regex(kanban.CARD_ID).optional(),
  amount: decisionAmountSchema.optional(),
});
export type RecordArgs = z.infer<typeof recordArgs>;

export const precedentArgs = z.object({ query: z.string().trim().min(2).max(200) });

/** A send Novogent's plugin held: the tool, its arguments and the fingerprint the plugin made of both. */
export const heldSendArgs = z.object({
  // A connector's tool name is longer than the 64 characters a model provider allows.
  tool: z.string().min(1).max(256),
  args: z.record(z.string(), z.unknown()),
  digest: z.string().regex(/^[0-9a-f]{64}$/),
});
export type HeldSendArgs = z.infer<typeof heldSendArgs>;

/** A Bot's request for a person to take its computer over for one step (`ask_to_take_over`). */
export const takeoverArgs = z.object({
  step: z.string().trim().min(1).max(300),
  detail: z.string().trim().max(2000).optional(),
});
export type TakeoverArgs = z.infer<typeof takeoverArgs>;

/** Options a Bot asks a person to approve, change or skip one by one (`ask_review`). */
export const reviewArgs = z
  .object({
    title: z.string().trim().min(1).max(200),
    detail: z.string().trim().max(4000).optional(),
    items: z
      .array(
        z.object({
          label: z.string().trim().min(1).max(200),
          detail: z.string().trim().max(2000).optional(),
        }),
      )
      .min(1)
      .max(8),
    card_id: z.string().trim().regex(kanban.CARD_ID).optional(),
    amount: decisionAmountSchema.optional(),
  })
  .superRefine((args, ctx) => {
    const labels = args.items.map((item) => item.label.toLowerCase());
    if (new Set(labels).size !== labels.length)
      ctx.addIssue({ code: "custom", path: ["items"], message: "two options say the same" });
  });
export type ReviewArgs = z.infer<typeof reviewArgs>;

/** A draft's answers, by the ids people and the plugin name them with. */
const DRAFT_OPTIONS: DecisionOption[] = [
  { id: "send", label: "Send" },
  { id: "cancel", label: "Cancel" },
];

/**
 * A takeover's outcomes: `done` when the computer is handed back, which only giving it back
 * settles; `declined` from its card, when nobody can do the step now.
 */
const TAKEOVER_OPTIONS: DecisionOption[] = [
  { id: "done", label: "Handed back" },
  { id: "declined", label: "Not now" },
];

const text = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;

/** The arguments a connection's tool names its recipients and its words with, as `fold` spells them. */
const TO_KEYS =
  "to recipient recipients recipientemail recipientemails toemail email phonenumber attendees attendeeemails invitees guests channel channelid channelname user username".split(
    " ",
  );
const WORD_KEYS = "body text message content html payload".split(" ");
const TITLE_KEYS = "subject title summary".split(" ");

const fold = (key: string) => key.toLowerCase().replaceAll(/[^a-z]/g, "");

/** The people an argument names: a string, a list, or objects that hold an address. */
function peopleOf(value: unknown): string | null {
  if (Array.isArray(value)) return text(value.map(peopleOf).filter(Boolean).join(", "));
  if (typeof value === "object" && value !== null)
    return text(Object.entries(value).find(([key]) => /mail|address|phone/i.test(key))?.[1]);
  return text(value);
}

/** Who a held send goes to and what it says, as people read the draft. */
export function draftOf(
  tool: string,
  args: Record<string, unknown>,
): { to: string; words: string } {
  const cut = (to: string, words: string) => ({
    to: to.slice(0, 200),
    words: words.slice(0, 4_000),
  });
  if (tool === "terminal") {
    // People read the whole command: it holds the message, and it is what runs when they send it.
    const command = text(args.command) ?? "";
    const to =
      /^To:\s*(.+)$/im.exec(command)?.[1] ?? /--to[= ]+("[^"]+"|'[^']+'|\S+)/.exec(command)?.[1];
    return cut(to?.replaceAll(/^["']|["']$/g, "") ?? tool, command);
  }
  const whole = JSON.stringify(args).slice(0, 2_000);
  if (/^(?:mcp|connectors)__/.test(tool)) {
    const byKey = new Map(Object.entries(args).map(([key, value]) => [fold(key), value]));
    const first = (keys: string[], read: (value: unknown) => string | null) =>
      keys.map((key) => read(byKey.get(key))).find((value) => value !== null) ?? null;
    const words = [first(TITLE_KEYS, text), first(WORD_KEYS, text)].filter(Boolean).join("\n\n");
    return cut(first(TO_KEYS, peopleOf) ?? tool.split("__")[1] ?? tool, words || whole);
  }
  const to =
    text(args.agent) ??
    text(args.agent_name) ??
    text(args.capability) ??
    (text(args.channel_id) ? `#${text(args.channel_id)}` : null) ??
    tool;
  return cut(to, text(args.message) ?? text(args.name) ?? whole);
}

const draftDigest = sql`json_extract(${decision.data}, '$.digest')`;

/** An option named by its words or by its number, as a Bot may name it. */
function optionIndex(options: string[], named: string): number {
  const wanted = named.trim().toLowerCase();
  const byWords = options.findIndex((label) => label.toLowerCase() === wanted);
  if (byWords >= 0) return byWords;
  const number = Number(wanted);
  return Number.isInteger(number) && number >= 1 && number <= options.length ? number - 1 : -1;
}

export class DecisionNotFound extends Error {
  override name = "DecisionNotFound";
}
/** The escalation was already answered, by a person or by its silence default. */
export class AlreadySettled extends Error {
  override name = "AlreadySettled";
}
/** The answer names no option of the escalation, a review's verdicts miss or repeat an option, or a reversal changes nothing. */
export class BadChoice extends Error {
  override name = "BadChoice";
}
/** The escalation asks for something only an owner of the installation may allow, and a member answered. */
export class OwnerOnly extends Error {
  override name = "OwnerOnly";
}
/** Whether only an owner of the installation answers this escalation. */
export const forOwner = (row: { data?: unknown }): boolean =>
  typeof row.data === "object" && row.data !== null && "forOwner" in row.data
    ? row.data.forOwner === true
    : false;
/** Only an answered escalation or a Bot's own decision can be reversed. */
export class NotReversible extends Error {
  override name = "NotReversible";
}

const newId = randomUUID;
/** The kinds that wait for a person's answer. */
const ANSWERED_KINDS: ReadonlySet<Row["kind"]> = new Set([
  "escalation",
  "draft",
  "takeover",
  "rule",
]);
const REVIEW_KINDS: ReadonlySet<Row["kind"]> = new Set(["review"]);
const labelOf = (row: Pick<Row, "options">, id: string | null) =>
  row.options?.find((option) => option.id === id)?.label ?? null;

/** What a review keeps in `data`: each option's detail and, once answered, its verdict. */
const reviewData = z.object({
  details: z.record(z.string(), z.string()).catch({}),
  verdicts: z
    .array(z.object({ id: z.string(), verdict: reviewVerdictSchema, note: z.string().nullable() }))
    .catch([]),
});

function reviewOf(row: Pick<Row, "kind" | "options" | "data">): ReviewItem[] | null {
  if (row.kind !== "review") return null;
  const data = reviewData.parse(row.data ?? {});
  return (row.options ?? []).map((option) => {
    const said = data.verdicts.find((each) => each.id === option.id);
    return {
      id: option.id,
      label: option.label,
      detail: data.details[option.id] ?? null,
      verdict: said?.verdict ?? null,
      note: said?.note ?? null,
    };
  });
}

const VERDICT_WORDS = { approve: "approved", change: "change it", skip: "skipped" } as const;

// ── Reading ─────────────────────────────────────────────────────────────────

type Reader = Pick<Database, "select">;

async function namesOf(db: Reader, ids: (string | null)[]): Promise<Map<string, string>> {
  const wanted = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (wanted.length === 0) return new Map();
  const rows = await db
    .select({ id: user.id, name: user.name })
    .from(user)
    .where(inArray(user.id, wanted));
  return new Map(rows.map((row) => [row.id, row.name]));
}

async function reversalsOf(db: Reader, ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({ id: decision.id, reverses: decision.reverses })
    .from(decision)
    .where(inArray(decision.reverses, ids))
    .orderBy(asc(decision.createdAt), asc(decision.id));
  const latest = new Map<string, string>();
  for (const row of rows) if (row.reverses) latest.set(row.reverses, row.id);
  return latest;
}

/** The title and goal of each handed-over task the rows hold, by card id. */
async function workOf(db: Reader, rows: Row[]): Promise<Map<string, DecisionView["work"]>> {
  const cards = [...new Set(rows.flatMap((row) => (row.cardId ? [row.cardId] : [])))];
  if (cards.length === 0) return new Map();
  const found = await db
    .select({ cardId: workLink.cardId, title: workLink.title, goal: goal.title })
    .from(workLink)
    .leftJoin(goal, eq(goal.id, workLink.goalId))
    .where(inArray(workLink.cardId, cards));
  return new Map(found.map((each) => [each.cardId, { title: each.title, goal: each.goal }]));
}

async function viewsOf(db: Reader, rows: Row[]): Promise<DecisionView[]> {
  const work = await workOf(db, rows);
  const people = await namesOf(
    db,
    rows.flatMap((row) => [
      row.actorKind === "person" ? row.actorId : null,
      row.settledByKind === "person" ? row.settledBy : null,
    ]),
  );
  const reversed = await reversalsOf(
    db,
    rows.map((row) => row.id),
  );
  const actor = (kind: Row["actorKind"], id: string | null) => ({
    kind,
    id,
    name: kind === "person" ? (id ? (people.get(id) ?? null) : null) : kind === "bot" ? id : null,
  });
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    status: row.status,
    bot: row.botId,
    cardId: row.cardId,
    topic: row.topic,
    work: row.cardId ? (work.get(row.cardId) ?? null) : null,
    title: row.title,
    detail: row.detail,
    level: row.level,
    options: row.options ?? [],
    recommendation: row.recommendation,
    costOfWaiting: row.costOfWaiting,
    amount: row.amount ?? null,
    silenceDefault: row.silenceDefault,
    deadline: row.deadline?.getTime() ?? null,
    data: row.data ?? null,
    choice: row.choice,
    note: row.note,
    actor: actor(row.actorKind, row.actorId),
    settledBy: row.settledByKind ? actor(row.settledByKind, row.settledBy) : null,
    settledAt: row.settledAt?.getTime() ?? null,
    reverses: row.reverses,
    reversedBy: reversed.get(row.id) ?? null,
    delivered: row.deliveredAt !== null,
    createdAt: row.createdAt.getTime(),
    review: reviewOf(row),
  }));
}

/** A decision with the person whose own conversation it came from, which no list shows. */
export type OwnedDecision = DecisionView & { forUser: string | null };

export async function readDecision(db: Reader, id: string): Promise<OwnedDecision | null> {
  const [row] = await db.select().from(decision).where(eq(decision.id, id)).limit(1);
  const [view] = row ? await viewsOf(db, [row]) : [];
  return row && view ? { ...view, forUser: row.forUser } : null;
}

function parseCursor(cursor: string): { at: Date; id: string } | null {
  const dot = cursor.indexOf(".");
  const at = Number(cursor.slice(0, dot));
  return dot > 0 && Number.isSafeInteger(at)
    ? { at: new Date(at), id: cursor.slice(dot + 1) }
    : null;
}

/** Words of a search, each of which a found decision holds; LIKE's own wildcards are taken literally. */
function wordsOf(query: string): string[] {
  return query
    .toLowerCase()
    .split(/\s+/)
    .map((word) => word.replace(/[%_\\]/g, ""))
    .filter((word) => word.length >= 2)
    .slice(0, 8);
}

function holdsEvery(words: string[]): SQL | undefined {
  if (words.length === 0) return undefined;
  return and(
    ...words.map((word) =>
      or(
        like(decision.title, `%${word}%`),
        like(decision.detail, `%${word}%`),
        like(decision.note, `%${word}%`),
      ),
    ),
  );
}

/** Whose decisions a list holds. */
export interface DecisionScope {
  /** The Bots whose decisions it may show, and those among them whose cards it may show too. */
  bots: readonly string[];
  work: readonly string[];
  /** The person whose own conversations count; the ones of anybody else stay out. */
  viewer: string | null;
  /** With those only an owner answers, whoever's they are. */
  forOwner: boolean;
}

const isFor = (viewer: string | null): SQL | undefined =>
  or(isNull(decision.forUser), viewer ? eq(decision.forUser, viewer) : undefined);

/** The scope as part of the query, so hidden decisions take no place in a page or a count. */
const inScope = (scope: DecisionScope | null): SQL | undefined =>
  scope
    ? or(
        // A changed rule is for whoever answers for it, whatever Bot wrote it down.
        and(eq(decision.kind, "rule"), eq(decision.forUser, scope.viewer ?? "")),
        and(
          ne(decision.kind, "rule"),
          inArray(decision.botId, scope.bots),
          or(isNull(decision.cardId), inArray(decision.botId, scope.work)),
          isFor(scope.viewer),
        ),
        scope.forOwner ? sql`json_extract(${decision.data}, '$.forOwner') = 1` : undefined,
      )
    : undefined;

/**
 * A page of decisions, newest first: those waiting for a person, or the history with the Bots' own
 * decisions, narrowed to the ones that hold every word of `query` (the precedent search). A list of
 * settled decisions runs by when each was settled, so an old question answered today leads it.
 */
export async function listDecisions(
  db: Reader,
  scope: DecisionScope | null,
  input: {
    status?: "pending" | "settled";
    query?: string;
    bot?: string;
    settledSince?: number;
    settledBy?: string;
    cursor?: string;
    limit: number;
  },
): Promise<DecisionsPage> {
  const after = input.cursor ? parseCursor(input.cursor) : null;
  const bySettling =
    input.status === "settled" || input.settledSince !== undefined || input.settledBy !== undefined;
  const at = bySettling ? decision.settledAt : decision.createdAt;
  const atOf = (row: Row) => (bySettling ? (row.settledAt ?? row.createdAt) : row.createdAt);
  const narrowed = and(
    inScope(scope),
    input.bot ? eq(decision.botId, input.bot) : undefined,
    input.query ? holdsEvery(wordsOf(input.query)) : undefined,
    input.settledSince !== undefined
      ? gte(decision.settledAt, new Date(input.settledSince))
      : undefined,
    input.settledBy
      ? and(eq(decision.settledByKind, "person"), eq(decision.settledBy, input.settledBy))
      : undefined,
  );
  const [rows, tally] = await Promise.all([
    db
      .select()
      .from(decision)
      .where(
        and(
          narrowed,
          input.status ? eq(decision.status, input.status) : undefined,
          after
            ? or(lt(at, after.at), and(eq(at, after.at), lt(decision.id, after.id)))
            : undefined,
        ),
      )
      .orderBy(desc(at), desc(decision.id))
      .limit(input.limit + 1),
    db
      .select({ status: decision.status, total: count() })
      .from(decision)
      .where(narrowed)
      .groupBy(decision.status),
  ]);
  const page = rows.slice(0, input.limit);
  const last = page.at(-1);
  const counted = (status: "pending" | "settled") =>
    tally.find((each) => each.status === status)?.total ?? 0;
  return {
    decisions: await viewsOf(db, page),
    next: rows.length > input.limit && last ? `${atOf(last).getTime()}.${last.id}` : null,
    counts: { pending: counted("pending"), settled: counted("settled") },
  };
}

/**
 * Every decision waiting for a person, newest first. It is not paged: each one is the person's to
 * answer, so a list or a count that left some out would hide work that waits.
 */
export async function listWaiting(
  db: Reader,
  scope: DecisionScope | null,
): Promise<WaitingDecisions> {
  const rows = await db
    .select()
    .from(decision)
    .where(and(eq(decision.status, "pending"), inScope(scope)))
    .orderBy(desc(decision.createdAt), desc(decision.id));
  return { decisions: await viewsOf(db, rows) };
}

/** How far apart in time an escalate step and the escalation it recorded may be. */
const STEP_SLACK_MS = 10 * 60_000;

/**
 * Gives a Bot's stored escalate and ask_to_take_over steps the decision each one recorded.
 * Hermes's history keeps a step's arguments but not its result, so a step is matched to the record
 * its Bot made under those words, nearest in time; a refused call made none and stays a plain step.
 */
export async function attachEscalations(
  db: Reader,
  botId: string,
  items: readonly HistoryItem[],
): Promise<HistoryItem[]> {
  return attachDrafts(db, botId, await attachEscalationSteps(db, botId, items));
}

/** The plugin tools whose step shows the record it made, by the argument that is its title. */
const RECORDING_STEPS = {
  escalate: { kind: "escalation", title: "title" },
  ask_to_take_over: { kind: "takeover", title: "step" },
  ask_review: { kind: "review", title: "title" },
} as const;

async function attachEscalationSteps(
  db: Reader,
  botId: string,
  items: readonly HistoryItem[],
): Promise<HistoryItem[]> {
  const open = items.flatMap((item, index) => {
    if (
      item.kind !== "step" ||
      item.decision ||
      item.at === null ||
      !Object.hasOwn(RECORDING_STEPS, item.tool)
    )
      return [];
    const records = RECORDING_STEPS[item.tool as keyof typeof RECORDING_STEPS];
    const title = item.args?.[records.title];
    return typeof title === "string"
      ? [{ index, kind: records.kind, title: title.trim(), at: item.at * 1000 }]
      : [];
  });
  if (open.length === 0) return [...items];
  const rows = await db
    .select({
      id: decision.id,
      kind: decision.kind,
      title: decision.title,
      createdAt: decision.createdAt,
    })
    .from(decision)
    .where(
      and(
        inArray(decision.kind, [...new Set(open.map((step) => step.kind))]),
        eq(decision.botId, botId),
        inArray(decision.title, [...new Set(open.map((step) => step.title))]),
      ),
    );
  const out = [...items];
  for (const step of open) {
    let best: { id: string; gap: number } | null = null;
    for (const row of rows) {
      const gap = Math.abs(row.createdAt.getTime() - step.at);
      if (
        row.kind === step.kind &&
        row.title === step.title &&
        gap <= STEP_SLACK_MS &&
        (!best || gap < best.gap)
      )
        best = { id: row.id, gap };
    }
    const item = out[step.index];
    if (best && item?.kind === "step") out[step.index] = { ...item, decision: best.id };
  }
  return out;
}

/** Whether a step's arguments, which a chat keeps cut to 400 characters, are those of a held call. */
function sameCall(shown: Record<string, unknown> | undefined, held: unknown): boolean {
  if (typeof held !== "object" || held === null) return false;
  const whole = new Map(Object.entries(held));
  return Object.entries(shown ?? {}).every(([key, value]) => {
    const raw = whole.get(key);
    return typeof value === "string" && typeof raw === "string" && raw.length > 400
      ? value.slice(0, 400) === raw.slice(0, 400)
      : value === raw;
  });
}

/**
 * Gives a Bot's stored held sends the draft each one recorded: a step is matched to the Bot's draft
 * for the same call nearest in time, as Hermes's history drops the result that named it. Each draft
 * goes to one step.
 */
async function attachDrafts(
  db: Reader,
  botId: string,
  items: readonly HistoryItem[],
): Promise<HistoryItem[]> {
  const open = items.flatMap((item, index) =>
    item.kind === "step" && !item.decision && item.at !== null
      ? [{ index, tool: item.tool, args: item.args, at: item.at * 1000 }]
      : [],
  );
  if (open.length === 0) return [...items];
  const times = open.map((step) => step.at);
  const rows = await db
    .select({ id: decision.id, data: decision.data, createdAt: decision.createdAt })
    .from(decision)
    .where(
      and(
        eq(decision.kind, "draft"),
        eq(decision.botId, botId),
        gte(decision.createdAt, new Date(Math.min(...times) - STEP_SLACK_MS)),
        lte(decision.createdAt, new Date(Math.max(...times) + STEP_SLACK_MS)),
      ),
    );
  const out = [...items];
  const taken = new Set<string>();
  for (const step of open) {
    let best: { id: string; gap: number } | null = null;
    for (const row of rows) {
      const gap = Math.abs(row.createdAt.getTime() - step.at);
      const match = row.data?.tool === step.tool && sameCall(step.args, row.data.args);
      if (match && !taken.has(row.id) && gap <= STEP_SLACK_MS)
        if (!best || gap < best.gap) best = { id: row.id, gap };
    }
    const item = out[step.index];
    if (best && item?.kind === "step") {
      taken.add(best.id);
      out[step.index] = { ...item, decision: best.id };
    }
  }
  return out;
}

const waitingTakeoverOf = (botId: string) =>
  and(eq(decision.kind, "takeover"), eq(decision.botId, botId), eq(decision.status, "pending"));

/** A Bot's waiting request for a person to take its computer over, as its computer shows it. */
export interface TakeoverAsk {
  id: string;
  step: string;
  detail: string | null;
  at: number;
  /** The person who took the computer over for it, by name; null until someone has. */
  takenBy: string | null;
}

/** The Bot's waiting takeover request that `viewer` may answer, or null. */
export async function waitingTakeover(
  db: Reader,
  botId: string,
  viewer: string | null,
): Promise<TakeoverAsk | null> {
  const [row] = await db
    .select()
    .from(decision)
    .where(and(waitingTakeoverOf(botId), isFor(viewer)))
    .orderBy(asc(decision.createdAt))
    .limit(1);
  if (!row) return null;
  const taker = typeof row.data?.takenBy === "string" ? row.data.takenBy : null;
  return {
    id: row.id,
    step: row.title ?? "",
    detail: row.detail,
    at: row.createdAt.getTime(),
    takenBy: taker ? ((await namesOf(db, [taker])).get(taker) ?? null) : null,
  };
}

/** Earlier settled decisions of `bots` like `query`, for a Bot to follow one level lower (plan 5.4). */
export async function findPrecedents(
  db: Reader,
  query: string,
  scope: Omit<DecisionScope, "forOwner">,
  limit = 5,
) {
  const rows = await db
    .select()
    .from(decision)
    .where(
      and(
        eq(decision.status, "settled"),
        inArray(decision.kind, ["escalation", "decision", "reversal"]),
        inScope({ ...scope, forOwner: false }),
        holdsEvery(wordsOf(query)),
      ),
    )
    .orderBy(desc(decision.createdAt))
    .limit(limit);
  const views = await viewsOf(db, rows);
  return views.map((view) => ({
    id: view.id,
    kind: view.kind,
    title: view.title,
    decided: labelOf(view, view.choice) ?? view.title,
    by: view.settledBy?.name ?? (view.settledBy?.kind === "system" ? "the silence default" : null),
    at: new Date(view.settledAt ?? view.createdAt).toISOString(),
    reversed: view.reversedBy !== null,
  }));
}

// ── What a Bot reads ────────────────────────────────────────────────────────

/** The turn that brings a settled decision to its Bot, in English as all Bot-facing text. */
function turnText(row: Row, original: Row | null, who: string | null): string {
  const mark = decisionMark(row.id);
  const said = row.note ? ` Their note: ${row.note}` : "";
  const label = labelOf(row, row.choice);
  if (row.kind === "reversal" && original) {
    const was = labelOf(original, original.choice);
    if (label)
      return `${mark}\n${who ?? "A person"} changed the decision on "${original.title ?? ""}" to: ${label}${was ? ` (it was: ${was})` : ""}.${said} Carry on on that basis, and undo what the earlier answer started where you can.`;
    return `${mark}\n${who ?? "A person"} reversed your decision "${original.title ?? ""}".${said} Undo what it started where you can, and carry on without it.`;
  }
  if (row.kind === "draft") {
    const tool = typeof row.data?.tool === "string" ? row.data.tool : "the tool";
    // The arguments are spelled out because a Bot may hold several drafts to the same peer.
    return row.choice === "send"
      ? `${mark}\n${who ?? "A person"} sent your held draft to ${row.title ?? ""}.${said} Call ${tool} again now with exactly these arguments, and that one call goes out; any change makes it wait as a new draft:\n${JSON.stringify(row.data?.args ?? {})}`
      : `${mark}\n${who ?? "A person"} cancelled your held draft to ${row.title ?? ""}.${said} Do not send it, and carry on without it.`;
  }
  if (row.kind === "takeover") {
    // Hermes tells a Bot nothing when its computer comes back, so this turn is how it learns.
    return row.choice === "done"
      ? `${mark}\n${who ?? "A person"} took over your computer for "${row.title ?? ""}" and handed it back.${said} Look at the screen again, since they may have left it somewhere new, and carry on with the work from there.`
      : `${mark}\n${who ?? "A person"} cannot take over your computer for "${row.title ?? ""}" now.${said} Do not wait for it: carry on with what you can do without that step, and say in your reply what it still holds up.`;
  }
  if (row.kind === "review") {
    const lines = (reviewOf(row) ?? []).map(
      (item, index) =>
        `${index + 1}. ${item.label}: ${item.verdict ? VERDICT_WORDS[item.verdict] : "no verdict"}.${item.note ? ` ${item.note}` : ""}`,
    );
    return `${mark}\n${who ?? "A person"} reviewed "${row.title ?? ""}":\n${lines.join("\n")}\nGo on with the approved ones, rework the ones to change as their notes say, and drop the skipped ones.`;
  }
  if (row.settledByKind === "system")
    return `${mark}\nNobody answered your escalation "${row.title ?? ""}" by its deadline, so your silence default applies: ${label ?? ""}. Carry on with the work on that basis.`;
  return `${mark}\n${who ?? "A person"} answered your escalation "${row.title ?? ""}": ${label ?? ""}.${said} Carry on with the work on that basis.`;
}

/** The comment a card gets, read by its worker when the dispatcher wakes it again. */
function cardText(row: Row, original: Row | null, who: string | null): string {
  const title = (original ?? row).title ?? "";
  const label = labelOf(row, row.choice);
  const by =
    row.settledByKind === "system"
      ? "the silence default, nobody answered in time"
      : (who ?? "a person");
  if (row.kind === "review") {
    const items = reviewOf(row) ?? [];
    const count = (verdict: string) => items.filter((item) => item.verdict === verdict).length;
    return `Review of "${title}": ${count("approve")} approved, ${count("change")} to change, ${count("skip")} skipped (by ${by}).`;
  }
  if (row.kind === "reversal")
    return label
      ? `Decision changed on "${title}": ${label} (by ${by}).${row.note ? ` ${row.note}` : ""}`
      : `Decision "${title}" reversed (by ${by}).${row.note ? ` ${row.note}` : ""}`;
  return `Decision on "${title}": ${label ?? ""} (by ${by}).${row.note ? ` ${row.note}` : ""}`;
}

// ── The desk ────────────────────────────────────────────────────────────────

type Origin = { topic?: string | null; sourceEvent?: string; forUser?: string | null };
type CardCall = (action: BoardAction) => Promise<BoardResult>;

export interface DeskHermes {
  onCard<T>(
    botId: string,
    cardId: string,
    run: (id: string, call: CardCall, profile: string) => Promise<T>,
  ): Promise<T>;
  /** Before a person's answer goes on the card: it then runs for them, as they may give it work. */
  answered(botId: string, cardId: string, native: string, userId: string): Promise<void>;
  /** Whether the person the card runs for may still give the Bot work. */
  stands(botId: string, native: string): Promise<boolean>;
  send(
    botId: string,
    text: string,
    by: Author | undefined,
    topic: string | null,
    decisionId: string,
  ): Promise<void>;
  /** Where the Bot reads the answer and in whose name; null when no conversation is meant for it. */
  chatFor(row: Row): Promise<{ topic: string | null; by: Author | undefined } | null>;
  botName(botId: string): Promise<string | null>;
}

/**
 * The conversation an answer is told in, with the person who answered behind the turn it starts.
 * One from a person's conversation goes back there. One about work goes to whoever answered it, else
 * to the holder of the Bot Chat, when they may see that work; a card carries its answer anyway.
 */
async function answerChat(source: CompanySource, row: Row): ReturnType<DeskHermes["chatFor"]> {
  const { botId, forUser, topic, cardId } = row;
  if (!botId) return null;
  const settler = row.settledByKind === "person" ? row.settledBy : null;
  const person = settler ? await currentPerson(source, settler) : null;
  const by = person ? { id: `person:${person.id}`, name: person.name } : undefined;
  const holder = await holderOf(source.db, botId, BOT_CHAT);
  if (!forUser && topic !== null) return { topic, by };
  if (!forUser && !settler && !holder) return { topic: null, by };
  for (const reader of forUser ? [forUser] : [settler, holder]) {
    const access = reader ? await accessFor(source, reader) : null;
    if (!access?.person || (cardId && !access.may(botId, "assign"))) continue;
    if (topic !== null) return access.may(botId, "talk") ? { topic, by } : null;
    if (!access.may(botId, "message")) continue;
    return { topic: await conversationFor(source, botId, access.person.id, null), by };
  }
  return null;
}

function deskHermes(source: CompanySource): DeskHermes {
  return {
    onCard(botId, cardId, run) {
      return withCompanyCard(source, cardId, async (home, id) => {
        const target = await locateProfile(source, botId);
        if (target.bot.installationId !== home.id) throw new BindingError("changed");
        return run(
          id,
          async (action) => {
            await target.verify();
            const response = await onBoard(source, home, action, botId);
            await target.verify();
            return response;
          },
          target.bot.profile.name,
        );
      });
    },
    async answered(botId, id, cardId, userId) {
      const { installationId } = await activeBinding(source.db, botId);
      const home = (await companyHomes(source.db)).find((each) => each.id === installationId);
      if (!home) throw new BindingError("unreachable");
      if ((await accessFor(source, userId)).may(botId, "assign"))
        await handTo(source, home, { id, cardId }, userId);
    },
    async stands(botId, cardId) {
      const { installationId } = await activeBinding(source.db, botId);
      return cardStands(source.db, { installationId, cardId }, botId);
    },
    async send(botId, text, author, topic, decisionId) {
      await runChat(source, botId, {
        kind: "answer",
        action: { op: "tell", topic, text, author, decisionId },
      });
    },
    chatFor: (row) => answerChat(source, row),
    async botName(botId) {
      return (await companyDirectory(source)).bots.find((bot) => bot.id === botId)?.name ?? null;
    },
  };
}

async function applyToCard(call: CardCall, action: BoardAction) {
  const response = await call(action);
  if (response.op !== action.op) throw new BindingError("mismatch");
  return response;
}

async function cardDetail(call: CardCall, id: string): Promise<kanban.CardDetail | null> {
  const read = await applyToCard(call, { op: "readCardDetail", id });
  if (read.op !== "readCardDetail") throw new BindingError("mismatch");
  return boardValue(read.outcome);
}

/**
 * Whether a card ended (done, archived or deleted) after its escalation was raised. A question
 * about a card that had already ended is a new one and waits as usual.
 */
function endedSince(detail: kanban.CardDetail | null, since: Date): boolean {
  if (!detail) return true;
  if (detail.task.status !== "done" && detail.task.status !== "archived") return false;
  const ended = detail.events.findLast(({ kind }) => kind === "completed" || kind === "archived");
  // Hermes keeps whole seconds.
  return ended !== undefined && ended.created_at >= Math.floor(since.getTime() / 1000);
}

/** When a rule that waits is first brought up again, and how often after that. */
const RULE_REMIND_MS = 24 * 60 * 60_000;
const RULE_REMIND_AGAIN_MS = 3 * RULE_REMIND_MS;
/** Timers hold at most this long; a later deadline is looked at again when it fires. */
const MAX_TIMER_MS = 2 ** 31 - 1;
const SWEEP_MS = 60_000;

/**
 * The server's side of decisions for one installation: it records escalations and answers, tells
 * people, delivers each answer to the Bot's work once, and applies silence defaults on time.
 * Records live in the database, so a restarted server finds every deadline and undelivered answer.
 */
export class DecisionDesk extends CompanyDesk {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private sweep: ReturnType<typeof setInterval> | null = null;
  private readonly delivering = new Set<string>();
  private closing: Promise<void> | null = null;
  private queue: Promise<void> = Promise.resolve();
  private stopped = false;

  constructor(
    private readonly db: Database,
    private readonly hermes: () => Promise<DeskHermes>,
    private readonly options: { log?: (line: string) => void; now?: () => number } = {},
  ) {
    super(options.now);
  }

  /** Applies the deadlines that passed while the server was away, and delivers what is owed. */
  async start(): Promise<void> {
    this.stopped = false;
    this.sweep ??= setInterval(() => void this.catchUp(), SWEEP_MS);
    this.sweep.unref?.();
    await this.catchUp();
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    if (this.sweep) clearInterval(this.sweep);
    this.timer = null;
    this.sweep = null;
  }

  /** Resolves once the deliveries and the reads of the cards on their way are done. */
  async idle(): Promise<void> {
    await this.closing;
    await this.queue;
  }

  async catchUp(): Promise<void> {
    if (this.stopped) return;
    await this.settleDue();
    this.closeLater();
    await this.remindOfRules();
    const owed = await this.db
      .select()
      .from(decision)
      .where(
        and(
          eq(decision.status, "settled"),
          isNull(decision.deliveredAt),
          inArray(decision.kind, ["escalation", "reversal", "draft", "takeover", "review"]),
          isNotNull(decision.botId),
        ),
      )
      .orderBy(asc(decision.settledAt))
      .limit(50);
    for (const row of owed) this.deliverLater(row.id);
    await this.schedule();
  }

  private async saveEvent(row: typeof decision.$inferInsert) {
    const [saved] = await this.db
      .insert(decision)
      .values(row)
      .onConflictDoNothing({ target: [decision.botId, decision.sourceEvent] })
      .returning({ id: decision.id });
    if (saved) return { ...saved, fresh: true };
    if (!row.botId || !row.sourceEvent) throw new BindingError("mismatch");
    const [existing] = await this.db
      .select()
      .from(decision)
      .where(and(eq(decision.botId, row.botId), eq(decision.sourceEvent, row.sourceEvent)));
    if (
      !existing ||
      existing.kind !== row.kind ||
      existing.title !== row.title ||
      existing.cardId !== (row.cardId ?? null) ||
      existing.topic !== (row.topic ?? null)
    )
      throw new BindingError("mismatch");
    return { id: existing.id, fresh: false };
  }

  // ── A Bot's calls ─────────────────────────────────────────────────────────

  /** Records a Bot's escalation, parks its card, tells people and returns what the Bot reads. */
  async escalate(profile: string, args: EscalationArgs & Origin): Promise<Record<string, unknown>> {
    const options: DecisionOption[] = args.options.map((label, index) => ({
      id: String(index + 1),
      label,
    }));
    const pick = (named: string) => options[optionIndex(args.options, named)]?.id ?? null;
    const now = this.now();
    const deadline = new Date(now + args.deadline_minutes * 60_000);
    const row: typeof decision.$inferInsert = {
      id: newId(),
      kind: "escalation",
      actorKind: "bot",
      actorId: profile,
      botId: profile,
      cardId: args.card_id ?? null,
      topic: args.topic ?? null,
      forUser: args.forUser ?? null,
      sourceEvent: args.sourceEvent ?? null,
      title: args.title,
      detail: args.detail ?? null,
      level: 3,
      options,
      recommendation: pick(args.recommendation),
      costOfWaiting: args.cost_of_waiting,
      amount: args.amount ?? null,
      silenceDefault: pick(args.silence_default),
      deadline,
      ...(args.for_owner ? { data: { forOwner: true } } : {}),
      status: "pending",
      createdAt: new Date(now),
    };
    const receipt = await this.saveEvent(row);
    if (!receipt.fresh) return { id: receipt.id, recorded: true };
    const parked = args.card_id
      ? await this.park(profile, args.card_id, args.title, deadline)
      : null;
    this.changed();
    void this.schedule();
    void this.tell(row.id);
    const fallback = labelOf(row as Row, row.silenceDefault ?? null);
    return {
      id: row.id,
      waiting: true,
      deadline: deadline.toISOString(),
      message: [
        `Recorded as a decision for a person. They answer by ${deadline.toISOString()}; if nobody does, "${fallback ?? ""}" applies.`,
        parked === true
          ? `The card ${args.card_id ?? ""} waits, parked, until the answer arrives.`
          : "",
        parked === false
          ? `The card ${args.card_id ?? ""} could not be parked; leave it as it is.`
          : "",
        "Do not wait for the answer in this turn: carry on with the rest of the work. The answer arrives in your Bot Chat.",
      ]
        .filter(Boolean)
        .join(" "),
    };
  }

  /**
   * A send the plugin held while the policy holds sends. A call a person sent from its draft goes
   * out once: the first matching call after Send uses the draft up. Any other call waits as a
   * draft, the same one while an identical call already waits.
   */
  async holdSend(
    profile: string,
    held: HeldSendArgs,
    { topic = null, forUser = null }: Origin = {},
  ): Promise<Record<string, unknown>> {
    const result = await this.db.transaction(
      async (tx) => {
        const mine = and(
          eq(decision.kind, "draft"),
          topic === null ? isNull(decision.topic) : eq(decision.topic, topic),
          forUser === null ? isNull(decision.forUser) : eq(decision.forUser, forUser),
          eq(decision.botId, profile),
          sql`${draftDigest} = ${held.digest}`,
        );
        const [sent] = await tx
          .select()
          .from(decision)
          .where(
            and(
              mine,
              eq(decision.status, "settled"),
              eq(decision.choice, "send"),
              sql`coalesce(json_extract(${decision.data}, '$.released'), 0) = 0`,
            ),
          )
          .orderBy(asc(decision.settledAt))
          .limit(1);
        if (sent) {
          await tx
            .update(decision)
            .set({ data: { ...sent.data, released: true } })
            .where(eq(decision.id, sent.id));
          return { release: true as const, id: sent.id };
        }
        const [waiting] = await tx
          .select({ id: decision.id })
          .from(decision)
          .where(and(mine, eq(decision.status, "pending")))
          .limit(1);
        if (waiting) return { release: false as const, id: waiting.id, fresh: false };
        const { to, words } = draftOf(held.tool, held.args);
        const id = newId();
        await tx.insert(decision).values({
          id,
          kind: "draft",
          topic,
          forUser,
          actorKind: "bot",
          actorId: profile,
          botId: profile,
          title: to,
          detail: words,
          options: DRAFT_OPTIONS,
          data: { tool: held.tool, args: held.args, digest: held.digest, released: false },
          status: "pending",
          createdAt: new Date(this.now()),
        });
        return { release: false as const, id, fresh: true };
      },
      { behavior: "immediate" },
    );
    this.changed();
    if (result.release) return { release: true, id: result.id };
    if (result.fresh) void this.tell(result.id);
    return {
      held: true,
      id: result.id,
      message: `Held as a draft for a person: it goes out only when they send it. Do not send it another way. Carry on with the rest of the work; you are told in your Bot Chat what they chose. [Novogent draft ${result.id}]`,
    };
  }

  /** Records a decision a Bot made itself. */
  async record(profile: string, args: RecordArgs & Origin): Promise<Record<string, unknown>> {
    const id = newId();
    const now = new Date(this.now());
    const receipt = await this.saveEvent({
      id,
      kind: "decision",
      actorKind: "bot",
      actorId: profile,
      botId: profile,
      cardId: args.card_id ?? null,
      topic: args.topic ?? null,
      forUser: args.forUser ?? null,
      sourceEvent: args.sourceEvent ?? null,
      title: args.title,
      detail: args.detail ?? null,
      level: args.level ?? null,
      amount: args.amount ?? null,
      status: "settled",
      settledByKind: "bot",
      settledBy: profile,
      settledAt: now,
      deliveredAt: now,
      createdAt: now,
    });
    if (receipt.fresh) this.changed();
    return { id: receipt.id, recorded: true, bot: profile };
  }

  /**
   * Records a Bot's request for a person to take its computer over for one step, tells people and
   * returns what the Bot reads. A Bot has one request at a time in each person's conversation:
   * asking again while one waits rewords that one.
   */
  async askTakeover(
    profile: string,
    args: TakeoverArgs,
    { topic = null, forUser = null }: Origin = {},
  ): Promise<Record<string, unknown>> {
    const now = new Date(this.now());
    const result = await this.db.transaction(
      async (tx) => {
        const [waiting] = await tx
          .select({ id: decision.id, title: decision.title })
          .from(decision)
          .where(
            and(
              waitingTakeoverOf(profile),
              forUser === null ? isNull(decision.forUser) : eq(decision.forUser, forUser),
            ),
          )
          .limit(1);
        if (waiting) {
          if (waiting.title !== args.step)
            await tx
              .update(decision)
              .set({ title: args.step, detail: args.detail ?? null, createdAt: now })
              .where(eq(decision.id, waiting.id));
          return { id: waiting.id, fresh: false };
        }
        const id = newId();
        await tx.insert(decision).values({
          id,
          kind: "takeover",
          topic,
          forUser,
          actorKind: "bot",
          actorId: profile,
          botId: profile,
          title: args.step,
          detail: args.detail ?? null,
          options: TAKEOVER_OPTIONS,
          status: "pending",
          createdAt: now,
        });
        return { id, fresh: true };
      },
      { behavior: "immediate" },
    );
    this.changed();
    if (result.fresh) void this.tell(result.id);
    return {
      id: result.id,
      message:
        "A person was asked to take your computer over for this step. Stop using the computer and end this turn now; do not wait for them in it. When they hand it back, or say they cannot do it now, you are told in your Bot Chat, and you carry on from there.",
    };
  }

  /** Records options a Bot asks people to review one by one, tells them and returns what the Bot reads. */
  async askReview(profile: string, args: ReviewArgs & Origin): Promise<Record<string, unknown>> {
    const options: DecisionOption[] = args.items.map((item, index) => ({
      id: String(index + 1),
      label: item.label,
    }));
    const details: Record<string, string> = {};
    args.items.forEach((item, index) => {
      if (item.detail) details[String(index + 1)] = item.detail;
    });
    const id = newId();
    const receipt = await this.saveEvent({
      id,
      kind: "review",
      actorKind: "bot",
      actorId: profile,
      botId: profile,
      cardId: args.card_id ?? null,
      topic: args.topic ?? null,
      forUser: args.forUser ?? null,
      sourceEvent: args.sourceEvent ?? null,
      title: args.title,
      detail: args.detail ?? null,
      options,
      amount: args.amount ?? null,
      data: { details, verdicts: [] },
      status: "pending",
      createdAt: new Date(this.now()),
    });
    if (!receipt.fresh) return { id: receipt.id, recorded: true };
    this.changed();
    void this.tell(id);
    return {
      id,
      waiting: true,
      message:
        "Recorded as a review for a person: they approve, change or skip each option. Do not wait for it in this turn; carry on with the work that does not depend on it. Their verdicts arrive in your Bot Chat.",
    };
  }

  /** Settles a waiting review with a person's verdict on each of its options. */
  answerReview(
    actor: Exclude<Actor, { kind: "system" }>,
    input: AnswerReviewInput,
  ): Promise<DecisionView> {
    return this.settle(actor, input.id, REVIEW_KINDS, (row) => {
      const ids = (row.options ?? []).map((option) => option.id);
      const named = input.verdicts.map((each) => each.id);
      if (named.length !== ids.length || ids.some((id) => !named.includes(id)))
        throw new BadChoice("a verdict for every option");
      return {
        choice: "reviewed",
        data: {
          ...row.data,
          verdicts: input.verdicts.map((each) => ({
            id: each.id,
            verdict: each.verdict,
            note: each.note || null,
          })),
        },
      };
    });
  }

  /**
   * Settles one waiting decision of `kinds` in one transaction with the fields `fields` returns
   * (which throws to refuse the answer), then delivers it and returns its view.
   */
  private async settle(
    actor: Exclude<Actor, { kind: "system" }>,
    id: string,
    kinds: ReadonlySet<Row["kind"]>,
    fields: (row: Row, tx: Tx) => Settling | Promise<Settling>,
    registration?: { device: string; sessionId: string | undefined },
  ): Promise<DecisionView> {
    const settled = await this.db.transaction(
      async (tx) => {
        const [row] = await tx.select().from(decision).where(eq(decision.id, id)).limit(1);
        if (registration) {
          if (actor.kind !== "person" || !registration.sessionId) throw new ORPCError("FORBIDDEN");
          // Signing out or revoking the device must win even between the worker's check and tap.
          const [current] = await tx
            .select({ id: notificationDevice.id })
            .from(notificationDevice)
            .innerJoin(session, eq(session.id, notificationDevice.sessionId))
            .where(
              and(
                eq(notificationDevice.id, registration.device),
                eq(notificationDevice.enabled, true),
                eq(notificationDevice.userId, actor.id),
                eq(session.userId, actor.id),
                eq(session.id, registration.sessionId),
                gt(session.expiresAt, new Date(this.now())),
              ),
            )
            .limit(1);
          if (!current) throw new ORPCError("FORBIDDEN");
        }
        if (!row || !kinds.has(row.kind)) throw new DecisionNotFound(id);
        if (row.status !== "pending") throw new AlreadySettled(id);
        await tx
          .update(decision)
          .set({
            ...(await fields(row, tx)),
            status: "settled",
            settledByKind: actor.kind,
            settledBy: actor.id,
            settledAt: new Date(this.now()),
          })
          .where(and(eq(decision.id, row.id), eq(decision.status, "pending")));
        return row.id;
      },
      { behavior: "immediate" },
    );
    this.afterSettled(settled);
    const view = await readDecision(this.db, settled);
    if (!view) throw new DecisionNotFound(settled);
    return view;
  }

  /** Notes who took the Bot's computer over for its waiting request, once they have it. */
  async takeoverTaken(id: string, userId: string): Promise<void> {
    await this.db
      .update(decision)
      .set({ data: { takenBy: userId, takenAt: this.now() } })
      .where(and(eq(decision.id, id), eq(decision.status, "pending")));
    this.changed();
  }

  /**
   * Settles the Bot's waiting takeover request once its computer is back with it, which tells the
   * Bot in its Bot Chat to carry on. Nothing when no request waits.
   */
  async handBack(actor: Exclude<Actor, { kind: "system" }>, botId: string): Promise<void> {
    const settled = await this.db
      .update(decision)
      .set({
        status: "settled",
        choice: "done",
        settledByKind: actor.kind,
        settledBy: actor.id,
        settledAt: new Date(this.now()),
      })
      .where(and(waitingTakeoverOf(botId), isFor(actor.kind === "person" ? actor.id : null)))
      .returning({ id: decision.id });
    for (const { id } of settled) this.afterSettled(id);
  }

  /** Parks the escalation's card until its answer; the deadline bounds the wait. */
  private async park(
    botId: string,
    cardId: string,
    title: string,
    deadline: Date,
  ): Promise<boolean> {
    try {
      const hub = await this.hermes();
      const reason = `Waiting for a person's decision by ${deadline.toISOString()}: ${title}`;
      return await hub.onCard(botId, cardId, async (id, call) => {
        const result = await applyToCard(call, { op: "schedule", id, reason });
        if (result.op !== "schedule") throw new BindingError("mismatch");
        if ("value" in result.outcome) return result.outcome.value?.status === "scheduled";
        const read = await applyToCard(call, { op: "readCard", id });
        return read.op === "readCard" && boardValue(read.outcome)?.status === "scheduled";
      });
    } catch (error) {
      this.options.log?.(`decisions: card ${cardId} was not parked (${String(error)})`);
      return false;
    }
  }

  // ── A person's answers ────────────────────────────────────────────────────

  /**
   * Settles a waiting escalation, held draft or takeover request with a person's choice and
   * delivers it to the Bot's work.
   */
  async answer(
    actor: Exclude<Actor, { kind: "system" }>,
    input: { id: string; choice: string; note?: string },
    owner = false,
    registration?: { device: string; sessionId: string | undefined },
    // The person a Bot answers for, whose rights an accepted rule needs.
    userId: string | null = actor.kind === "person" ? actor.id : null,
  ): Promise<DecisionView> {
    let effects: RuleEffects = { opened: null, settled: [] };
    const view = await this.settle(
      actor,
      input.id,
      ANSWERED_KINDS,
      async (row, tx) => {
        if (forOwner(row) && !owner) throw new OwnerOnly(input.id);
        // A takeover is done only by handing the computer back (`handBack`); its card declines it.
        const allowed =
          row.kind === "takeover"
            ? input.choice === "declined"
            : labelOf(row, input.choice) !== null;
        if (!allowed) throw new BadChoice(input.choice);
        const answer = { choice: input.choice, note: input.note || null };
        if (row.kind !== "rule") return answer;
        effects = await answerRuleIn(tx, actor, { userId, owner }, row, input.choice, this.now());
        // The people who asked hear of it in a note, so no Bot is woken for it.
        return { ...answer, deliveredAt: new Date(this.now()) };
      },
      registration,
    );
    if (view.kind === "rule") {
      ruleDesk(this.db).settled();
      this.ruleChanged(effects);
      void this.tellAskers(view.id);
    }
    return view;
  }

  /**
   * Tells people about the records a change of a working rule opened and settled (company/rules.ts
   * writes both with the rule itself).
   */
  ruleChanged({ opened, settled }: RuleEffects): void {
    if (opened === null && settled.length === 0) return;
    for (const id of settled) {
      this.afterSettled(id);
      void this.tellAskers(id);
    }
    this.changed();
    if (opened) void this.tell(opened);
  }

  /** Tells whoever answers for a proposed rule that it waits. */
  ruleProposed(id: string): void {
    this.changed();
    void this.tell(id);
  }

  /**
   * Reminds whoever has rules waiting for them, in one note for all of them. Until they answer, a
   * change does not hold in their own work or in a turn nobody stands behind.
   */
  private async remindOfRules(): Promise<void> {
    let notifier;
    try {
      notifier = notifierFor(this.db);
    } catch {
      return;
    }
    const rows = await this.db
      .select()
      .from(decision)
      .where(and(eq(decision.kind, "rule"), eq(decision.status, "pending")));
    const now = this.now();
    const due = (row: Row) => {
      if (row.remindedAt) return row.remindedAt.getTime() + RULE_REMIND_AGAIN_MS <= now;
      const { since } = ruleChangeSchema.safeParse(row.data).data ?? {};
      return (since ?? row.createdAt.getTime()) + RULE_REMIND_MS <= now;
    };
    for (const forUser of new Set(rows.filter(due).map((row) => row.forUser))) {
      const waiting = rows.filter((row) => row.forUser === forUser);
      // Marked first: a reminder lost to a restart is better than one sent every minute.
      await this.db
        .update(decision)
        .set({ remindedAt: new Date(now) })
        .where(
          inArray(
            decision.id,
            waiting.map(({ id }) => id),
          ),
        );
      await notifier.hear({
        kind: "note",
        eventId: `rules-waiting:${forUser ?? "owner"}:${now}`,
        fact: {
          kind: "rulesWaiting",
          botId: "",
          botName: "",
          count: waiting.length,
          ...(forUser ? { forUser } : { forOwner: true as const }),
        },
      });
    }
  }

  /** Tells everyone whose change of a rule an owner or lead answered what became of it. */
  private async tellAskers(id: string): Promise<void> {
    let notifier;
    try {
      notifier = notifierFor(this.db);
    } catch {
      return;
    }
    const view = await readDecision(this.db, id);
    const change = ruleChangeSchema.safeParse(view?.data).data;
    // One the server closed waits on in the record that replaced it.
    if (!view || !change || view.settledBy?.kind === "system") return;
    const outcome = view.choice === "undo" || view.choice === "edit" ? view.choice : "keep";
    for (const asker of change.askers) {
      if (asker === view.settledBy?.id) continue;
      await notifier.hear({
        kind: "note",
        eventId: `${id}:${asker}`,
        fact: {
          kind: "ruleSettled",
          botId: "",
          botName: "",
          forUser: asker,
          title: view.title ?? "",
          outcome,
          note: view.note,
        },
      });
    }
  }

  /**
   * Reverses an answered escalation (to another option) or a Bot's own decision (with a reason),
   * as a decision of its own that reaches the Bot the same way.
   */
  async reverse(
    actor: Exclude<Actor, { kind: "system" }>,
    input: { id: string; choice?: string; note?: string },
    owner = false,
  ): Promise<DecisionView> {
    const id = await this.db.transaction(
      async (tx) => {
        const [row] = await tx.select().from(decision).where(eq(decision.id, input.id)).limit(1);
        if (!row) throw new DecisionNotFound(input.id);
        if (forOwner(row) && !owner) throw new OwnerOnly(input.id);
        if (row.status !== "settled" || (row.kind !== "escalation" && row.kind !== "decision"))
          throw new NotReversible(input.id);
        const [latest] = await tx
          .select()
          .from(decision)
          .where(eq(decision.reverses, row.id))
          .orderBy(desc(decision.createdAt), desc(decision.id))
          .limit(1);
        const current = latest ?? row;
        if (row.kind === "escalation") {
          if (!input.choice || !labelOf(row, input.choice) || input.choice === current.choice)
            throw new BadChoice(input.choice ?? "");
        } else if (latest) throw new NotReversible(input.id);
        const now = new Date(this.now());
        const made = newId();
        await tx.insert(decision).values({
          id: made,
          kind: "reversal",
          actorKind: actor.kind,
          actorId: actor.id,
          botId: row.botId,
          cardId: row.cardId,
          topic: row.topic,
          forUser: row.forUser,
          title: row.title,
          options: row.options,
          choice: row.kind === "escalation" ? (input.choice ?? null) : null,
          note: input.note || null,
          data: { was: current.choice },
          status: "settled",
          settledByKind: actor.kind,
          settledBy: actor.id,
          settledAt: now,
          reverses: row.id,
          createdAt: now,
        });
        return made;
      },
      { behavior: "immediate" },
    );
    this.changed();
    this.deliverLater(id);
    const view = await readDecision(this.db, id);
    if (!view) throw new DecisionNotFound(id);
    return view;
  }

  /** Applies the silence default of every escalation whose deadline passed. */
  private async settleDue(): Promise<void> {
    const due = await this.db
      .select({ id: decision.id })
      .from(decision)
      .where(
        and(
          eq(decision.status, "pending"),
          eq(decision.kind, "escalation"),
          lte(decision.deadline, new Date(this.now())),
        ),
      );
    for (const { id } of due) {
      const changed = await this.db
        .update(decision)
        .set({
          status: "settled",
          choice: sql`${decision.silenceDefault}`,
          settledByKind: "system",
          settledBy: null,
          settledAt: new Date(this.now()),
        })
        .where(and(eq(decision.id, id), eq(decision.status, "pending")))
        .returning({ id: decision.id });
      if (changed.length > 0) this.afterSettled(id);
    }
  }

  /** Reads the cards of waiting escalations beside the sweep, so a slow Hermes holds no deadline. */
  private closeLater(): void {
    this.closing ??= this.closeEnded()
      .catch((error: unknown) => {
        this.options.log?.(`decisions: could not check the cards (${String(error)})`);
      })
      .finally(() => {
        this.closing = null;
      });
  }

  /**
   * Settles each waiting escalation whose card ended, with no choice and no turn for the Bot: the
   * work it asked about is over. A person can still choose an option afterwards (`reverse`).
   */
  private async closeEnded(): Promise<void> {
    const waiting = await this.db
      .select({
        id: decision.id,
        botId: decision.botId,
        cardId: decision.cardId,
        createdAt: decision.createdAt,
      })
      .from(decision)
      .where(
        and(
          eq(decision.status, "pending"),
          eq(decision.kind, "escalation"),
          isNotNull(decision.botId),
          isNotNull(decision.cardId),
        ),
      );
    if (waiting.length === 0) return;
    const hub = await this.hermes();
    for (const { id, botId, cardId, createdAt } of waiting) {
      if (this.stopped) return;
      if (!botId || !cardId) continue;
      const ended = await hub
        .onCard(botId, cardId, async (card, call) =>
          endedSince(await cardDetail(call, card), createdAt),
        )
        // An unreachable home says nothing about its card.
        .catch(() => false);
      if (!ended) continue;
      const now = new Date(this.now());
      const closed = await this.db
        .update(decision)
        .set({
          status: "settled",
          choice: null,
          settledByKind: "system",
          settledBy: null,
          settledAt: now,
          deliveredAt: now,
        })
        .where(and(eq(decision.id, id), eq(decision.status, "pending")))
        .returning({ id: decision.id });
      if (closed.length > 0) this.afterSettled(id);
    }
  }

  private afterSettled(id: string): void {
    this.changed();
    void this.schedule();
    try {
      void notifierFor(this.db).hear({ kind: "answered", key: `decision:${id}` });
    } catch {
      // Notifications are not running in this process.
    }
    this.deliverLater(id);
  }

  /** Times the next deadline; a sweep each minute catches anything a timer missed. */
  private async schedule(): Promise<void> {
    if (this.stopped) return;
    const [next] = await this.db
      .select({ deadline: decision.deadline })
      .from(decision)
      .where(and(eq(decision.status, "pending"), eq(decision.kind, "escalation")))
      .orderBy(asc(decision.deadline))
      .limit(1);
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (!next?.deadline || this.stopped) return;
    const wait = Math.min(Math.max(next.deadline.getTime() - this.now(), 0), MAX_TIMER_MS);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.settleDue().then(() => this.schedule());
    }, wait);
    this.timer.unref?.();
  }

  // ── Telling people ────────────────────────────────────────────────────────

  private async tell(id: string): Promise<void> {
    let notifier;
    try {
      notifier = notifierFor(this.db);
    } catch {
      return;
    }
    const view = await readDecision(this.db, id);
    const rule = view?.kind === "rule" ? ruleChangeSchema.safeParse(view.data).data : undefined;
    if (view && rule) {
      const by = rule.proposed && view.bot ? view.bot : null;
      const proposer =
        by &&
        ((await this.hermes()
          .then((hub) => hub.botName(by))
          .catch(() => null)) ||
          by);
      await notifier.hear({
        kind: "ask",
        key: `decision:${id}`,
        fact: {
          kind: "rule",
          // About the rule, not about the Bot that wrote it down: its level does not silence it.
          botId: "",
          botName: "",
          decisionId: id,
          title: view.title ?? "",
          person: proposer ?? rule.askedBy,
          scope: rule.scope,
          change: rule.proposed
            ? "proposed"
            : rule.before === null
              ? "added"
              : rule.after === null
                ? "removed"
                : "changed",
          ...(view.forUser ? { forUser: view.forUser } : { forOwner: true as const }),
        },
      });
      return;
    }
    if (!view?.bot) return;
    const about = {
      ...(view.forUser ? { forUser: view.forUser } : {}),
      ...(view.cardId ? { onCard: true as const } : {}),
    };
    const hub = await this.hermes().catch(() => null);
    const name = (await hub?.botName(view.bot).catch(() => null)) || view.bot;
    if (view.kind === "review") {
      await notifier.hear({
        kind: "ask",
        key: `decision:${id}`,
        fact: {
          kind: "review",
          ...about,
          botId: view.bot,
          botName: name,
          decisionId: id,
          title: view.title ?? "",
        },
      });
      return;
    }
    if (view.kind === "takeover") {
      await notifier.hear({
        kind: "ask",
        key: `decision:${id}`,
        fact: {
          kind: "takeover",
          ...about,
          botId: view.bot,
          botName: name,
          decisionId: id,
          step: view.title ?? "",
        },
      });
      return;
    }
    const recommended = view.options.find((option) => option.id === view.recommendation);
    const other = view.options.find((option) => option.id !== recommended?.id);
    await notifier.hear({
      kind: "ask",
      key: `decision:${id}`,
      fact: {
        kind: "decision",
        ...about,
        botId: view.bot,
        botName: name,
        decisionId: id,
        title: view.title ?? "",
        recommendation: recommended?.label ?? null,
        // A draft has no recommendation: its notice offers Send and Cancel.
        actions: recommended
          ? [recommended, other].filter((option) => option !== undefined)
          : view.options.slice(0, 2),
        ...(forOwner(view) ? { forOwner: true as const } : {}),
      },
    });
  }

  // ── Delivering ────────────────────────────────────────────────────────────

  /** Delivers one settled decision after the ones before it; a failure waits for the next sweep. */
  private deliverLater(id: string): void {
    if (this.delivering.has(id)) return;
    this.delivering.add(id);
    this.queue = this.queue
      .then(() => this.deliver(id))
      .catch((error: unknown) => {
        this.options.log?.(`decisions: ${id} did not reach its Bot yet (${String(error)})`);
      })
      .finally(() => this.delivering.delete(id));
  }

  private async deliver(id: string): Promise<void> {
    if (this.stopped) return;
    const [row] = await this.db.select().from(decision).where(eq(decision.id, id)).limit(1);
    if (!row || row.deliveredAt || row.status !== "settled" || !row.botId) return;
    const [original] = row.reverses
      ? await this.db.select().from(decision).where(eq(decision.id, row.reverses)).limit(1)
      : [];
    const who =
      row.settledByKind === "person" && row.settledBy
        ? ((await namesOf(this.db, [row.settledBy])).get(row.settledBy) ?? null)
        : null;
    const hub = await this.hermes();
    const card = row.cardId;
    if (card) {
      const botId = row.botId;
      const closed = await hub.onCard(botId, card, async (id, call, profile) => {
        const detail = await cardDetail(call, id);
        // Nobody answered, and the card ended before its default could apply.
        if (
          row.kind === "escalation" &&
          row.settledByKind === "system" &&
          endedSince(detail, row.createdAt)
        )
          return true;
        // A deleted card takes no comment; the answer still reaches the Bot's chat.
        if (!detail) return false;
        if (detail.task.id !== id) throw new BindingError("changed");
        // Another Bot does the work by now, for whoever gave it that Bot; it asked nothing.
        if (detail.task.assignee && detail.task.assignee !== profile) return false;
        if (row.settledByKind === "person" && row.settledBy)
          await hub.answered(botId, card, id, row.settledBy);
        const body = decisionMark(row.id) + "\n" + cardText(row, original ?? null, who);
        if (!detail.comments.some((c) => c.author === "novogent" && c.body === body)) {
          const comment = await applyToCard(call, { op: "comment", id, body, author: "novogent" });
          if (comment.op !== "comment") throw new BindingError("mismatch");
          boardValue(comment.outcome);
        }
        if (
          detail.task.status === "scheduled" &&
          !(await cardHeld(this.db, botId, card, row.id)) &&
          (await hub.stands(botId, id))
        ) {
          const ready = await applyToCard(call, { op: "makeReady", id });
          if (ready.op !== "makeReady" || !boardValue(ready.outcome))
            throw new BindingError("mismatch");
        }
        return false;
      });
      if (closed) {
        await this.db
          .update(decision)
          .set({ choice: null, deliveredAt: new Date(this.now()) })
          .where(eq(decision.id, row.id));
        this.changed();
        return;
      }
    }
    // A person's decision starts the Bot's turn with a person's rights; a silence default has none.
    const chat = await hub.chatFor(row);
    if (chat)
      await hub.send(row.botId, turnText(row, original ?? null, who), chat.by, chat.topic, row.id);
    await this.db
      .update(decision)
      .set({ deliveredAt: new Date(this.now()) })
      .where(eq(decision.id, row.id));
    this.changed();
  }
}

const desks = new WeakMap<Database, DecisionDesk>();

/** The decision desk of the installation that owns `db`, made on first use. */
export function decisionDesk(
  { db, hermes, installations }: CompanySource,
  options?: { log?: (line: string) => void },
): DecisionDesk {
  let desk = desks.get(db);
  if (!desk) {
    desk = new DecisionDesk(db, async () => deskHermes({ db, hermes, installations }), options);
    desks.set(db, desk);
  }
  return desk;
}
