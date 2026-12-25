import { randomUUID } from "node:crypto";

import type { Database } from "@novogent/db";
import { session, user } from "@novogent/db/schema/auth";
import { notificationDevice } from "@novogent/db/schema/notifications";
import { ORPCError } from "@orpc/server";
import { decision, type DecisionOption } from "@novogent/db/schema/company";
import { goal, workLink } from "@novogent/db/schema/goals";
import { kanban, NoSuchTopic, type Author } from "@novogent/hermes";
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
  FROM_NOW_ON,
  lastingOf,
  lastsUntil,
  type Lasting,
  OWN_ANSWER,
  reviewVerdictSchema,
  type AnswerReviewInput,
  type DecisionView,
  type DecisionsPage,
  type ReviewItem,
  type WaitingDecisions,
} from "../schemas/company";
import type { BotRight } from "@novogent/auth/bot-access";
import { BOT_CHAT, holderOf } from "@novogent/auth/conversations";
import { readSharedOne } from "@novogent/auth/shared-conversations";
import { accessFor, type Access } from "../access/access";
import { authorityOf, keepingMark } from "../access/authority";
import type { ServerContext } from "../context";
import { cardHeld } from "./budget";
import { conversationFor } from "./conversations";
import { cardStands } from "./standing-work";
import { decisionMark } from "./decision-mark";
import { workOf, type SendWork, type SentIn } from "./earlier-sends";
import { CompanyDesk } from "./desk";
import {
  actionNameSchema,
  ALLOW,
  checkOwnerAction,
  DECLINE,
  ownerActionOf,
  standingActionsOf,
  checkStandingActions,
  ownerActionOptions,
  ownerActionText,
  runOwnerAction,
  type OwnerAction,
} from "./owner-action";
import { shownName } from "./organization";
import { sharedTopic } from "./shared";
import {
  gaveStanding,
  notReversed,
  sentAtOnce,
  standingRows,
  standingSend,
  waysOf,
} from "./standing-permissions";
import { quoted } from "./turn";
import { foldText } from "../schemas/fold-text";
import type { DraftBasis } from "../schemas/draft-basis";
import { copyKeyOf } from "../schemas/held-action";
import type { SendSuggestion } from "../schemas/send-trust";
import { writtenOut } from "../schemas/written-out";
import { ruleChangeSchema } from "../schemas/rules";
import { answerRuleIn, ruleDesk, type RuleEffects } from "./rules";
import type { Actor, Tx } from "@novogent/db/audit";

// Decisions and escalations (ADR-024): a Bot's escalation waits for a person without a timeout,
// an answer from a notification, the Decisions screen or the chat reaches the Bot's work. One nobody
// answers takes its silence default at its deadline, also across a restart, but only where that
// option cannot spend, send, delete or give access; every other one stays open past its deadline.

type Row = typeof decision.$inferSelect;
/** What an answer writes on its decision. */
type Settling = Pick<typeof decision.$inferInsert, "choice" | "note" | "data" | "deliveredAt">;

/** What an escalation is about: the closed list's lines and what may not happen unanswered. */
const ESCALATION_ABOUT = [
  "spending",
  "sending",
  "deleting",
  "access",
  "legal",
  "account-health",
  "goal-conflict",
  "other",
  "none",
] as const;

const costs = (amount: { value: number } | null | undefined) => (amount?.value ?? 0) > 0;

/**
 * Whether nobody's answer may stand for one. It reads the facts recorded with the question and never
 * the options' words, and a question that does not say what it is about stays open.
 */
const silenceMay = (facts: {
  about?: string | undefined;
  /** The sums the question and a permission it asks for name. */
  sums: readonly ({ value: number } | null | undefined)[];
  forOwner: boolean;
  outside: boolean;
}): boolean =>
  facts.about === "none" && !facts.sums.some(costs) && !facts.forOwner && !facts.outside;

/** The escalation a Bot sends with the `escalate` tool; options are named by their own words. */
export const escalationArgs = z
  .object({
    title: z.string().trim().min(1).max(200),
    detail: z.string().trim().max(4000).optional(),
    /** Left out with an `action`, whose choices and default are Novogent's own. */
    options: z.array(z.string().trim().min(1).max(120)).min(2).max(6).optional(),
    recommendation: z.string().trim().min(1).max(120).optional(),
    cost_of_waiting: z.string().trim().min(1).max(500),
    /** Left out, the question counts as one silence may not settle. */
    about: z.enum(ESCALATION_ABOUT).optional(),
    /** Needed where silence may settle the question, and applied nowhere else. */
    silence_default: z.string().trim().min(1).max(120).optional(),
    deadline_minutes: z
      .number()
      .int()
      .min(1)
      .max(60 * 24 * 30),
    card_id: z.string().trim().regex(kanban.CARD_ID).optional(),
    amount: decisionAmountSchema.optional(),
    /** Only an owner of the installation answers it; the answer gives the Bot none of their rights. */
    for_owner: z.boolean().optional(),
    /** One of Novogent's actions with its input, which runs once as the owner who allows it. */
    action: actionNameSchema.optional(),
    input: z.record(z.string(), z.unknown()).optional(),
    /** The kind of decision a person may leave to the Bot from now on, in the same answer. */
    from_now_on: z
      .object({
        covers: z.string().trim().min(10).max(300),
        actions: z.array(actionNameSchema).max(10).default([]),
        each: decisionAmountSchema.optional(),
        days: z.number().int().min(1).max(365).default(90),
      })
      .optional(),
  })
  .superRefine((args, ctx) => {
    if (!args.action) {
      const options = args.options ?? [];
      const labels = options.map((label) => label.toLowerCase());
      if (labels.length === 0)
        ctx.addIssue({ code: "custom", path: ["options"], message: "name at least two options" });
      if (new Set(labels).size !== labels.length)
        ctx.addIssue({ code: "custom", path: ["options"], message: "two options say the same" });
      const silence = silenceMay({
        about: args.about,
        sums: [args.amount, args.from_now_on?.each],
        forOwner: Boolean(args.for_owner || args.from_now_on?.actions.length),
        outside: false,
      });
      for (const key of ["recommendation", "silence_default"] as const)
        if (
          (key === "recommendation" || silence || args[key]) &&
          optionIndex(options, args[key] ?? "") < 0
        )
          ctx.addIssue({ code: "custom", path: [key], message: "must be one of the options" });
    }
    if (args.input && !args.action)
      ctx.addIssue({ code: "custom", path: ["action"], message: "name the action of this input" });
  });
export type EscalationArgs = z.infer<typeof escalationArgs>;

/** A Bot's own decision, recorded with the `record_decision` tool. */
export const recordArgs = z.object({
  title: z.string().trim().min(1).max(200),
  detail: z.string().trim().max(4000).optional(),
  level: z.union([z.literal(1), z.literal(2)]).optional(),
  card_id: z.string().trim().regex(kanban.CARD_ID).optional(),
  amount: decisionAmountSchema.optional(),
  /** The permission that leaves this kind of decision to the Bot, by the id `find_precedent` gave. */
  under: z.string().min(1).max(64).optional(),
});
export type RecordArgs = z.infer<typeof recordArgs>;

export const precedentArgs = z.object({ query: z.string().trim().min(2).max(200) });

/** A send Novogent's plugin held: the tool, its arguments and the fingerprint the plugin made of both. */
export const heldSendArgs = z.object({
  // A connector's tool name is longer than the 64 characters a model provider allows.
  tool: z.string().min(1).max(256),
  args: z.record(z.string(), z.unknown()),
  digest: z.string().regex(/^[0-9a-f]{64}$/),
  /** The kinds of sending command a terminal call matched, by the plugin's names for them. */
  kinds: z
    .array(z.string().regex(/^[a-z][a-z-]{0,31}$/))
    .max(20)
    .optional(),
  /** Hermes's id of the call, by which the log of the Bot's calls says how it ended. */
  call: z.string().min(1).max(256).nullish(),
});
export type HeldSendArgs = z.infer<typeof heldSendArgs>;

/** A Bot's request for a person to take its computer over for one step (`ask_to_take_over`). */
export const takeoverArgs = z.object({
  step: z.string().trim().min(1).max(300),
  detail: z.string().trim().max(2000).optional(),
  /** The website a sign-in is for. */
  site: z.string().trim().max(253).optional(),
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

/**
 * A draft's answers, by the ids people and the plugin name them with. `standing` adds the one that
 * lets the Bot send the same way on its own afterwards.
 */
const draftOptions = (standing: boolean): DecisionOption[] => [
  { id: "send", label: "Send" },
  ...(standing ? [{ id: FROM_NOW_ON, label: "Send, and allow from now on" }] : []),
  { id: "cancel", label: "Cancel" },
];

/**
 * The ways a held call sends: its tool, or each kind of sending command it holds. None for a command
 * whose kind the plugin did not name, which is then never allowed from now on.
 */
const sendWays = ({ tool, kinds = [] }: HeldSendArgs): string[] =>
  tool === "terminal" ? [...new Set(kinds)].map((kind) => `terminal:${kind}`) : [tool];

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
/**
 * The option an unanswered escalation takes at its deadline; null where it stays open. An owner's
 * action always has one, since Novogent's own default there is not to allow it.
 */
export function silenceOf(row: Pick<Row, "silenceDefault" | "amount" | "data">): string | null {
  if (ownerActionOf(row)) return row.silenceDefault;
  const about = row.data?.about;
  return silenceMay({
    about: typeof about === "string" ? about : undefined,
    sums: [row.amount, lastingOf(row)?.each],
    forOwner: forOwner(row),
    outside: row.data?.outside === true,
  })
    ? row.silenceDefault
    : null;
}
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
/** What was decided: the chosen option's words, or the person's own where they picked none. */
const decidedOf = (row: Pick<Row, "options" | "choice" | "note">) =>
  row.choice === OWN_ANSWER ? row.note : labelOf(row, row.choice);
/** Whether an escalation takes the answer: one of its options, or words of the person's own. */
const takesAnswer = (row: Pick<Row, "options">, input: { choice: string; note?: string }) =>
  input.choice === OWN_ANSWER ? Boolean(input.note?.trim()) : labelOf(row, input.choice) !== null;

/** The Bot's other answers that allow the same action, or a way of sending `row` allows. */
async function sameStanding(db: Reader, row: Row): Promise<Row[]> {
  if (!row.botId || (row.kind !== "escalation" && row.kind !== "draft")) return [];
  const allows = new Set([...standingActionsOf(row), ...waysOf(row)]);
  return (await standingRows(db, row.botId, row.kind)).filter(
    (other) =>
      other.id !== row.id &&
      [...standingActionsOf(other), ...waysOf(other)].some((each) => allows.has(each)),
  );
}

/** Who a Bot's answer was given for, kept on the row: its words are theirs, not the Bot's. */
const settledFor = (actor: Actor, userId: string | null) =>
  actor.kind === "bot" && userId ? { settledFor: userId } : {};

/** The person whose words an answer holds: whoever gave it, or had a Bot give it. */
function speakerOf(row: Pick<Row, "settledByKind" | "settledBy" | "data">): string | null {
  if (row.settledByKind === "person") return row.settledBy;
  return row.settledByKind === "bot" && typeof row.data?.settledFor === "string"
    ? row.data.settledFor
    : null;
}

/** Whether an answer adds words of its own to the work, past picking what the Bot wrote. */
const ownWords = (row: Pick<Row, "kind" | "options" | "data" | "note">) =>
  Boolean(row.note) || (reviewOf(row) ?? []).some(({ note }) => note !== null);

/** A card goes on with the words of its answer, so a Bot answers one only for a person. */
function requireSomebody(row: Pick<Row, "cardId">, actor: Actor, userId: string | null): void {
  if (actor.kind === "bot" && row.cardId !== null && userId === null)
    throw new ORPCError("FORBIDDEN", { message: "Nobody is known whom this answer is for." });
}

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
async function tasksOf(db: Reader, rows: Row[]): Promise<Map<string, DecisionView["work"]>> {
  const cards = [...new Set(rows.flatMap((row) => (row.cardId ? [row.cardId] : [])))];
  if (cards.length === 0) return new Map();
  const found = await db
    .select({ cardId: workLink.cardId, title: workLink.title, goal: goal.title })
    .from(workLink)
    .leftJoin(goal, eq(goal.id, workLink.goalId))
    .where(inArray(workLink.cardId, cards));
  return new Map(found.map((each) => [each.cardId, { title: each.title, goal: each.goal }]));
}

/** What people read under the title: the call an owner would allow, then the Bot's own words. */
function detailOf(row: Row): string | null {
  const action = ownerActionOf(row);
  return action ? [ownerActionText(action), row.detail].filter(Boolean).join("\n\n") : row.detail;
}

/** What the waiting drafts of one message to several people share; null for any other decision. */
function copyGroup(row: Pick<Row, "kind" | "status" | "botId" | "topic" | "forUser" | "data">) {
  if (row.kind !== "draft" || row.status !== "pending") return null;
  const key = copyKeyOf(row.data);
  return key && JSON.stringify([row.botId, row.topic, row.forUser, key]);
}

/**
 * How many copies one answer settles at most: the turn that brings it repeats every call, and more
 * of them would not fit the Bot's conversation. The next ones are a decision of their own.
 */
const COPIES_MAX = 30;

/** By each waiting draft, the drafts of its message that one answer settles, the oldest first. */
async function copiesOf(db: Reader, rows: Row[]): Promise<Map<string, Row[]>> {
  const bots = new Set(rows.flatMap((row) => (copyGroup(row) && row.botId ? [row.botId] : [])));
  const byDraft = new Map<string, Row[]>();
  if (bots.size === 0) return byDraft;
  const waiting = await db
    .select()
    .from(decision)
    .where(
      and(
        eq(decision.kind, "draft"),
        eq(decision.status, "pending"),
        inArray(decision.botId, [...bots]),
      ),
    )
    .orderBy(asc(decision.createdAt), asc(decision.id));
  const filling = new Map<string, Row[]>();
  for (const row of waiting) {
    const group = copyGroup(row);
    if (!group) continue;
    const open = filling.get(group);
    const copies = open && open.length < COPIES_MAX ? open : [];
    copies.push(row);
    filling.set(group, copies);
    byDraft.set(row.id, copies);
  }
  return byDraft;
}

async function viewsOf(db: Reader, rows: Row[]): Promise<DecisionView[]> {
  const work = await tasksOf(db, rows);
  const copies = await copiesOf(db, rows);
  const copiesIn = (row: Row): DecisionView["copies"] => {
    const group = copies.get(row.id) ?? [];
    return group.length > 1 ? group.map(({ id, title }) => ({ id, to: title ?? "" })) : null;
  };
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
    detail: detailOf(row),
    level: row.level,
    options: row.options ?? [],
    recommendation: row.recommendation,
    costOfWaiting: row.costOfWaiting,
    amount: row.amount ?? null,
    silenceDefault: silenceOf(row),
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
    copies: copiesIn(row),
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
 * answer, so a list or a count that left some out would hide work that waits. The copies of one
 * message are one decision, which the oldest of them stands for and names.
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
  const views = await viewsOf(db, rows);
  return { decisions: views.filter(({ id, copies }) => !copies || copies[0]?.id === id) };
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
    .select({
      id: decision.id,
      data: decision.data,
      createdAt: decision.createdAt,
      settledAt: decision.settledAt,
    })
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
      if (sentAtOnce(row)) continue;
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

/** How many settled decisions a search for precedents reads, the newest first. */
const PRECEDENTS_READ = 1000;

const foldedWords = (text: string): string[] =>
  foldText(text)
    .folded.split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length >= 3);

/**
 * Whether two folded words are forms of one, as "renewal" and "renew" or "yenileme" and "yeniledik":
 * they begin alike for at least four letters and most of the shorter one.
 */
function sameStem(a: string, b: string): boolean {
  if (a === b) return true;
  const shorter = Math.min(a.length, b.length);
  let alike = 0;
  while (alike < shorter && a[alike] === b[alike]) alike++;
  return alike >= 4 && alike >= shorter * 0.7;
}

/**
 * Earlier settled decisions of `bots` like `query`, for a Bot to follow one level lower (plan 5.4).
 * A case is like it when it holds most of the words in any form; the closest come first.
 */
export async function findPrecedents(
  db: Reader,
  query: string,
  scope: Omit<DecisionScope, "forOwner">,
  limit = 5,
) {
  const asked = [...new Set(foldedWords(query))];
  if (asked.length === 0) return [];
  const settled = await db
    .select()
    .from(decision)
    .where(
      and(
        eq(decision.status, "settled"),
        // A deadline that ran out is nobody's judgment, so no Bot follows it.
        ne(decision.settledByKind, "system"),
        inArray(decision.kind, ["escalation", "decision", "reversal"]),
        inScope({ ...scope, forOwner: false }),
      ),
    )
    .orderBy(desc(decision.createdAt))
    .limit(PRECEDENTS_READ);
  const rows = settled
    .map((row) => {
      const held = [
        ...new Set(foldedWords([row.title, row.detail, row.note].filter(Boolean).join(" "))),
      ];
      return { row, found: asked.filter((word) => held.some((each) => sameStem(word, each))) };
    })
    .filter(({ found }) => found.length > asked.length / 2)
    .sort((a, b) => b.found.length - a.found.length)
    .slice(0, limit)
    .map(({ row }) => row);
  const byPerson = new Set(
    rows.filter((row) => row.settledByKind === "person").map((row) => row.id),
  );
  const views = await viewsOf(db, rows);
  return views.map((view) => ({
    id: view.id,
    kind: view.kind,
    title: view.title,
    decided: decidedOf(view) ?? view.title,
    by: view.settledBy?.name ?? null,
    by_person: byPerson.has(view.id),
    at: new Date(view.settledAt ?? view.createdAt).toISOString(),
    reversed: view.reversedBy !== null,
  }));
}

// ── What a Bot reads ────────────────────────────────────────────────────────

/**
 * A held call's arguments as JSON the Bot repeats exactly. The connection to Hermes rewrites file
 * references, paste markers and marks in the server's text (`unsignedWords`), so whatever could
 * read as one is a JSON escape: it reaches the Bot whole and its call still matches the draft.
 */
const argumentsText = (args: unknown): string =>
  JSON.stringify(args).replace(/"(?:[^"\\]|\\.)*"/g, (text) =>
    text.replace(
      /[[~]|@(?=(?:file|folder|git|url):|diff|staged)|-(?=-- Attached Context ---)/gi,
      (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`,
    ),
  );

/** The ways of sending a draft holds, in words for its Bot. */
const waysText = (row: Pick<Row, "data">): string =>
  waysOf(row)
    .map((way) => (way.startsWith("terminal:") ? `${way.slice(9)} commands` : way))
    .join(" and ");

/** What an answer to a question allowed its Bot from now on, in words for it; "" when nothing. */
function lastingText(row: Row): string {
  const lasting = lastingOf(row);
  const until = lastsUntil(row, row.settledAt?.getTime() ?? 0);
  if (!lasting || until === null || !gaveStanding(row)) return "";
  const more = lasting.actions.filter((name) => name !== ownerActionOf(row)?.name);
  return [
    ` From now on you decide this kind yourself, without escalating: ${quoted(lasting.covers)}.`,
    lasting.each
      ? `Each may spend up to ${lasting.each.value} ${lasting.each.currency}.`
      : "It covers no spending.",
    more.length > 0
      ? `They also allowed you these actions for it: ${more.join(", ")}. Run them yourself with run_novogent_action.`
      : "",
    `Record each such decision with record_decision and under ${row.id}. It ends on ${new Date(until).toISOString()}.`,
    LASTS,
  ]
    .filter(Boolean)
    .join(" ");
}

/** When a Bot may use what was allowed from now on (`standingAccess`). */
const LASTS =
  "This holds in turns a person, a routine or a card stands behind, until somebody takes it back; in a conversation several people read, or in work that started outside the company, ask as before.";

/**
 * The turn that brings a settled decision to its Bot, in English as all Bot-facing text. What people
 * and Bots wrote stands in it as `quoted` strings, so none of it reads as the server's own words.
 */
function turnText(
  row: Row,
  original: Row | null,
  settler: string | null,
  outcome: string | null,
  /** The other drafts of the same message, answered with this one. */
  copies: Row[] = [],
): string {
  const mark = decisionMark(row.id);
  const who = settler ?? "A person";
  const own = row.choice === OWN_ANSWER;
  const note = quoted(row.note ?? "");
  const said = row.note && !own ? ` Their note: ${note}.` : "";
  const title = quoted((original ?? row).title ?? "");
  const option = labelOf(row, row.choice);
  const label = option === null ? null : quoted(option);
  if (row.kind === "reversal" && original && gaveStanding(original)) {
    const lasting = lastingOf(original);
    if (lasting)
      return `${mark}\n${who} took back what you were allowed from now on: ${quoted(lasting.covers)}.${said} Escalate the next one again. What you already decided stays as it is.`;
    const action = ownerActionOf(original);
    return action
      ? `${mark}\n${who} took back what you were allowed from now on: the action ${action.name}.${said} In a turn without an owner, escalate it again when you need it. What already ran stays as it is.`
      : `${mark}\n${who} took back what you were allowed from now on: sending with ${waysText(original)}.${said} Your next message that way waits as a draft again. What already went out stays as it is.`;
  }
  if (row.kind === "reversal" && original) {
    const was = typeof row.data?.was === "string" ? ` (it was: ${quoted(row.data.was)})` : "";
    if (own)
      return `${mark}\n${who} changed the decision on ${title} to an answer in their own words${was}: ${note}.\nCarry on on that basis, and undo what the earlier answer started where you can.`;
    if (label)
      return `${mark}\n${who} changed the decision on ${title} to: ${label}${was}.${said} Carry on on that basis, and undo what the earlier answer started where you can.`;
    return `${mark}\n${who} reversed your decision ${title}.${said} Undo what it started where you can, and carry on without it.`;
  }
  if (row.kind === "draft") {
    const tool = typeof row.data?.tool === "string" ? row.data.tool : "the tool";
    // The arguments are spelled out because a Bot may hold several drafts to the same peer.
    const args = argumentsText(row.data?.args ?? {});
    if (row.data?.suggested)
      return `${mark}\n${who} allowed you to send with ${waysText(row)} from now on, because nearly every draft of yours went out as you wrote it. ${LASTS} Each send is recorded. Nothing has to be sent now.`;
    const all = copies.length + 1;
    const lines = [args, ...copies.map((copy) => argumentsText(copy.data?.args ?? {}))].join("\n");
    if (gaveStanding(row))
      return `${mark}\n${who} sent your held draft to ${title} and allowed you to send with ${waysText(row)} from now on.${said} ${LASTS} Each send is recorded. ${
        copies.length > 0
          ? `Call ${tool} again now ${all} times, once with exactly the arguments of each line, so that every copy goes out:\n${lines}`
          : `Call ${tool} again now with exactly these arguments, so that this one goes out:\n${args}`
      }`;
    if (row.choice === "send")
      return copies.length > 0
        ? `${mark}\n${who} sent your ${all} held drafts of the same message.${said} Call ${tool} again now ${all} times, once with exactly the arguments of each line, and those calls go out; any change makes one wait as a new draft:\n${lines}`
        : `${mark}\n${who} sent your held draft to ${title}.${said} Call ${tool} again now with exactly these arguments, and that one call goes out; any change makes it wait as a new draft:\n${args}`;
    return `${mark}\n${who} cancelled your held draft to ${title}${copies.length > 0 ? ` and the ${copies.length} other copies of it` : ""}.${said} ${
      row.note
        ? "Do not send it as it stands. If the note asks for a change, make it and send the corrected message, which waits as a new draft; else carry on without it."
        : "Do not send it, and carry on without it."
    }`;
  }
  if (row.kind === "takeover") {
    // Hermes tells a Bot nothing when its computer comes back, so this turn is how it learns.
    return row.choice === "done"
      ? `${mark}\n${who} took over your computer for ${title} and handed it back.${said} Look at the screen again, since they may have left it somewhere new, and carry on with the work from there.`
      : `${mark}\n${who} cannot take over your computer for ${title} now.${said} Do not wait for it: carry on with what you can do without that step, and say in your reply what it still holds up.`;
  }
  if (row.kind === "review") {
    const lines = (reviewOf(row) ?? []).map(
      (item, index) =>
        `${index + 1}. ${quoted(item.label)}: ${item.verdict ? VERDICT_WORDS[item.verdict] : "no verdict"}.${item.note ? ` Their note: ${quoted(item.note)}.` : ""}`,
    );
    return `${mark}\n${who} reviewed ${title}:\n${lines.join("\n")}\nGo on with the approved ones, rework the ones to change as their notes say, and drop the skipped ones.`;
  }
  if (row.settledByKind === "system")
    return `${mark}\nNobody answered your escalation ${title} by its deadline, so ${ownerActionOf(row) ? "it was not allowed" : `your silence default applies: ${label ?? ""}`}. Carry on with the work on that basis.`;
  if (own)
    return `${mark}\n${who} answered your escalation ${title} in their own words instead of picking one of your options: ${note}.\nCarry on with the work on that basis.`;
  const action = outcome && ownerActionOf(row);
  if (action && gaveStanding(row))
    return `${mark}\n${who} allowed your escalation ${title}, and Novogent made the call ${action.name} once with the input you recorded.${said} ${outcome} Do not make that call again. They also allowed you the action ${action.name} from now on: run it yourself with run_novogent_action, without escalating.${lastingText(row) || ` ${LASTS}`} Carry on with the work on that basis.`;
  if (action)
    return `${mark}\n${who} allowed your escalation ${title}, and Novogent made the call ${action.name} once with the input you recorded.${said} ${outcome} You have no owner's rights in this turn, so do not call it yourself. Carry on with the work on that basis.`;
  return `${mark}\n${who} answered your escalation ${title}: ${label ?? ""}.${said}${lastingText(row)} Carry on with the work on that basis.`;
}

/** How much of what an approved call answered its card's comment holds. */
const COMMENT_OUTCOME_MAX = 4_000;

/** The comment a card gets, read by its worker when the dispatcher wakes it again. */
function cardText(
  row: Row,
  original: Row | null,
  who: string | null,
  outcome: string | null,
): string {
  const title = quoted((original ?? row).title ?? "");
  const decided = decidedOf(row);
  const label = decided === null ? null : quoted(decided);
  const note = row.note && row.choice !== OWN_ANSWER ? ` Their note: ${quoted(row.note)}.` : "";
  const said = `${note}${outcome ? ` ${outcome.slice(0, COMMENT_OUTCOME_MAX)}` : ""}`;
  const by =
    row.settledByKind === "system"
      ? "the silence default, nobody answered in time"
      : (who ?? "a person");
  if (row.kind === "review") {
    const items = reviewOf(row) ?? [];
    const count = (verdict: string) => items.filter((item) => item.verdict === verdict).length;
    return `Review of ${title}: ${count("approve")} approved, ${count("change")} to change, ${count("skip")} skipped (by ${by}).`;
  }
  if (row.kind === "reversal" && original && gaveStanding(original))
    return `What ${title} allowed from now on was taken back (by ${by}).${said}`;
  if (row.kind === "reversal")
    return label
      ? `Decision changed on ${title}: ${label} (by ${by}).${said}`
      : `Decision ${title} reversed (by ${by}).${said}`;
  return `Decision on ${title}: ${label ?? ""} (by ${by}).${said}${lastingText(row)}`;
}

// ── The desk ────────────────────────────────────────────────────────────────

type Origin = {
  topic?: string | null;
  sourceEvent?: string;
  forUser?: string | null;
  /** Somebody outside may have written the words this work follows, so silence decides nothing. */
  outside?: boolean;
};
type CardCall = (action: BoardAction) => Promise<BoardResult>;

export interface DeskHermes {
  onCard<T>(
    botId: string,
    cardId: string,
    run: (id: string, call: CardCall, profile: string) => Promise<T>,
  ): Promise<T>;
  /**
   * Before words a person wrote go on the card, which keeps running for whoever it runs for: with
   * fewer rights than those, it goes on with no more than both have.
   */
  worded(botId: string, cardId: string, native: string, userId: string): Promise<void>;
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
  /** Refuses a call that could not run once an owner allows it; says whether it can be `standing`. */
  checkAction(botId: string, action: OwnerAction): Promise<{ standing: boolean }>;
  /** Refuses actions no owner could allow the Bot from now on. */
  checkActions(botId: string, names: readonly string[]): Promise<void>;
  /** Runs an allowed call; null until this process has served a request, which its actions need. */
  runAction: ((botId: string, action: OwnerAction, ownerId: string) => Promise<string>) | null;
  botName(botId: string): Promise<string | null>;
}

/** Whether the person still takes part in the topic an answer goes back to. */
async function inTopic(
  source: CompanySource,
  access: Access,
  botId: string,
  topic: string,
): Promise<boolean> {
  if (!access.person) return false;
  if (await readSharedOne(source.db, topic))
    return (await sharedTopic(source.db, access, botId, topic)) !== null;
  if (!access.may(botId, "message")) return false;
  return conversationFor(source, botId, access.person.id, topic).then(
    () => true,
    (error: unknown) => {
      if (error instanceof NoSuchTopic) return false;
      throw error;
    },
  );
}

/**
 * The conversation an answer is told in, and who stands behind the turn it starts: the person whose
 * conversation it is, whoever answered, because what is written there steers the turn. An answer
 * about work goes to whoever gave it, else to the holder of the Bot Chat, when they may see that
 * work; a card carries its answer anyway. A turn no person's answer started has nobody behind it.
 */
export async function answerChat(
  source: CompanySource,
  row: Pick<Row, "botId" | "forUser" | "topic" | "cardId" | "settledByKind" | "settledBy">,
): ReturnType<DeskHermes["chatFor"]> {
  const { botId, forUser, topic, cardId } = row;
  if (!botId) return null;
  const settler = row.settledByKind === "person" ? row.settledBy : null;
  const authorOf = ({ person }: Access) =>
    person && settler ? { id: `person:${person.id}`, name: person.name } : undefined;
  if (topic !== null) {
    const writer = forUser ?? settler;
    const access = writer ? await accessFor(source, writer) : null;
    if (access && (await inTopic(source, access, botId, topic)))
      return { topic, by: authorOf(access) };
    // Nobody who left a topic speaks there, but its other readers still get an answer that is not
    // theirs, with nobody's rights.
    const others = forUser !== settler && (await readSharedOne(source.db, topic)) !== null;
    return forUser === null || others ? { topic, by: undefined } : null;
  }
  const holder = await holderOf(source.db, botId, BOT_CHAT);
  if (!forUser && !settler && !holder) return { topic: null, by: undefined };
  for (const reader of forUser ? [forUser] : [settler, holder]) {
    const access = reader ? await accessFor(source, reader) : null;
    if (!access?.person || (cardId && !access.may(botId, "assign"))) continue;
    if (!access.may(botId, "message")) continue;
    const own = forUser !== null || reader === settler;
    return {
      topic: await conversationFor(source, botId, access.person.id, null),
      by: own ? authorOf(access) : undefined,
    };
  }
  return null;
}

const NEEDS: readonly BotRight[] = ["message", "share", "assign", "manage"];

/** Whether `one` may do everything on the Bots that `other` may. */
const covers = (one: Access, other: Access): boolean =>
  one.owner ||
  NEEDS.every((need) => {
    const mine = one.bots(need);
    return [...other.bots(need)].every((botId) => mine.has(botId));
  });

/**
 * Whom a card that runs for `runsFor` goes on for once it holds words of `writer`: for nobody, which
 * only reads, when neither person's rights hold the other's, because no account has what both have.
 */
export async function cardPerson(
  source: Pick<CompanySource, "db">,
  botId: string,
  runsFor: string | null,
  writer: string,
): Promise<string | null> {
  if (runsFor === null || runsFor === writer) return runsFor;
  const [mine, theirs] = await Promise.all([accessFor(source, writer), accessFor(source, runsFor)]);
  if (covers(mine, theirs)) return runsFor;
  return covers(theirs, mine) && mine.may(botId, "assign") ? writer : null;
}

function deskHermes(source: CompanySource): DeskHermes {
  const server = servers.get(source.db);
  return {
    checkAction: (botId, action) => checkOwnerAction(source, botId, action),
    checkActions: (botId, names) => checkStandingActions(source, botId, names),
    runAction: server
      ? (botId, action, ownerId) => runOwnerAction(server, botId, action, ownerId)
      : null,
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
    async worded(botId, id, cardId, userId) {
      const current = (await authorityOf(source.db, { kind: "card", cardId: id })) ?? null;
      const next = await cardPerson(source, botId, current, userId);
      if (next === current) return;
      const { installationId } = await activeBinding(source.db, botId);
      const home = (await companyHomes(source.db)).find((each) => each.id === installationId);
      if (!home) throw new BindingError("unreachable");
      const asker = await keepingMark(source.db, { kind: "card", cardId: id }, next);
      await handTo(source, home, { id, cardId }, asker);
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
/** The most an escalation's one reminder comes before its deadline: a quarter of its time, or this. */
const REMIND_BEFORE_MS = 24 * 60 * 60_000;
/** When whoever answers an escalation is reminded; null for one without a deadline. */
const remindAt = ({ deadline, createdAt }: Pick<Row, "deadline" | "createdAt">): number | null =>
  deadline &&
  deadline.getTime() - Math.min(REMIND_BEFORE_MS, (deadline.getTime() - createdAt.getTime()) / 4);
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
  /** The approved calls running now, by their decision; each ends in that decision's delivery. */
  private readonly runs = new Map<string, Promise<void>>();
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
    while (this.runs.size > 0) {
      await Promise.all(this.runs.values());
      await this.queue;
    }
  }

  async catchUp(): Promise<void> {
    if (this.stopped) return;
    await this.settleDue();
    this.closeLater();
    await this.remindOfRules();
    await this.remindOfDeadlines();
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
    const action = args.action ? { name: args.action, input: args.input ?? {} } : null;
    const asked = args.from_now_on;
    const lasting: Lasting | null = asked
      ? {
          covers: writtenOut(asked.covers),
          actions: [...new Set([action?.name ?? [], asked.actions].flat())],
          each: asked.each ?? null,
          days: asked.days,
        }
      : null;
    const checked = action ? await (await this.hermes()).checkAction(profile, action) : null;
    if (lasting && lasting.actions.length > 0)
      await (await this.hermes()).checkActions(profile, lasting.actions);
    const ownersOnly = Boolean(action || args.for_owner || lasting?.actions.length);
    const options: DecisionOption[] = checked
      ? ownerActionOptions(checked.standing)
      : (args.options ?? []).map((label, index) => ({ id: String(index + 1), label }));
    // It says yes to the recommendation now and leaves the later ones to the Bot, so it reads as that.
    if (lasting && !action) {
      const label = args.options?.[optionIndex(args.options, args.recommendation ?? "")];
      if (label) options.push({ id: FROM_NOW_ON, label });
    }
    const pick = (named = "") => options[optionIndex(args.options ?? [], named)]?.id ?? null;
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
      recommendation: action ? null : pick(args.recommendation),
      costOfWaiting: args.cost_of_waiting,
      amount: args.amount ?? null,
      deadline,
      data: {
        ...(args.about ? { about: args.about } : {}),
        ...(args.outside ? { outside: true } : {}),
        ...(ownersOnly ? { forOwner: true } : {}),
        ...(action ? { action } : {}),
        ...(lasting ? { lasting } : {}),
      },
      status: "pending",
      createdAt: new Date(now),
    };
    row.silenceDefault = silenceOf({
      silenceDefault: action ? DECLINE : pick(args.silence_default),
      amount: row.amount ?? null,
      data: row.data ?? null,
    });
    const receipt = await this.saveEvent(row);
    if (!receipt.fresh) return { id: receipt.id, recorded: true };
    const parked = args.card_id
      ? await this.park(profile, args.card_id, args.title, deadline)
      : null;
    this.changed();
    void this.schedule();
    void this.tell(row.id);
    const fallback = row.silenceDefault ? labelOf(row as Row, row.silenceDefault) : null;
    return {
      id: row.id,
      waiting: true,
      deadline: deadline.toISOString(),
      message: [
        action
          ? `Recorded for the owners. They read the call ${action.name} with its whole input and allow it or not, in Novogent's words instead of your options. If one allows it by ${deadline.toISOString()}, Novogent makes exactly that call once and tells you what it answered; do not make it yourself.${checked?.standing ? " An owner may also allow you this action from now on, and the answer then says so." : ""}`
          : `Recorded as a decision for ${ownersOnly ? "an owner" : "a person"}. They are asked to answer by ${deadline.toISOString()}. ${
              fallback
                ? `If nobody does, "${fallback}" applies.`
                : "If nobody does, no option applies and the question stays open until somebody answers: act on none of them before that."
            }`,
        lasting
          ? "They may also leave this kind of decision to you from now on; the answer says so when they do. Until then, escalate each one."
          : "",
        args.for_owner && !action
          ? "Their answer gives you none of their rights. To have one of Novogent's actions run for you, escalate with that action and its input."
          : "",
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
   * out once: the first matching call after Send uses the draft up. A call sent in a way a person
   * allowed the Bot from now on goes out too, recorded as a sent draft, when the turn may use that
   * (`standing`). Any other call waits as a draft, the same one while an identical call already waits.
   */
  async holdSend(
    profile: string,
    held: HeldSendArgs,
    {
      topic = null,
      forUser = null,
      standing = false,
      open = false,
      work = null,
      session = null,
    }: Origin & {
      standing?: boolean;
      open?: boolean;
      /** The card or routine the call is part of, which its next attempt reads. */
      work?: SendWork | null;
      session?: string | null;
    } = {},
  ): Promise<Record<string, unknown>> {
    const ways = sendWays(held);
    const under = standing ? await standingSend(this.db, profile, ways) : null;
    const goes = open || under !== null;
    const sentIn = (from: SendWork | null): { sentIn?: SentIn } =>
      from ? { sentIn: { ...from, session, call: held.call ?? null, at: this.now() } } : {};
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
              eq(decision.settledByKind, "person"),
              inArray(decision.choice, ["send", FROM_NOW_ON]),
              notReversed(tx),
              sql`coalesce(json_extract(${decision.data}, '$.released'), 0) = 0`,
            ),
          )
          .orderBy(asc(decision.settledAt))
          .limit(1);
        if (sent) {
          await tx
            .update(decision)
            // A person's Send can reach the Bot in its chat; the message still belongs to the work.
            .set({
              data: { ...sent.data, released: true, ...sentIn(work ?? workOf(sent.data)) },
            })
            .where(eq(decision.id, sent.id));
          return { release: true as const, id: sent.id };
        }
        const [waiting] = await tx
          .select({ id: decision.id })
          .from(decision)
          .where(and(mine, eq(decision.status, "pending")))
          .limit(1);
        const now = new Date(this.now());
        const data = {
          tool: held.tool,
          args: held.args,
          digest: held.digest,
          ways,
          // Whether a permission from now on would let it out, for the counts that suggest one.
          covered: standing,
          ...sentIn(work),
        };
        const sentNow = {
          status: "settled" as const,
          choice: "send",
          settledByKind: "bot" as const,
          settledBy: profile,
          settledAt: now,
          deliveredAt: now,
          data: { ...data, released: true, under, open },
        };
        if (waiting) {
          if (!goes) return { release: false as const, id: waiting.id, fresh: false };
          // Left waiting, a person's Send would have the Bot send the same message twice.
          await tx.update(decision).set(sentNow).where(eq(decision.id, waiting.id));
          return { release: true as const, id: waiting.id, answered: true };
        }
        const { to, words } = draftOf(held.tool, held.args);
        const id = newId();
        const [made] = await tx
          .insert(decision)
          .values({
            id,
            kind: "draft",
            topic,
            forUser,
            actorKind: "bot",
            actorId: profile,
            botId: profile,
            title: to,
            detail: words,
            options: draftOptions(ways.length > 0),
            createdAt: now,
            ...(goes ? sentNow : { status: "pending", data: { ...data, released: false } }),
          })
          .returning();
        if (goes) return { release: true as const, id };
        // People were told of the first copy of a message, and the others join its decision.
        const copy = made ? ((await copiesOf(tx, [made])).get(id) ?? []).length > 1 : false;
        return { release: false as const, id, fresh: !copy };
      },
      { behavior: "immediate" },
    );
    if ("answered" in result) this.afterSettled(result.id);
    else this.changed();
    if (result.release) return { release: true, id: result.id };
    if (result.fresh) void this.tell(result.id);
    return {
      held: true,
      id: result.id,
      message: `Held as a draft for a person: it goes out only when they send it. Do not send it another way.${
        result.fresh
          ? ` Now give the person what they judge it by: call run_novogent_action with action "company.explainDraft" and the input {"id": "${result.id}", "basedOn": [{"title": "what its facts come from", "link": "its address, if it has one"}], "unsure": ["each fact in it you have no source for"]}, in the message's language. Leave unsure empty when there is none.`
          : ""
      } Carry on with the rest of the work; you are told in your Bot Chat what they chose. [Novogent draft ${result.id}]`,
    };
  }

  /**
   * Lets a Bot send one way from now on, as an owner said yes to on the count of its drafts: the
   * same permission a draft's answer gives, which `reverse` ends.
   */
  async allowSends(
    ownerId: string,
    { botId, way, unchanged, of }: Omit<SendSuggestion, "kind">,
  ): Promise<void> {
    const id = newId();
    const now = new Date(this.now());
    await this.db.insert(decision).values({
      id,
      kind: "draft",
      actorKind: "person",
      actorId: ownerId,
      botId,
      title: way,
      options: draftOptions(true),
      choice: FROM_NOW_ON,
      status: "settled",
      settledByKind: "person",
      settledBy: ownerId,
      settledAt: now,
      createdAt: now,
      data: { ways: [way], suggested: { unchanged, of } },
    });
    this.afterSettled(id);
  }

  /**
   * Keeps what a Bot says its waiting draft rests on and where it is not sure, for the person who
   * decides it. The copies of one message share it.
   */
  async explainDraft(profile: string, id: string, basis: DraftBasis): Promise<void> {
    await this.db.transaction(
      async (tx) => {
        const [row] = await tx.select().from(decision).where(eq(decision.id, id)).limit(1);
        if (row?.kind !== "draft" || row.botId !== profile) throw new DecisionNotFound(id);
        if (row.status !== "pending") throw new AlreadySettled(id);
        const copies = (await copiesOf(tx, [row])).get(row.id) ?? [row];
        for (const copy of copies)
          await tx
            .update(decision)
            .set({ data: { ...copy.data, basis } })
            .where(eq(decision.id, copy.id));
      },
      { behavior: "immediate" },
    );
    this.changed();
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
      ...(args.under ? { data: { under: args.under } } : {}),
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
          .select({ id: decision.id, title: decision.title, data: decision.data })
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
              .set({
                title: args.step,
                detail: args.detail ?? null,
                data: { ...waiting.data, site: args.site },
                createdAt: now,
              })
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
          ...(args.site ? { data: { site: args.site } } : {}),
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
    // The person a Bot answers for.
    userId: string | null = actor.kind === "person" ? actor.id : null,
  ): Promise<DecisionView> {
    return this.settle(actor, input.id, REVIEW_KINDS, userId, (row) => {
      const ids = (row.options ?? []).map((option) => option.id);
      const named = input.verdicts.map((each) => each.id);
      if (named.length !== ids.length || ids.some((id) => !named.includes(id)))
        throw new BadChoice("a verdict for every option");
      return {
        choice: "reviewed",
        data: {
          ...row.data,
          ...settledFor(actor, userId),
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
    userId: string | null,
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
        requireSomebody(row, actor, userId);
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
    const [asked] = await this.db
      .select({ data: decision.data })
      .from(decision)
      .where(eq(decision.id, id));
    await this.db
      .update(decision)
      .set({ data: { ...asked?.data, takenBy: userId, takenAt: this.now() } })
      .where(and(eq(decision.id, id), eq(decision.status, "pending")));
    this.changed();
  }

  /**
   * Settles the Bot's waiting takeover request once its computer is back with it, which tells the
   * Bot in its Bot Chat to carry on. Nothing when no request waits. Returns the websites the
   * settled requests were to sign in to.
   */
  async handBack(actor: Exclude<Actor, { kind: "system" }>, botId: string): Promise<string[]> {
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
      .returning({ id: decision.id, data: decision.data });
    for (const { id } of settled) this.afterSettled(id);
    return settled.flatMap(({ data }) => (typeof data?.site === "string" ? [data.site] : []));
  }

  /**
   * Parks the escalation's card until its answer. The deadline bounds the wait only where silence may
   * settle the question.
   */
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
   * Settles a waiting escalation, held draft or takeover request with a person's choice, or an
   * escalation with their own words (`OWN_ANSWER`), and delivers it to the Bot's work.
   */
  async answer(
    actor: Exclude<Actor, { kind: "system" }>,
    input: {
      id: string;
      choice: string;
      note?: string;
      via?: "app" | "notification";
      /** The screen it was given on showed the whole call an owner's action holds. */
      callShown?: true;
      /** The other drafts of the same message that the screen showed with this one. */
      copies?: string[];
    },
    owner = false,
    registration?: { device: string; sessionId: string | undefined },
    // The person a Bot answers for, whose rights an accepted rule needs.
    userId: string | null = actor.kind === "person" ? actor.id : null,
  ): Promise<DecisionView> {
    let effects: RuleEffects = { opened: null, settled: [] };
    const copies: string[] = [];
    const unanswered: string[] = [];
    const view = await this.settle(
      actor,
      input.id,
      ANSWERED_KINDS,
      userId,
      async (row, tx) => {
        if (forOwner(row) && !owner) throw new OwnerOnly(input.id);
        // What a held send and an owner's action wait for is a person's own answer.
        const sends = input.choice === "send" || input.choice === FROM_NOW_ON;
        if (row.kind === "draft" && sends && actor.kind !== "person")
          throw new ORPCError("FORBIDDEN", { message: "Only a person sends a held draft." });
        // Notes and short cards show the title alone, never the call they would let run.
        const shown = input.callShown === true && input.via !== "notification" && !registration;
        if (input.choice === FROM_NOW_ON && (actor.kind !== "person" || !shown))
          throw new ORPCError("FORBIDDEN", {
            message: "A person allows this in Novogent, where all of it is shown.",
          });
        // It lets the Bot send or decide in everybody's turns, so it is for whoever manages the Bot.
        if (
          !ownerActionOf(row) &&
          input.choice === FROM_NOW_ON &&
          !(row.botId && (await accessFor({ db: this.db }, actor.id)).may(row.botId, "manage"))
        )
          throw new ORPCError("FORBIDDEN", {
            message: "Only someone who manages the Bot allows this from now on. Send this one.",
          });
        if (ownerActionOf(row) && (input.choice === ALLOW || input.choice === FROM_NOW_ON)) {
          if (actor.kind !== "person" || !shown)
            throw new ORPCError("FORBIDDEN", {
              message: "An owner allows this in Novogent, where the whole call is shown.",
            });
          // The call runs through the Bot, which acts for nobody who may not talk with it.
          if (!row.botId || !(await accessFor({ db: this.db }, actor.id)).may(row.botId, "talk"))
            throw new ORPCError("FORBIDDEN", {
              message: "Give yourself access to this Bot before you allow this.",
            });
        }
        // A takeover is done only by handing the computer back (`handBack`); its card declines it.
        const allowed =
          row.kind === "takeover"
            ? input.choice === "declined"
            : row.kind === "escalation"
              ? takesAnswer(row, input)
              : labelOf(row, input.choice) !== null;
        if (!allowed) throw new BadChoice(input.choice);
        const answer = { choice: input.choice, note: input.note || null };
        if (row.kind === "draft") {
          // Only what still waits and is this same message; the rest were answered meanwhile.
          const group = (await copiesOf(tx, [row])).get(row.id) ?? [];
          const shown = new Set([row.id, ...(input.copies ?? [])]);
          unanswered.push(...group.filter(({ id }) => !shown.has(id)).map(({ id }) => id));
          for (const copy of group.filter(({ id }) => id !== row.id && shown.has(id))) {
            await tx
              .update(decision)
              .set({
                ...answer,
                // The permission is the answer to one of them, so taking it back ends it whole.
                choice: sends ? "send" : input.choice,
                status: "settled",
                settledByKind: actor.kind,
                settledBy: actor.id,
                settledAt: new Date(this.now()),
                data: { ...copy.data, ...settledFor(actor, userId), copyOf: row.id },
              })
              .where(eq(decision.id, copy.id));
            copies.push(copy.id);
          }
        }
        if (row.kind !== "rule")
          return actor.kind === "bot"
            ? { ...answer, data: { ...row.data, ...settledFor(actor, userId) } }
            : answer;
        effects = await answerRuleIn(tx, actor, { userId, owner }, row, input.choice, this.now());
        // The people who asked hear of it in a note, so no Bot is woken for it.
        return { ...answer, deliveredAt: new Date(this.now()) };
      },
      registration,
    );
    for (const id of copies) this.afterSettled(id);
    // People were told of the first copy alone, so what its answer left waiting is told now.
    if (unanswered[0]) void this.tell(unanswered[0]);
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

  /**
   * Reminds whoever answers an escalation once, while there is still time before its deadline. The
   * notifier sends it as any other note: without a sound in the person's quiet hours.
   */
  private async remindOfDeadlines(): Promise<void> {
    let notifier;
    try {
      notifier = notifierFor(this.db);
    } catch {
      return;
    }
    const now = this.now();
    const waiting = await this.db
      .select()
      .from(decision)
      .where(
        and(
          eq(decision.status, "pending"),
          eq(decision.kind, "escalation"),
          isNull(decision.remindedAt),
          gt(decision.deadline, new Date(now)),
        ),
      );
    for (const row of waiting) {
      const at = remindAt(row);
      if (at === null || at > now) continue;
      // Marked first: a reminder lost to a restart is better than one sent twice.
      const marked = await this.db
        .update(decision)
        .set({ remindedAt: new Date(now) })
        .where(
          and(eq(decision.id, row.id), eq(decision.status, "pending"), isNull(decision.remindedAt)),
        )
        .returning({ id: decision.id });
      const view = marked.length > 0 ? await readDecision(this.db, row.id) : null;
      if (!view?.bot) continue;
      await notifier.hear({
        kind: "note",
        eventId: `decision-reminder:${row.id}`,
        fact: {
          ...(await this.waitingFact(view, view.bot)),
          // An owner's action has Novogent's own words, which read in the server's language only.
          reminder: { silence: ownerActionOf(view) ? null : labelOf(view, view.silenceDefault) },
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
   * Reverses an answered escalation (to another option or the person's own words) or a Bot's own
   * decision (with a reason), as a decision of its own that reaches the Bot the same way. An
   * escalation that asked for an owner's action, or a held send, is reversed only where it allowed the
   * Bot something from now on: that permission ends, and what already ran or went out stays.
   */
  async reverse(
    actor: Exclude<Actor, { kind: "system" }>,
    input: { id: string; choice?: string; note?: string },
    owner = false,
    // The person a Bot answers for.
    userId: string | null = actor.kind === "person" ? actor.id : null,
  ): Promise<DecisionView> {
    const id = await this.db.transaction(
      async (tx) => {
        const [row] = await tx.select().from(decision).where(eq(decision.id, input.id)).limit(1);
        if (!row) throw new DecisionNotFound(input.id);
        if (forOwner(row) && !owner) throw new OwnerOnly(input.id);
        requireSomebody(row, actor, userId);
        const permission = gaveStanding(row);
        // An action that ran cannot be unsaid, and one that was declined is asked for again.
        if (
          row.status !== "settled" ||
          (!permission &&
            ((row.kind !== "escalation" && row.kind !== "decision") || ownerActionOf(row)))
        )
          throw new NotReversible(input.id);
        const [latest] = await tx
          .select()
          .from(decision)
          .where(eq(decision.reverses, row.id))
          .orderBy(desc(decision.createdAt), desc(decision.id))
          .limit(1);
        const current = latest ?? row;
        if (permission) {
          if (latest) throw new NotReversible(input.id);
          if (input.choice) throw new BadChoice(input.choice);
        } else if (row.kind === "escalation") {
          const { choice, note } = input;
          const same =
            choice === current.choice && (choice !== OWN_ANSWER || note === current.note);
          // What lasts is given in answer to the question, on the page that shows its reach.
          if (!choice || choice === FROM_NOW_ON || same || !takesAnswer(row, { choice, note }))
            throw new BadChoice(choice ?? "");
        } else if (latest) throw new NotReversible(input.id);
        const now = new Date(this.now());
        const made = newId();
        // One press ends it, however many answers gave the Bot the same permission.
        const others = permission ? await sameStanding(tx, row) : [];
        const reversalOf = (what: Row, was: Row): typeof decision.$inferInsert => ({
          id: newId(),
          kind: "reversal",
          actorKind: actor.kind,
          actorId: actor.id,
          botId: what.botId,
          // The end of a permission is not the answer a parked card waits for.
          cardId: permission ? null : what.cardId,
          topic: what.topic,
          forUser: what.forUser,
          title: what.title,
          options: what.options,
          note: input.note || null,
          data: {
            ...(forOwner(what) ? { forOwner: true } : {}),
            was: decidedOf(was),
            ...settledFor(actor, userId),
          },
          status: "settled",
          settledByKind: actor.kind,
          settledBy: actor.id,
          settledAt: now,
          reverses: what.id,
          createdAt: now,
        });
        // The Bot hears only of the one a person pressed.
        for (const other of others)
          await tx.insert(decision).values({ ...reversalOf(other, other), deliveredAt: now });
        await tx.insert(decision).values({
          ...reversalOf(row, current),
          id: made,
          choice: row.kind === "escalation" && !permission ? (input.choice ?? null) : null,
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

  /** Applies the silence default of every escalation whose deadline passed, where it has one. */
  private async settleDue(): Promise<void> {
    const due = await this.db
      .select()
      .from(decision)
      .where(
        and(
          eq(decision.status, "pending"),
          eq(decision.kind, "escalation"),
          lte(decision.deadline, new Date(this.now())),
        ),
      );
    for (const row of due) {
      const { id } = row;
      const choice = silenceOf(row);
      if (choice === null) continue;
      const changed = await this.db
        .update(decision)
        .set({
          status: "settled",
          choice,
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

  /** Times the next deadline or reminder; a sweep each minute catches anything a timer missed. */
  private async schedule(): Promise<void> {
    if (this.stopped) return;
    const waiting = await this.db
      .select()
      .from(decision)
      .where(and(eq(decision.status, "pending"), eq(decision.kind, "escalation")));
    const now = this.now();
    const moments = waiting.flatMap((row) => {
      const remind = row.remindedAt ? null : remindAt(row);
      return [
        // A question that stays open has nothing to time once its deadline passed.
        ...(row.deadline && silenceOf(row) !== null ? [row.deadline.getTime()] : []),
        ...(remind !== null && remind > now ? [remind] : []),
      ];
    });
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (moments.length === 0 || this.stopped) return;
    const next = moments.reduce((first, at) => Math.min(first, at));
    const wait = Math.min(Math.max(next - now, 0), MAX_TIMER_MS);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.settleDue()
        .then(() => this.remindOfDeadlines())
        .then(() => this.schedule());
    }, wait);
    this.timer.unref?.();
  }

  // ── Telling people ────────────────────────────────────────────────────────

  /** Whom a decision's note is about and for, whatever it says. */
  private async noteAbout(view: OwnedDecision, bot: string) {
    const hub = await this.hermes().catch(() => null);
    return {
      ...(view.forUser ? { forUser: view.forUser } : {}),
      ...(view.cardId ? { onCard: true as const } : {}),
      botId: bot,
      botName: (await hub?.botName(bot).catch(() => null)) || bot,
      decisionId: view.id,
    };
  }

  /** The note of an escalation or a draft that waits, with the answers it offers. */
  private async waitingFact(view: OwnedDecision, bot: string) {
    // A permission that lasts is given only where the whole message shows.
    const options = view.options.filter((option) => option.id !== FROM_NOW_ON);
    const recommended = options.find((option) => option.id === view.recommendation);
    const other = options.find((option) => option.id !== recommended?.id);
    return {
      kind: "decision" as const,
      ...(await this.noteAbout(view, bot)),
      title: view.title ?? "",
      recommendation: recommended?.label ?? null,
      // A draft has no recommendation: its notice offers Send and Cancel. An owner's action offers
      // nothing there, since the notice does not show the call.
      actions: ownerActionOf(view)
        ? []
        : recommended
          ? [recommended, other].filter((option) => option !== undefined)
          : options.slice(0, 2),
      ...(forOwner(view) ? { forOwner: true as const } : {}),
    };
  }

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
    if (view.kind === "review") {
      await notifier.hear({
        kind: "ask",
        key: `decision:${id}`,
        fact: {
          kind: "review",
          ...(await this.noteAbout(view, view.bot)),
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
          ...(await this.noteAbout(view, view.bot)),
          step: view.title ?? "",
        },
      });
      return;
    }
    await notifier.hear({
      kind: "ask",
      key: `decision:${id}`,
      fact: await this.waitingFact(view, view.bot),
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
    // The turn that brings the draft it was answered with names this copy too.
    if (typeof row.data?.copyOf === "string") return;
    const copies =
      row.kind === "draft"
        ? await this.db
            .select()
            .from(decision)
            .where(
              and(
                eq(decision.botId, row.botId),
                eq(decision.kind, "draft"),
                isNull(decision.deliveredAt),
                sql`json_extract(${decision.data}, '$.copyOf') = ${row.id}`,
              ),
            )
            .orderBy(asc(decision.createdAt), asc(decision.id))
        : [];
    const [original] = row.reverses
      ? await this.db.select().from(decision).where(eq(decision.id, row.reverses)).limit(1)
      : [];
    const hub = await this.hermes();
    const outcome = await this.outcomeOf(row, hub);
    if (outcome === undefined) return;
    const speaker = speakerOf(row);
    const known = speaker ? (await namesOf(this.db, [speaker])).get(speaker) : undefined;
    const person = known ? shownName(known) : null;
    const settler =
      row.settledByKind === "bot" && row.settledBy
        ? { name: await hub.botName(row.settledBy).catch(() => null) }
        : null;
    const bot = settler && (settler.name ? shownName(settler.name) : "A Bot");
    const who = bot ? `${bot}, for ${person ?? "a person"}` : person;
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
        if (speaker && ownWords(row)) await hub.worded(botId, card, id, speaker);
        const body = decisionMark(row.id) + "\n" + cardText(row, original ?? null, who, outcome);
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
    const chat = await hub.chatFor(row);
    if (chat)
      await hub.send(
        row.botId,
        turnText(row, original ?? null, who, outcome, copies),
        chat.by,
        chat.topic,
        row.id,
      );
    await this.db
      .update(decision)
      .set({ deliveredAt: new Date(this.now()) })
      .where(inArray(decision.id, [row.id, ...copies.map(({ id }) => id)]));
    this.changed();
  }

  /**
   * How the call an owner allowed went, for its Bot: null when the decision allowed none, undefined
   * while it still runs, which delivers the decision when it ends. The call is claimed before it is
   * made, so a delivery tried again, or a server that stopped meanwhile, never makes it twice.
   */
  private async outcomeOf(row: Row, hub: DeskHermes): Promise<string | null | undefined> {
    const action = ownerActionOf(row);
    if (!action || !row.botId || (row.choice !== ALLOW && row.choice !== FROM_NOW_ON)) return null;
    if (row.settledByKind !== "person" || !row.settledBy) return null;
    const known = runSchema.safeParse(row.data?.run).data;
    if (known?.outcome) return known.outcome;
    if (this.runs.has(row.id)) return undefined;
    if (known) return this.ran(row, STOPPED_MIDWAY);
    if (!hub.runAction) return undefined;
    const data = { ...row.data, run: { at: this.now() } };
    const claimed = await this.db
      .update(decision)
      .set({ data })
      .where(and(eq(decision.id, row.id), sql`json_extract(${decision.data}, '$.run') is null`))
      .returning({ id: decision.id });
    if (claimed.length === 0) return undefined;
    const run = hub
      .runAction(row.botId, action, row.settledBy)
      .catch((error: unknown) => {
        this.options.log?.(`decisions: ${row.id} did not run (${String(error)})`);
        return "It failed on the server; nothing more is known.";
      })
      .then((outcome) => this.ran({ ...row, data }, outcome))
      // The delivery that started it is still in the queue, and holds the decision until it ends.
      .then(() => this.queue)
      .catch(() => undefined)
      .finally(() => {
        this.runs.delete(row.id);
        this.deliverLater(row.id);
      });
    this.runs.set(row.id, run);
    return undefined;
  }

  private async ran(row: Row, outcome: string): Promise<string> {
    await this.db
      .update(decision)
      .set({ data: { ...row.data, run: { at: this.now(), outcome } } })
      .where(eq(decision.id, row.id));
    return outcome;
  }
}

/** When the call an owner allowed was made, and how it went once it ended. */
const runSchema = z.object({ at: z.number(), outcome: z.string().optional() });
const STOPPED_MIDWAY =
  "The server stopped while it ran, so nobody knows whether it went through. Read what holds now before anything else, and ask again if it did not.";

const desks = new WeakMap<Database, DecisionDesk>();
/** What an approved call runs with, from the last request this process served for the company. */
const servers = new WeakMap<Database, ServerContext>();

/** Keeps everything of a request but who made it; the desk itself starts without a request. */
function keepServer(source: CompanySource & Partial<ServerContext>): void {
  const { db, hermes, trustedOrigins } = source;
  if (!trustedOrigins) return;
  const { installations, frameKey, hookPort, serverPort, installation, templatesDir } = source;
  servers.set(db, {
    db,
    hermes,
    trustedOrigins,
    ...(installations ? { installations } : {}),
    ...(frameKey ? { frameKey } : {}),
    ...(hookPort === undefined ? {} : { hookPort }),
    ...(serverPort === undefined ? {} : { serverPort }),
    ...(installation === undefined ? {} : { installation }),
    ...(templatesDir === undefined ? {} : { templatesDir }),
  });
}

/** The decision desk of the installation that owns `db`, made on first use. */
export function decisionDesk(
  source: CompanySource & Partial<ServerContext>,
  options?: { log?: (line: string) => void },
): DecisionDesk {
  const { db, hermes, installations } = source;
  keepServer(source);
  let desk = desks.get(db);
  if (!desk) {
    desk = new DecisionDesk(db, async () => deskHermes({ db, hermes, installations }), options);
    desks.set(db, desk);
  }
  return desk;
}
