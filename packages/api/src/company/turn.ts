import { user } from "@novogent/db/schema/auth";
import {
  submissionAuthor,
  teammates,
  type BotConnection,
  type TranscriptPage,
  type TranscriptRow,
} from "@novogent/hermes";
import { eq } from "drizzle-orm";
import { z } from "zod";

import type { Asker } from "../access/authority";
import type { Person, ServerContext } from "../context";

/**
 * The account id of the person whose message started the running turn: `running` is the submission
 * Hermes names as that turn's start, and it counts only while it is also the newest message row's.
 * The newest row alone names whoever wrote before a hidden turn, whose row Hermes leaves out. Null
 * for that turn, a routine, a card, another Bot, a messaging app, and once another message joined
 * (`confirmedSubmission` first leaves out those the turn's own person redirected it with).
 * Hermes stores messages it ran as one turn in one row, so every submission of it must be theirs.
 */
export function turnAuthor(rows: readonly TranscriptRow[], running: string | null): string | null {
  const latest = rows
    .filter((row) => row.role === "user")
    .sort((a, b) => (a.row_id ?? 0) - (b.row_id ?? 0))
    .at(-1);
  const [first, ...joined] = rowSubmissions(latest);
  const author = first === running ? submissionAuthor(running) : null;
  return author && joined.every((each) => submissionAuthor(each) === author)
    ? author.slice("person:".length)
    : null;
}

const rowMeta = z.object({
  submission_id: z.string(),
  submission_ids: z.array(z.string()).nullish(),
});

/** Every submission a stored row holds, the turn's first one leading; none without a submission. */
export function rowSubmissions(row: TranscriptRow | undefined): string[] {
  const meta = rowMeta.safeParse(row?.display_metadata);
  if (!meta.success) return [];
  const { submission_id: first, submission_ids: all } = meta.data;
  return [first, ...(all ?? []).filter((each) => each !== first)];
}

/** How far back the turn's message is looked for: pages of the transcript's newest rows. */
const TURN_PAGES = 20;
const TURN_PAGE_ROWS = 100;

/**
 * The transcript's rows from the newest back to the page holding the newest message. A turn of many
 * tool calls puts its message far behind the newest rows, so one page of them would miss it.
 */
export async function rowsToNewestMessage(
  read: (cursor?: string) => Promise<TranscriptPage>,
  wanted: (row: TranscriptRow) => boolean = (row) => row.role === "user",
): Promise<TranscriptRow[]> {
  const rows: TranscriptRow[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < TURN_PAGES; page += 1) {
    const got = await read(cursor);
    rows.push(...got.rows);
    if (got.rows.some(wanted) || !got.nextCursor) break;
    cursor = got.nextCursor;
  }
  return rows;
}

/**
 * The person (`person:<user id>`) whose message started the turn a chat runs now, as Hermes names
 * them, so it also holds for a turn that began before this server did. Null when no turn runs and
 * for a turn no one person started.
 */
export async function runningAuthor(
  bot: Pick<BotConnection, "open" | "runningSubmission">,
  topic: string | null,
): Promise<string | null> {
  const { sessionId } = await bot.open(topic);
  return submissionAuthor(await bot.runningSubmission(topic ?? sessionId));
}

/**
 * A value from outside as one JSON string for a turn the server writes. No line break survives, so
 * it can open no mark of the server's own (`decision-mark.ts`) and reads as what was quoted.
 */
export const quoted = (value: string): string =>
  JSON.stringify(value).replace(
    /[\u0085\u2028\u2029]/g,
    (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );

/** A name in such a turn: one line without the brackets the server's marks and labels open with. */
export const plainName = (name: string): string =>
  name
    .replace(/[\p{Cc}\p{Zl}\p{Zp}[\]]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

/** What `turnPerson` reads of a Bot's connection to Hermes. */
type TurnChat = Pick<BotConnection, "runningSubmission" | "transcript" | "redirectedBy">;

/**
 * Read the turn again after paging. A later turn in the same chat never inherits its predecessor. A
 * teammate's delivery needs no transcript: Hermes names it only while it is all the turn runs for.
 * Words that changed the turn's course on the way leave it the person's only when they wrote them.
 */
export async function confirmedSubmission(bot: TurnChat, session: string) {
  const running = await bot.runningSubmission(session);
  if (teammates.deliveryOf(running)) return running;
  const author = submissionAuthor(running);
  if (!running || !author) return null;
  const rows = await rowsToNewestMessage(
    (cursor) => bot.transcript(session, { limit: TURN_PAGE_ROWS, ...(cursor ? { cursor } : {}) }),
    (row) => row.role === "user" && rowSubmissions(row).length > 0,
  );
  const started = Math.max(
    ...rows.map((row) => (rowSubmissions(row).length > 0 ? (row.row_id ?? 0) : 0)),
    0,
  );
  const redirects = rows.filter((row) => row.role === "user" && (row.row_id ?? 0) > started);
  for (const { text } of redirects)
    if (!text || (await bot.redirectedBy(session, text)) !== author) return null;
  const own = rows.filter((row) => !redirects.includes(row));
  return turnAuthor(own, running) && (await bot.runningSubmission(session)) === running
    ? running
    : null;
}

/**
 * The person's submission Hermes names as the running turn's start, asked for as the turn begins: its
 * message has no row yet. It names who wrote first and no more, so it is for what is theirs alone.
 */
export async function startingSubmission(
  bot: Pick<TurnChat, "runningSubmission">,
  session: string,
) {
  const running = await bot.runningSubmission(session);
  return submissionAuthor(running) ? running : null;
}

/**
 * The newest submission `author` (`person:<user id>`) wrote in this chat. Hermes reports a finished
 * turn when nothing runs any more, or the next one does, and names its author itself: a message of
 * theirs here tells that name from one an outsider took on another platform.
 */
async function writtenSubmission(
  bot: Pick<TurnChat, "transcript">,
  session: string,
  author: string,
): Promise<string | null> {
  const theirs = (row: TranscriptRow) =>
    row.role === "user" ? rowSubmissions(row).filter((id) => submissionAuthor(id) === author) : [];
  const rows = await rowsToNewestMessage(
    (cursor) => bot.transcript(session, { limit: TURN_PAGE_ROWS, ...(cursor ? { cursor } : {}) }),
    (row) => theirs(row).length > 0,
  );
  return (
    rows
      .filter((row) => theirs(row).length > 0)
      .sort((a, b) => (a.row_id ?? 0) - (b.row_id ?? 0))
      .flatMap(theirs)
      .at(-1) ?? null
  );
}

/** When a call asks whose turn it is: while it runs, as it begins, or once `by` has finished it. */
export const turnMoment = z.union([
  z.enum(["running", "starting"]),
  z.strictObject({ by: z.string().regex(/^person:[^/\s]{1,200}$/) }),
]);
export type TurnMoment = z.infer<typeof turnMoment>;

/** The person's submission behind the turn in `session` at that moment; null when none is proven. */
export function submissionAt(
  bot: TurnChat,
  session: string,
  at: TurnMoment,
): Promise<string | null> {
  if (at === "running") return confirmedSubmission(bot, session);
  if (at === "starting") return startingSubmission(bot, session);
  return writtenSubmission(bot, session, at.by);
}

/** The turns whose starting submission is kept per company; the oldest go first. */
const TURNS_KEPT = 5_000;
const starts = new WeakMap<ServerContext["db"], Map<string, string>>();
const turnKey = (botId: string, session: string, turn: string) =>
  JSON.stringify([botId, session, turn]);

/**
 * Ties `turn` to the submission that started it, while that turn is known to run (Hermes asks
 * before it lets a tool start). It stays tied: a call that comes late, when the next person's turn
 * runs in the same chat, then no longer matches and takes nobody's rights.
 */
export async function tieTurn(
  db: ServerContext["db"],
  at: { botId: string; session: string; turn: string },
  proof: () => Promise<string | null>,
): Promise<void> {
  const known = starts.get(db) ?? new Map<string, string>();
  starts.set(db, known);
  const key = turnKey(at.botId, at.session, at.turn);
  if (known.has(key)) return;
  const submission = await proof();
  if (!submission) return;
  known.set(key, submission);
  for (const oldest of known.keys()) {
    if (known.size <= TURNS_KEPT) break;
    known.delete(oldest);
  }
}

/** The submission running now, when it is the one `turn` was tied to; otherwise null. */
export async function tiedSubmission(
  db: ServerContext["db"],
  at: { botId: string; session: string; turn: string },
  proof: () => Promise<string | null>,
): Promise<string | null> {
  const started = starts.get(db)?.get(turnKey(at.botId, at.session, at.turn));
  return started && (await proof()) === started ? started : null;
}

/** A question one Bot put to `bot`, kept until its answer is in or `until` has passed. */
interface Question {
  bot: string;
  /** Who stood behind the turn that asked, and whether an outsider may have written its words. */
  standing: NonNullable<Asker>;
  /** The Bots it came through, the one that wrote it last. */
  line: readonly string[];
  until?: number;
}

/** A turn as a call names it. */
interface NamedTurn {
  session?: string | null | undefined;
  turn?: string | null | undefined;
}

const QUESTIONS_KEPT = 5_000;
// In memory, as the tied turns are: after a restart an asked turn still running acts for nobody.
const questions = new WeakMap<ServerContext["db"], Map<string, Question>>();

/** Records a question under its delivery's ID, before Hermes is given it. */
export function keepQuestion(db: ServerContext["db"], delivery: string, question: Question): void {
  const kept = questions.get(db) ?? new Map<string, Question>();
  questions.set(db, kept);
  kept.delete(delivery);
  kept.set(delivery, question);
  for (const oldest of kept.keys()) {
    if (kept.size <= QUESTIONS_KEPT) break;
    kept.delete(oldest);
  }
}

/** Ends what a question passed on, once its turn is over. */
export function dropQuestion(db: ServerContext["db"], delivery: string): void {
  questions.get(db)?.delete(delivery);
}

/** A `message_agent` call the server allowed, whose delivery Hermes has not named yet. */
interface Approval extends Question {
  /** The turn that sends it, as {@link turnKey} writes it. */
  by: string;
  until: number;
}

/** Longer than Hermes lets one tool call run. */
const APPROVAL_MS = 10 * 60_000;
/** Nothing tells the server that such a turn ended; its question counts only while the turn runs. */
const MESSAGE_MS = 60 * 60_000;
/** How long an asked turn's call waits for the report of a delivery that overtook it. */
const REPORT_WAIT_MS = 2_000;
const approvals = new WeakMap<ServerContext["db"], Approval[]>();

const openApprovals = (db: ServerContext["db"]): Approval[] => {
  const open = (approvals.get(db) ?? []).filter(({ until }) => until > Date.now());
  approvals.set(db, open);
  return open;
};

/** Remembers what a message the turn `at` may now send passes on, until its delivery is named. */
export function approveMessage(
  db: ServerContext["db"],
  botId: string,
  { session, turn }: NamedTurn,
  question: Question,
): void {
  if (!session || !turn) return;
  const open = openApprovals(db);
  open.push({
    ...question,
    by: turnKey(botId, session, turn),
    until: Date.now() + APPROVAL_MS,
  });
  if (open.length > QUESTIONS_KEPT) open.shift();
}

/**
 * Records the delivery Hermes named for a message this turn was allowed to send to `target`. Each
 * approval serves one delivery, and a delivery on record keeps the question it has.
 */
export function nameMessage(
  db: ServerContext["db"],
  botId: string,
  { session, turn }: NamedTurn,
  { target, delivery }: { target: string; delivery: string },
): boolean {
  if (!session || !turn || questions.get(db)?.has(delivery)) return false;
  const by = turnKey(botId, session, turn);
  const open = openApprovals(db);
  const at = open.findIndex((each) => each.by === by && each.bot === target);
  const [found] = at === -1 ? [] : open.splice(at, 1);
  if (!found) return false;
  const { bot, standing, line } = found;
  keepQuestion(db, delivery, { bot, standing, line, until: Date.now() + MESSAGE_MS });
  return true;
}

/**
 * The question a turn of `botId` was started by; null for one the server did not allow to that Bot.
 * Hermes may start the turn before the sender's plugin has named the delivery, so a call waits for
 * that while a message to this very Bot is open.
 */
export async function questionOf(
  db: ServerContext["db"],
  botId: string,
  submission: string | null | undefined,
): Promise<Question | null> {
  const delivery = teammates.deliveryOf(submission);
  if (!delivery) return null;
  const deadline = Date.now() + REPORT_WAIT_MS;
  for (;;) {
    const found = questions.get(db)?.get(delivery);
    if (found) return found.bot === botId && (found.until ?? Infinity) > Date.now() ? found : null;
    const expected =
      teammates.HERMES_DELIVERY.test(delivery) &&
      openApprovals(db).some(({ bot }) => bot === botId);
    if (!expected || Date.now() >= deadline) return null;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

const startOf = (db: ServerContext["db"], botId: string, { session, turn }: NamedTurn) =>
  session && turn ? starts.get(db)?.get(turnKey(botId, session, turn)) : undefined;

/** Whether another Bot's message started this turn, on record or not. */
export const isAsked = (db: ServerContext["db"], botId: string, at: NamedTurn): boolean =>
  teammates.deliveryOf(startOf(db, botId, at)) !== null;

/** The Bots a turn's question came through: none for any other turn, null when it is not on record. */
export async function askedThrough(
  db: ServerContext["db"],
  botId: string,
  at: NamedTurn,
): Promise<readonly string[] | null> {
  if (!isAsked(db, botId, at)) return [];
  return (await questionOf(db, botId, startOf(db, botId, at)))?.line ?? null;
}

export async function turnPerson(
  db: ServerContext["db"],
  proof: () => Promise<string | null>,
): Promise<Person | null> {
  const confirmed = await proof().catch(() => null);
  const id = submissionAuthor(confirmed)?.slice("person:".length);
  if (!id) return null;
  const [found] = await db.select().from(user).where(eq(user.id, id));
  return found ?? null;
}
