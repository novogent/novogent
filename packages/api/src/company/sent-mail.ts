import { randomUUID } from "node:crypto";

import type { Database } from "@novogent/db";
import { writingStyle } from "@novogent/db/schema/routine-help";
import { learnedWriting, sentMailLearning } from "@novogent/db/schema/sent-mail";
import { hostedAccount } from "@novogent/db/schema/waiting";
import type { sentMail } from "@novogent/hermes";
import { and, desc, eq } from "drizzle-orm";

import { countOwnReading, SENT_MAIL } from "../apps/ask-limits";
import type { Access } from "../access/access";
import type { HostedAccount } from "../schemas/hosted-apps";
import { START_APPS } from "../schemas/routine-starts";
import {
  SENT_MAIL_BATCH,
  SENT_MAIL_MONTHS,
  SENT_MAIL_MOST,
  sentMailTroubleSchema,
  STYLE_ANSWERS_SHOWN,
  STYLE_MAX,
  type LearnRefusal,
  type Mailbox,
  type SentMailTrouble,
  type WritingPage,
  type WritingStyle,
} from "../schemas/writing-style";
import { readHostedApps } from "../waiting/start";
import { runSentMailAction } from "./ability-dispatch";
import { activeBinding } from "./bindings";
import { budgetDesk } from "./budget";
import type { CompanySource } from "./installations";
import { companyHold } from "./meter";

// How a person writes and answers, learned from mail they sent (ADR-024). The person's own press
// starts each reading of their own mailbox; the plugin next to the account reads it (rung 3), and
// what it learned waits here until the person keeps, changes or drops it.

/** The plugin's own steps end well before this; a reading that lasts longer lost its computer. */
const READING_MS = 12 * 60_000;
const LOOK_MS = 3_000;

type Reader = Pick<Database, "select">;
type Asker = CompanySource & { access: Access };
export type LearningRow = typeof sentMailLearning.$inferSelect;

export async function learningOf(db: Reader, userId: string): Promise<LearningRow | null> {
  const [row] = await db.select().from(sentMailLearning).where(eq(sentMailLearning.userId, userId));
  return row ?? null;
}

const learnedBy = (db: Reader, userId: string) =>
  db
    .select()
    .from(learnedWriting)
    .where(eq(learnedWriting.userId, userId))
    .orderBy(desc(learnedWriting.times), learnedWriting.createdAt);

async function ownLines(db: Reader, userId: string): Promise<string> {
  const [row] = await db.select().from(writingStyle).where(eq(writingStyle.userId, userId));
  return row?.lines ?? "";
}

/** The page as its person sees it. A reading whose follower ended with the server is followed again. */
export async function writingPage(source: CompanySource, userId: string): Promise<WritingPage> {
  const { db } = source;
  const [row, lines, learned] = await Promise.all([
    learningOf(db, userId),
    ownLines(db, userId),
    learnedBy(db, userId),
  ]);
  if (row?.state === "reading") follow(source, row);
  return {
    lines,
    learning: row && {
      state: row.state,
      botId: row.botId,
      mailbox: row.mailbox,
      scope: row.scope,
      conversations: row.threads.length,
      more: row.more && row.threads.length < SENT_MAIL_MOST,
      trouble: sentMailTroubleSchema.nullable().catch("interrupted").parse(row.trouble),
    },
    learned: learned.map(({ id, kind, question, text, times, kept }) => ({
      id,
      kind,
      question,
      text,
      times,
      kept,
    })),
  };
}

const wordsOf = (text: string) => new Set(text.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []);

/** What a Bot that drafts for the person follows: their own words and what they kept. */
export async function styleFor(db: Reader, userId: string, about = ""): Promise<WritingStyle> {
  const [lines, learned] = await Promise.all([ownLines(db, userId), learnedBy(db, userId)]);
  const kept = learned.filter((item) => item.kept);
  const asked = wordsOf(about);
  const closeness = (question: string) =>
    [...wordsOf(question)].filter((word) => asked.has(word)).length;
  // The sort keeps the order of equals, so without words the most asked questions lead.
  const answers = kept
    .flatMap(({ kind, question, text }) =>
      kind === "answer" && question ? [{ question, answer: text }] : [],
    )
    .toSorted((a, b) => closeness(b.question) - closeness(a.question));
  return {
    lines: [lines, ...kept.flatMap(({ kind, text }) => (kind === "tone" ? [text] : []))]
      .filter(Boolean)
      .join("\n"),
    answers: answers.slice(0, STYLE_ANSWERS_SHOWN),
    moreAnswers: Math.max(0, answers.length - STYLE_ANSWERS_SHOWN),
    rules: kept.flatMap(({ kind, text }) => (kind === "rule" ? [text] : [])),
  };
}

// Whose mailbox it is

/** An app a person connects an account of, whose own account is asked for here. */
type OwnApp = (typeof START_APPS)["mail" | "calendar"];

/** The accounts of the app on the Bot's computer that this person signed in to. */
async function signedInBy(db: Reader, botId: string, userId: string, app: OwnApp) {
  const { installationId } = await activeBinding(db, botId);
  return db
    .select({ id: hostedAccount.id, state: hostedAccount.state })
    .from(hostedAccount)
    .where(
      and(
        eq(hostedAccount.installationId, installationId),
        eq(hostedAccount.app, app),
        eq(hostedAccount.signedInBy, userId),
      ),
    );
}

async function accountsOf(source: CompanySource, botId: string, app: OwnApp, signal?: AbortSignal) {
  const read = await readHostedApps(source, botId, signal);
  const accounts = read.available ? read.accounts : [];
  return accounts.filter((account) => account.app === app && account.state !== "waiting");
}

/** The working accounts of the app on this Bot's computer that are the person's own. */
export async function ownAccounts(
  source: CompanySource,
  userId: string,
  botId: string,
  app: OwnApp,
  signal?: AbortSignal,
): Promise<HostedAccount[]> {
  const [accounts, mine] = await Promise.all([
    accountsOf(source, botId, app, signal),
    signedInBy(source.db, botId, userId, app),
  ]);
  const own = new Set(mine.map(({ id }) => id));
  return accounts.filter((account) => standsOf(account, accounts, own) === "own");
}

function standsOf(
  account: HostedAccount,
  all: readonly HostedAccount[],
  own: ReadonlySet<string>,
): Mailbox["stands"] {
  if (!own.has(account.id)) return "notOwn";
  if (account.state === "ended") return "signIn";
  return account.name === null && all.length > 1 ? "nameless" : "own";
}

/** The mailboxes the caller's Bots reach, and which of them are the caller's own. */
export async function mailboxesFor(context: Asker, userId: string, signal?: AbortSignal) {
  const unread: string[] = [];
  const found = await Promise.all(
    [...context.access.bots("assign")].map(async (botId): Promise<Mailbox[]> => {
      try {
        const [accounts, mine] = await Promise.all([
          accountsOf(context, botId, START_APPS.mail, signal),
          signedInBy(context.db, botId, userId, START_APPS.mail),
        ]);
        const own = new Set(mine.map(({ id }) => id));
        return accounts.map((account) => ({
          botId,
          accountId: account.id,
          // Somebody else's address is for whoever sees to the accounts.
          label: own.has(account.id) || context.access.owner ? account.label : "",
          stands: standsOf(account, accounts, own),
        }));
      } catch {
        unread.push(botId);
        return [];
      }
    }),
  );
  return { mailboxes: found.flat(), unread, connects: context.access.owner };
}

/**
 * The account when it is the caller's own and works, null otherwise. Asked again before every
 * reading, because an account can be removed or signed in to by somebody else in between.
 */
export async function ownMailbox(
  context: Asker,
  userId: string,
  { botId, accountId }: { botId: string; accountId: string },
): Promise<{ alias: string | null; label: string } | null> {
  context.access.require(botId, "assign");
  const own = await ownAccounts(context, userId, botId, START_APPS.mail);
  const account = own.find(({ id }) => id === accountId);
  return account ? { alias: account.name, label: account.label } : null;
}

/** Whether the person has a working mailbox of their own on this Bot's computer. */
export async function hasOwnMailbox(db: Reader, botId: string, userId: string): Promise<boolean> {
  return (await signedInBy(db, botId, userId, START_APPS.mail)).some(({ state }) => state === "ok");
}

// Readings

export interface ReadingWish {
  botId: string;
  accountId: string;
  scope: NonNullable<LearningRow["scope"]>;
}

const leftToRead = (read: readonly string[]) =>
  Math.min(SENT_MAIL_BATCH, SENT_MAIL_MOST - read.length);

/** Starts a reading by the person's own press, which is their yes to it. */
export async function startReading(
  context: Asker,
  userId: string,
  { botId, accountId, scope }: ReadingWish,
): Promise<LearnRefusal | null> {
  const { db } = context;
  const mailbox = await ownMailbox(context, userId, { botId, accountId });
  if (!mailbox) return "mailbox";
  if ((await companyHold(db)) || !(await budgetDesk(context).canStart(botId))) return "held";

  const now = new Date();
  const after = new Date(now);
  after.setMonth(after.getMonth() - SENT_MAIL_MONTHS);
  const job = randomUUID();
  const begun = {
    state: "reading" as const,
    botId,
    accountId,
    mailbox: mailbox.label,
    scope,
    trouble: null,
    job,
    startedAt: now,
  };
  // Read and claimed in one step, so a press on another device neither starts a second reading nor
  // reads the same conversations again.
  const row = await db.transaction(
    async (tx): Promise<LearningRow | LearnRefusal> => {
      const before = await learningOf(tx, userId);
      if (before?.state === "reading") return "busy";
      if (leftToRead(before?.threads ?? []) <= 0) return "limit";
      const set = { ...begun, allowedAt: before?.allowedAt ?? now };
      const [claimed] = await tx
        .insert(sentMailLearning)
        .values({ userId, ...set })
        .onConflictDoUpdate({ target: sentMailLearning.userId, set })
        .returning();
      return claimed ?? "busy";
    },
    { behavior: "immediate" },
  );
  if (typeof row === "string") return row;

  const [own, learned] = await Promise.all([ownLines(db, userId), learnedBy(db, userId)]);
  const known = [
    ...own
      .split("\n")
      .filter(Boolean)
      .map((text) => ({ kind: "tone" as const, question: null, text })),
    ...learned.map(({ kind, question, text }) => ({ kind, question, text })),
  ].slice(0, 200);
  const begins = await runSentMailAction(context, botId, {
    op: "learn",
    alias: mailbox.alias,
    job,
    label: scope.kind === "label" ? scope.id : null,
    search: scope.kind === "search" ? scope.words : null,
    after: Math.floor(after.getTime() / 1000),
    most: leftToRead(row.threads),
    seen: row.threads,
    known,
  }).catch(() => null);
  // A call that failed may still have begun it, which the first look at its result tells.
  if (begins?.started === false) await fail(db, { userId, job }, "interrupted");
  else follow(context, row);
  return null;
}

interface Running {
  userId: string;
  job: string;
}

const at = ({ userId, job }: Running) =>
  and(
    eq(sentMailLearning.userId, userId),
    eq(sentMailLearning.job, job),
    eq(sentMailLearning.state, "reading"),
  );

const fail = (db: Database, running: Running, trouble: SentMailTrouble) =>
  db.update(sentMailLearning).set({ state: "failed", trouble, job: null }).where(at(running));

/** The readings this server waits for, by their job. */
const followed = new WeakMap<Database, Set<string>>();

/** Fetches the result of a reading when it is there, whether or not anybody looks at the page. */
function follow(source: CompanySource, { userId, botId, job, startedAt }: LearningRow): void {
  if (!botId || !job || !startedAt) return;
  const { db } = source;
  const jobs = followed.get(db) ?? new Set<string>();
  followed.set(db, jobs);
  if (jobs.has(job)) return;
  jobs.add(job);
  const running = { userId, job };
  const end = () =>
    runSentMailAction(source, botId, { op: "stop", job }).then(
      () => undefined,
      () => undefined,
    );
  const look = async (): Promise<boolean> => {
    if ((await learningOf(db, userId))?.job !== job) {
      // Forgotten while it began, when there was nothing to stop yet.
      await end();
      return true;
    }
    const reply = await runSentMailAction(source, botId, { op: "result", job }).catch(() => null);
    const reading = reply?.value;
    if (reading?.state === "done" || reading?.state === "failed") {
      await keepReading(db, { ...running, botId }, reading);
      await end();
      return true;
    }
    const late = Date.now() - startedAt.getTime() > READING_MS;
    if (reading?.state !== "gone" && !late) return false;
    await fail(db, running, "interrupted");
    await end();
    return true;
  };
  const again = () =>
    void look()
      .catch(() => false)
      .then((ended) => {
        if (ended) jobs.delete(job);
        else setTimeout(again, LOOK_MS).unref();
      });
  again();
}

type Ended = Extract<sentMail.Reading, { state: "done" | "failed" }>;

/** Keeps what a reading brought for the person to look at; after a forget only its cost counts. */
export async function keepReading(
  db: Database,
  { userId, job, botId }: Running & { botId: string },
  reading: Ended,
): Promise<void> {
  if (reading.used) await countOwnReading(db, SENT_MAIL, { userId, bot: botId }, reading.used);
  if (reading.state === "failed") {
    await fail(db, { userId, job }, reading.reason);
    return;
  }
  await db.transaction(
    async (tx) => {
      const [row] = await tx.select().from(sentMailLearning).where(at({ userId, job }));
      if (!row) return;
      const threads = [...new Set([...row.threads, ...reading.threads])];
      await tx
        .update(sentMailLearning)
        .set({ state: "read", trouble: null, job: null, threads, more: reading.more })
        .where(eq(sentMailLearning.userId, userId));
      if (reading.items.length > 0)
        await tx
          .insert(learnedWriting)
          .values(reading.items.map((item) => ({ id: randomUUID(), userId, ...item })));
    },
    { behavior: "immediate" },
  );
}

/** Keeps that the person said not now. A yes they gave before stays. */
export async function declineLearning(db: Database, userId: string): Promise<void> {
  await db
    .insert(sentMailLearning)
    .values({ userId, state: "declined" })
    .onConflictDoUpdate({
      target: sentMailLearning.userId,
      set: { state: "declined" },
      setWhere: eq(sentMailLearning.state, "offered"),
    });
}

/** Marks that a Bot asks the person now; false when somebody asked before or they answered. */
export async function claimOffer(db: Database, userId: string): Promise<boolean> {
  const claimed = await db
    .insert(sentMailLearning)
    .values({ userId, state: "offered" })
    .onConflictDoNothing()
    .returning({ userId: sentMailLearning.userId });
  return claimed.length > 0;
}

/**
 * Deletes everything that came from the person's mail and takes their yes back. Only that nobody
 * asks them again stays, and the words they wrote themselves.
 */
export async function forgetLearning(source: CompanySource, userId: string): Promise<void> {
  const { db } = source;
  const before = await db.transaction(
    async (tx) => {
      const row = await learningOf(tx, userId);
      await tx.delete(learnedWriting).where(eq(learnedWriting.userId, userId));
      await tx.delete(sentMailLearning).where(eq(sentMailLearning.userId, userId));
      await tx.insert(sentMailLearning).values({ userId, state: "declined" });
      return row;
    },
    { behavior: "immediate" },
  );
  if (before?.state === "reading" && before.botId && before.job)
    await runSentMailAction(source, before.botId, { op: "stop", job: before.job }).catch(
      () => undefined,
    );
}

/** Adds one line learned from how the person rewrote a draft, which needs their yes too. */
export async function addLearnedLine(
  db: Database,
  userId: string,
  line: string,
): Promise<"added" | "full" | "notAllowed"> {
  return db.transaction(
    async (tx) => {
      if (!(await learningOf(tx, userId))?.allowedAt) return "notAllowed";
      const { lines } = await styleFor(tx, userId);
      if (lines.split("\n").includes(line)) return "added";
      if (lines.length + line.length > STYLE_MAX * 2) return "full";
      await tx
        .insert(learnedWriting)
        .values({ id: randomUUID(), userId, kind: "tone", text: line, kept: true });
      return "added";
    },
    { behavior: "immediate" },
  );
}
